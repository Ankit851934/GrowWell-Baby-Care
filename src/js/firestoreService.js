import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase.js';
import {
  computeDueDateForTemplate,
  STANDARD_MILESTONES,
  STANDARD_VACCINE_SCHEDULE,
} from './pediatricStandards.js';
import {
  calculateAgeMonths,
  clampStr,
  getTodayIso,
  inferVaccineStatus,
  isValidDateString,
  normalizeEmail,
  normalizePhone,
  validateNumberInRange,
} from './validation.js';

function makeDocId(prefix) {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

function getBabyLinks(baby) {
  return {
    ownerId: baby.ownerId,
    parentEmail: baby.parentEmail || '',
    parentPhone: baby.parentPhone || '',
    assignedDoctorEmail: baby.assignedDoctorEmail || '',
    assignedDoctorPhone: baby.assignedDoctorPhone || '',
  };
}

export async function syncUserProfile(user, prefs) {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    const displayName =
      clampStr(
        prefs?.displayName ||
          user.displayName ||
          user.email?.split('@')[0] ||
          user.phoneNumber ||
          'GrowWell User',
        100
      ) || 'GrowWell User';
    const email = normalizeEmail(user.email || '');
    const phoneNumber = normalizePhone(user.phoneNumber || '');
    const photoURL = user.photoURL ? clampStr(user.photoURL, 500) : '';

    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName,
        email,
        phoneNumber,
        ...(photoURL ? { photoURL } : {}),
        portalMode: prefs?.portalMode || 'parent',
        clinicName: clampStr(prefs?.clinicName || '', 120),
        role: 'parent',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existing = snap.data();
      await updateDoc(ref, {
        displayName: prefs?.displayName ? displayName : existing.displayName || displayName,
        email: email || existing.email || '',
        phoneNumber: phoneNumber || existing.phoneNumber || '',
        ...(photoURL ? { photoURL } : {}),
        portalMode: prefs?.portalMode || existing.portalMode || 'parent',
        clinicName:
          prefs?.clinicName !== undefined
            ? clampStr(prefs.clinicName, 120)
            : existing.clinicName || '',
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeUserProfile(uid, onData) {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      onData(snap.exists() ? snap.data() : null);
    },
    (error) => handleFirestoreError(error, OperationType.GET, path)
  );
}

export async function updateUserPortalPreferences(uid, updates) {
  const path = `users/${uid}`;
  try {
    const payload = {
      updatedAt: serverTimestamp(),
    };
    if (updates.portalMode) payload.portalMode = updates.portalMode;
    if (updates.clinicName !== undefined) payload.clinicName = clampStr(updates.clinicName, 120);
    if (updates.displayName !== undefined && updates.displayName.trim()) {
      payload.displayName = clampStr(updates.displayName, 100);
    }
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeBabiesForUser(user, onData) {
  const path = 'babies';
  const buckets = new Map();
  const unsubs = [];

  const emitMerged = () => {
    const merged = new Map();
    for (const bucket of buckets.values()) {
      for (const [id, baby] of bucket.entries()) {
        merged.set(id, baby);
      }
    }
    const list = Array.from(merged.values()).sort(
      (a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)
    );
    onData(list);
  };

  const attachBucket = (key, field, value) => {
    buckets.set(key, new Map());
    const q = query(collection(db, 'babies'), where(field, '==', value));
    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const map = new Map();
        snapshot.docs.forEach((d) => {
          map.set(d.id, { id: d.id, ...d.data() });
        });
        buckets.set(key, map);
        emitMerged();
      },
      (error) => handleFirestoreError(error, OperationType.LIST, path)
    );
    unsubs.push(unsub);
  };

  attachBucket('owner', 'ownerId', user.uid);

  if (user.email && user.emailVerified) {
    const email = normalizeEmail(user.email);
    if (email) {
      attachBucket('parentEmail', 'parentEmail', email);
      attachBucket('doctorEmail', 'assignedDoctorEmail', email);
    }
  }

  if (user.phoneNumber) {
    const phone = normalizePhone(user.phoneNumber);
    if (phone) {
      attachBucket('parentPhone', 'parentPhone', phone);
      attachBucket('doctorPhone', 'assignedDoctorPhone', phone);
    }
  }

  return () => {
    unsubs.forEach((u) => u());
  };
}

function buildSubcollectionQuery(baby, subcollection, user) {
  const colRef = collection(db, 'babies', baby.id, subcollection);
  if (baby.ownerId === user.uid) {
    return query(colRef, where('ownerId', '==', user.uid));
  }
  const email = user.email && user.emailVerified ? normalizeEmail(user.email) : '';
  const phone = user.phoneNumber ? normalizePhone(user.phoneNumber) : '';
  if (email && baby.parentEmail === email) {
    return query(colRef, where('parentEmail', '==', email));
  }
  if (email && baby.assignedDoctorEmail === email) {
    return query(colRef, where('assignedDoctorEmail', '==', email));
  }
  if (phone && baby.parentPhone === phone) {
    return query(colRef, where('parentPhone', '==', phone));
  }
  if (phone && baby.assignedDoctorPhone === phone) {
    return query(colRef, where('assignedDoctorPhone', '==', phone));
  }
  return query(colRef, where('ownerId', '==', baby.ownerId));
}

export function subscribeBabyVaccinations(baby, user, onData) {
  const path = `babies/${baby.id}/vaccinations`;
  const q = buildSubcollectionQuery(baby, 'vaccinations', user);
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort(
          (a, b) =>
            a.recommendedAgeMonths - b.recommendedAgeMonths ||
            a.dueDate.localeCompare(b.dueDate)
        );
      onData(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export function subscribeBabyGrowthRecords(baby, user, onData) {
  const path = `babies/${baby.id}/growthRecords`;
  const q = buildSubcollectionQuery(baby, 'growthRecords', user);
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => a.ageMonths - b.ageMonths || a.recordedDate.localeCompare(b.recordedDate));
      onData(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export function subscribeBabyWellnessLogs(baby, user, onData) {
  const path = `babies/${baby.id}/wellnessLogs`;
  const q = buildSubcollectionQuery(baby, 'wellnessLogs', user);
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => b.logDate.localeCompare(a.logDate));
      onData(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export function subscribeBabyMilestones(baby, user, onData) {
  const path = `babies/${baby.id}/milestones`;
  const q = buildSubcollectionQuery(baby, 'milestones', user);
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => a.targetAgeMonths - b.targetAgeMonths);
      onData(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export function subscribeBabyReminders(baby, user, onData) {
  const path = `babies/${baby.id}/reminders`;
  const q = buildSubcollectionQuery(baby, 'reminders', user);
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
      onData(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function createBabyProfile(creatorUid, input) {
  const babyId = makeDocId('baby');
  const path = `babies/${babyId}`;

  const cleanName = clampStr(input.name, 80);
  if (!cleanName) throw new Error('Baby name is required.');
  if (!isValidDateString(input.dateOfBirth)) throw new Error('Valid date of birth is required.');
  const birthWeightKg = validateNumberInRange(input.birthWeightKg, 0.4, 15)
    ? input.birthWeightKg
    : 3.2;
  const birthHeightCm = validateNumberInRange(input.birthHeightCm, 25, 100)
    ? input.birthHeightCm
    : 49.5;

  const links = {
    ownerId: creatorUid,
    parentEmail: normalizeEmail(input.parentEmail || ''),
    parentPhone: normalizePhone(input.parentPhone || ''),
    assignedDoctorEmail: normalizeEmail(input.assignedDoctorEmail || ''),
    assignedDoctorPhone: normalizePhone(input.assignedDoctorPhone || ''),
  };

  try {
    const babyRef = doc(db, 'babies', babyId);
    await setDoc(babyRef, {
      ...links,
      name: cleanName,
      dateOfBirth: input.dateOfBirth,
      gender: input.gender,
      bloodGroup: input.bloodGroup,
      birthWeightKg,
      birthHeightCm,
      allergies: clampStr(input.allergies, 300),
      emergencyContact: clampStr(input.emergencyContact, 150),
      pediatricianName: clampStr(input.pediatricianName, 120),
      medicalNotes: clampStr(input.medicalNotes, 600),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const batch = writeBatch(db);

    const birthGrowthId = makeDocId('gr');
    batch.set(doc(db, 'babies', babyId, 'growthRecords', birthGrowthId), {
      ...links,
      createdByUid: creatorUid,
      babyId,
      recordedDate: input.dateOfBirth,
      ageMonths: 0,
      weightKg: birthWeightKg,
      heightCm: birthHeightCm,
      headCircumferenceCm: 34.2,
      notes: 'Birth measurement baseline',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (input.seedStandardSchedule) {
      for (const tpl of STANDARD_VACCINE_SCHEDULE) {
        const vaxId = makeDocId('vax');
        const dueDate = computeDueDateForTemplate(input.dateOfBirth, tpl);
        const status = inferVaccineStatus(dueDate, 'upcoming');
        batch.set(doc(db, 'babies', babyId, 'vaccinations', vaxId), {
          ...links,
          createdByUid: creatorUid,
          babyId,
          vaccineName: clampStr(tpl.vaccineName, 100),
          doseLabel: clampStr(tpl.doseLabel, 60),
          recommendedAgeMonths: tpl.recommendedAgeMonths,
          dueDate,
          status,
          administeredDate: '',
          clinicName: '',
          notes: clampStr(tpl.notes, 300),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      for (const ms of STANDARD_MILESTONES) {
        const msId = makeDocId('ms');
        batch.set(doc(db, 'babies', babyId, 'milestones', msId), {
          ...links,
          createdByUid: creatorUid,
          babyId,
          title: clampStr(ms.title, 120),
          category: ms.category,
          targetAgeMonths: ms.targetAgeMonths,
          achieved: false,
          achievedDate: '',
          notes: clampStr(ms.notes, 250),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
    return babyId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateBabyProfile(baby, user, updates) {
  const path = `babies/${baby.id}`;
  try {
    const nextParentEmail =
      updates.parentEmail !== undefined ? normalizeEmail(updates.parentEmail) : baby.parentEmail;
    const nextParentPhone =
      updates.parentPhone !== undefined ? normalizePhone(updates.parentPhone) : baby.parentPhone;
    const nextDoctorEmail =
      updates.assignedDoctorEmail !== undefined
        ? normalizeEmail(updates.assignedDoctorEmail)
        : baby.assignedDoctorEmail;
    const nextDoctorPhone =
      updates.assignedDoctorPhone !== undefined
        ? normalizePhone(updates.assignedDoctorPhone)
        : baby.assignedDoctorPhone;

    const linksChanged =
      nextParentEmail !== baby.parentEmail ||
      nextParentPhone !== baby.parentPhone ||
      nextDoctorEmail !== baby.assignedDoctorEmail ||
      nextDoctorPhone !== baby.assignedDoctorPhone;

    const payload = {
      updatedAt: serverTimestamp(),
      parentEmail: nextParentEmail,
      parentPhone: nextParentPhone,
      assignedDoctorEmail: nextDoctorEmail,
      assignedDoctorPhone: nextDoctorPhone,
    };

    if (updates.name !== undefined) payload.name = clampStr(updates.name, 80);
    if (updates.dateOfBirth !== undefined && isValidDateString(updates.dateOfBirth)) {
      payload.dateOfBirth = updates.dateOfBirth;
    }
    if (updates.gender !== undefined) payload.gender = updates.gender;
    if (updates.bloodGroup !== undefined) payload.bloodGroup = updates.bloodGroup;
    if (updates.birthWeightKg !== undefined && validateNumberInRange(updates.birthWeightKg, 0.4, 15)) {
      payload.birthWeightKg = updates.birthWeightKg;
    }
    if (updates.birthHeightCm !== undefined && validateNumberInRange(updates.birthHeightCm, 25, 100)) {
      payload.birthHeightCm = updates.birthHeightCm;
    }
    if (updates.allergies !== undefined) payload.allergies = clampStr(updates.allergies, 300);
    if (updates.emergencyContact !== undefined) {
      payload.emergencyContact = clampStr(updates.emergencyContact, 150);
    }
    if (updates.pediatricianName !== undefined) {
      payload.pediatricianName = clampStr(updates.pediatricianName, 120);
    }
    if (updates.medicalNotes !== undefined) {
      payload.medicalNotes = clampStr(updates.medicalNotes, 600);
    }

    await updateDoc(doc(db, 'babies', baby.id), payload);

    if (linksChanged) {
      const subNames = ['vaccinations', 'growthRecords', 'wellnessLogs', 'milestones', 'reminders'];
      const batch = writeBatch(db);
      let ops = 0;
      for (const sub of subNames) {
        const snap = await getDocs(buildSubcollectionQuery(baby, sub, user));
        snap.docs.forEach((d) => {
          batch.update(d.ref, {
            parentEmail: nextParentEmail,
            parentPhone: nextParentPhone,
            assignedDoctorEmail: nextDoctorEmail,
            assignedDoctorPhone: nextDoctorPhone,
            updatedAt: serverTimestamp(),
          });
          ops += 1;
        });
      }
      if (ops > 0) {
        await batch.commit();
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteBabyProfile(babyId) {
  const path = `babies/${babyId}`;
  try {
    await deleteDoc(doc(db, 'babies', babyId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function addVaccinationRecord(baby, actorUid, input) {
  const vaxId = makeDocId('vax');
  const path = `babies/${baby.id}/vaccinations/${vaxId}`;
  const cleanName = clampStr(input.vaccineName, 100);
  const cleanDose = clampStr(input.doseLabel, 60);
  if (!cleanName || !cleanDose) throw new Error('Vaccine name and dose label are required.');
  if (!isValidDateString(input.dueDate)) throw new Error('Valid due date is required.');

  try {
    await setDoc(doc(db, 'babies', baby.id, 'vaccinations', vaxId), {
      ...getBabyLinks(baby),
      createdByUid: actorUid,
      babyId: baby.id,
      vaccineName: cleanName,
      doseLabel: cleanDose,
      recommendedAgeMonths: Math.min(60, Math.max(0, Number(input.recommendedAgeMonths) || 0)),
      dueDate: input.dueDate,
      status: input.status,
      administeredDate:
        input.status === 'completed' && isValidDateString(input.administeredDate)
          ? input.administeredDate
          : '',
      clinicName: clampStr(input.clinicName, 120),
      notes: clampStr(input.notes, 300),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function markVaccinationCompleted(
  babyId,
  vaccinationId,
  administeredDate,
  clinicName,
  notes
) {
  const path = `babies/${babyId}/vaccinations/${vaccinationId}`;
  const dateStr = isValidDateString(administeredDate) ? administeredDate : getTodayIso();
  try {
    await updateDoc(doc(db, 'babies', babyId, 'vaccinations', vaccinationId), {
      status: 'completed',
      administeredDate: dateStr,
      clinicName: clampStr(clinicName, 120),
      notes: clampStr(notes, 300),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateVaccinationRecord(babyId, vaccinationId, input) {
  const path = `babies/${babyId}/vaccinations/${vaccinationId}`;
  try {
    await updateDoc(doc(db, 'babies', babyId, 'vaccinations', vaccinationId), {
      vaccineName: clampStr(input.vaccineName, 100),
      doseLabel: clampStr(input.doseLabel, 60),
      recommendedAgeMonths: Math.min(60, Math.max(0, Number(input.recommendedAgeMonths) || 0)),
      dueDate: input.dueDate,
      status: input.status,
      clinicName: clampStr(input.clinicName, 120),
      notes: clampStr(input.notes, 300),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteVaccinationRecord(babyId, vaccinationId) {
  const path = `babies/${babyId}/vaccinations/${vaccinationId}`;
  try {
    await deleteDoc(doc(db, 'babies', babyId, 'vaccinations', vaccinationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function addGrowthRecord(baby, actorUid, input) {
  const recordId = makeDocId('gr');
  const path = `babies/${baby.id}/growthRecords/${recordId}`;
  if (!isValidDateString(input.recordedDate)) throw new Error('Valid measurement date is required.');
  if (!validateNumberInRange(input.weightKg, 0.4, 40)) {
    throw new Error('Weight must be between 0.4 and 40 kg.');
  }
  if (!validateNumberInRange(input.heightCm, 25, 150)) {
    throw new Error('Height must be between 25 and 150 cm.');
  }
  if (!validateNumberInRange(input.headCircumferenceCm, 20, 70)) {
    throw new Error('Head circumference must be between 20 and 70 cm.');
  }

  const ageMonths = calculateAgeMonths(baby.dateOfBirth, input.recordedDate);

  try {
    await setDoc(doc(db, 'babies', baby.id, 'growthRecords', recordId), {
      ...getBabyLinks(baby),
      createdByUid: actorUid,
      babyId: baby.id,
      recordedDate: input.recordedDate,
      ageMonths,
      weightKg: Math.round(input.weightKg * 100) / 100,
      heightCm: Math.round(input.heightCm * 10) / 10,
      headCircumferenceCm: Math.round(input.headCircumferenceCm * 10) / 10,
      notes: clampStr(input.notes, 300),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateGrowthRecord(baby, recordId, input) {
  const path = `babies/${baby.id}/growthRecords/${recordId}`;
  if (!isValidDateString(input.recordedDate)) throw new Error('Valid measurement date is required.');
  if (!validateNumberInRange(input.weightKg, 0.4, 40)) throw new Error('Weight must be 0.4–40 kg.');
  if (!validateNumberInRange(input.heightCm, 25, 150)) throw new Error('Height must be 25–150 cm.');
  if (!validateNumberInRange(input.headCircumferenceCm, 20, 70)) {
    throw new Error('Head circumference must be 20–70 cm.');
  }

  const ageMonths = calculateAgeMonths(baby.dateOfBirth, input.recordedDate);
  try {
    await updateDoc(doc(db, 'babies', baby.id, 'growthRecords', recordId), {
      recordedDate: input.recordedDate,
      ageMonths,
      weightKg: Math.round(input.weightKg * 100) / 100,
      heightCm: Math.round(input.heightCm * 10) / 10,
      headCircumferenceCm: Math.round(input.headCircumferenceCm * 10) / 10,
      notes: clampStr(input.notes, 300),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteGrowthRecord(babyId, recordId) {
  const path = `babies/${babyId}/growthRecords/${recordId}`;
  try {
    await deleteDoc(doc(db, 'babies', babyId, 'growthRecords', recordId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function addWellnessLog(baby, actorUid, input) {
  const logId = makeDocId('well');
  const path = `babies/${baby.id}/wellnessLogs/${logId}`;
  if (!isValidDateString(input.logDate)) throw new Error('Valid log date is required.');
  if (!validateNumberInRange(input.sleepHours, 0, 24)) throw new Error('Sleep hours must be 0–24.');
  if (!validateNumberInRange(input.sunshineMinutes, 0, 300)) {
    throw new Error('Sunshine time must be 0–300 minutes.');
  }

  try {
    await setDoc(doc(db, 'babies', baby.id, 'wellnessLogs', logId), {
      ...getBabyLinks(baby),
      createdByUid: actorUid,
      babyId: baby.id,
      logDate: input.logDate,
      feedingType: input.feedingType,
      dietNotes: clampStr(input.dietNotes, 250),
      sleepHours: Math.round(input.sleepHours * 10) / 10,
      sunshineMinutes: Math.round(input.sunshineMinutes),
      gutHealthStatus: input.gutHealthStatus,
      playActivity: clampStr(input.playActivity, 150),
      parentalSupportNote: clampStr(input.parentalSupportNote, 250),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteWellnessLog(babyId, logId) {
  const path = `babies/${babyId}/wellnessLogs/${logId}`;
  try {
    await deleteDoc(doc(db, 'babies', babyId, 'wellnessLogs', logId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function toggleMilestoneStatus(babyId, milestoneId, achieved, notes) {
  const path = `babies/${babyId}/milestones/${milestoneId}`;
  try {
    await updateDoc(doc(db, 'babies', babyId, 'milestones', milestoneId), {
      achieved,
      achievedDate: achieved ? getTodayIso() : '',
      notes: clampStr(notes, 250),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function addMilestoneRecord(baby, actorUid, input) {
  const milestoneId = makeDocId('ms');
  const path = `babies/${baby.id}/milestones/${milestoneId}`;
  const cleanTitle = clampStr(input.title, 120);
  if (!cleanTitle) throw new Error('Milestone title is required.');

  try {
    await setDoc(doc(db, 'babies', baby.id, 'milestones', milestoneId), {
      ...getBabyLinks(baby),
      createdByUid: actorUid,
      babyId: baby.id,
      title: cleanTitle,
      category: input.category,
      targetAgeMonths: Math.min(48, Math.max(0, Math.round(input.targetAgeMonths))),
      achieved: false,
      achievedDate: '',
      notes: clampStr(input.notes, 250),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteMilestoneRecord(babyId, milestoneId) {
  const path = `babies/${babyId}/milestones/${milestoneId}`;
  try {
    await deleteDoc(doc(db, 'babies', babyId, 'milestones', milestoneId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function addReminderRecord(baby, actorUid, input) {
  const reminderId = makeDocId('rem');
  const path = `babies/${baby.id}/reminders/${reminderId}`;
  const cleanTitle = clampStr(input.title, 120);
  const cleanMsg = clampStr(input.message, 500);
  if (!cleanTitle || !cleanMsg) throw new Error('Reminder title and message are required.');
  if (!isValidDateString(input.dueDate)) throw new Error('Valid due date is required.');

  try {
    await setDoc(doc(db, 'babies', baby.id, 'reminders', reminderId), {
      ...getBabyLinks(baby),
      createdByUid: actorUid,
      babyId: baby.id,
      senderName: clampStr(input.senderName, 100) || 'GrowWell Care',
      senderRole: input.senderRole,
      title: cleanTitle,
      message: cleanMsg,
      reminderType: input.reminderType,
      dueDate: input.dueDate,
      status: 'unread',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function acknowledgeReminder(babyId, reminderId) {
  const path = `babies/${babyId}/reminders/${reminderId}`;
  try {
    await updateDoc(doc(db, 'babies', babyId, 'reminders', reminderId), {
      status: 'acknowledged',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteReminderRecord(babyId, reminderId) {
  const path = `babies/${babyId}/reminders/${reminderId}`;
  try {
    await deleteDoc(doc(db, 'babies', babyId, 'reminders', reminderId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
