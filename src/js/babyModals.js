import { icon } from './icons.js';
import {
  escapeHtml,
  formatAgeLabel,
  formatDisplayDate,
  getTodayIso,
  isValidDateString,
  normalizeEmail,
  normalizePhone,
  renderResilientImage,
  validateNumberInRange,
} from './validation.js';

const BLOOD_GROUPS = ['Unknown', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

export function openBabyFormModal({
  mode,
  portalMode,
  currentUserEmail,
  currentUserPhone,
  initialBaby,
  onSubmit,
}) {
  let animatedOnce = false;
  const backdrop = document.createElement('div');
  backdrop.className =
    'fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto gw-backdrop-in';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-labelledby', 'baby-form-title');
  document.body.appendChild(backdrop);

  const state = {
    name: initialBaby?.name || '',
    dateOfBirth: initialBaby?.dateOfBirth || getTodayIso(),
    gender: initialBaby?.gender || 'female',
    bloodGroup: initialBaby?.bloodGroup || 'Unknown',
    birthWeightKg: String(initialBaby?.birthWeightKg ?? 3.2),
    birthHeightCm: String(initialBaby?.birthHeightCm ?? 49.5),
    allergies: initialBaby?.allergies || '',
    emergencyContact: initialBaby?.emergencyContact || '',
    pediatricianName: initialBaby?.pediatricianName || '',
    medicalNotes: initialBaby?.medicalNotes || '',
    parentEmail: initialBaby?.parentEmail ?? (portalMode === 'parent' ? currentUserEmail || '' : ''),
    parentPhone: initialBaby?.parentPhone ?? (portalMode === 'parent' ? currentUserPhone || '' : ''),
    assignedDoctorEmail:
      initialBaby?.assignedDoctorEmail ?? (portalMode === 'doctor' ? currentUserEmail || '' : ''),
    assignedDoctorPhone:
      initialBaby?.assignedDoctorPhone ?? (portalMode === 'doctor' ? currentUserPhone || '' : ''),
    seedStandardSchedule: true,
    error: '',
    submitting: false,
  };

  const close = () => backdrop.remove();

  const render = () => {
    const enterClass = animatedOnce ? '' : 'gw-panel-in';
    animatedOnce = true;
    backdrop.innerHTML = `
      <div class="bg-white border border-slate-200 rounded-xl max-w-xl w-full p-6 sm:p-8 my-8 ${enterClass}">
        <div class="flex items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <h2 id="baby-form-title" class="text-lg font-bold text-slate-900">
            ${mode === 'create' ? 'Create Baby Digital Health Card' : 'Update Baby Health Card'}
          </h2>
          <button
            type="button"
            data-bf-close
            aria-label="Close form"
            class="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 transition-colors"
          >
            ${icon('x', 'w-5 h-5')}
          </button>
        </div>

        <form data-bf-form class="mt-5 space-y-4">
          ${
            state.error
              ? `<div class="p-3 text-xs font-medium text-red-800 bg-red-50 border border-red-200 rounded-lg">${escapeHtml(state.error)}</div>`
              : ''
          }

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label class="block text-xs font-medium text-slate-700 mb-1">Baby Full Name *</label>
              <input type="text" required maxlength="80" data-bf-field="name" value="${escapeHtml(state.name)}" placeholder="e.g., Aarav Sharma" class="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700" />
            </div>
            <div>
              <label class="block text-xs font-medium text-slate-700 mb-1">Date of Birth *</label>
              <input type="date" required max="${getTodayIso()}" data-bf-field="dateOfBirth" value="${escapeHtml(state.dateOfBirth)}" class="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700" />
            </div>
            <div>
              <label class="block text-xs font-medium text-slate-700 mb-1">Gender</label>
              <select data-bf-field="gender" class="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700">
                <option value="female" ${state.gender === 'female' ? 'selected' : ''}>Female</option>
                <option value="male" ${state.gender === 'male' ? 'selected' : ''}>Male</option>
                <option value="other" ${state.gender === 'other' ? 'selected' : ''}>Other</option>
              </select>
            </div>
            <div>
              <label class="block text-xs font-medium text-slate-700 mb-1">Blood Group</label>
              <select data-bf-field="bloodGroup" class="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700">
                ${BLOOD_GROUPS.map(
                  (bg) =>
                    `<option value="${bg}" ${state.bloodGroup === bg ? 'selected' : ''}>${bg}</option>`
                ).join('')}
              </select>
            </div>
            <div>
              <label class="block text-xs font-medium text-slate-700 mb-1">Birth Weight (kg)</label>
              <input type="number" step="0.05" min="0.4" max="15" required data-bf-field="birthWeightKg" value="${escapeHtml(state.birthWeightKg)}" class="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700" />
            </div>
            <div>
              <label class="block text-xs font-medium text-slate-700 mb-1">Birth Height (cm)</label>
              <input type="number" step="0.5" min="25" max="100" required data-bf-field="birthHeightCm" value="${escapeHtml(state.birthHeightCm)}" class="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700" />
            </div>
          </div>

          <div class="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
            <div>
              <p class="text-xs font-semibold text-slate-900">Parent &amp; Doctor Care Linking</p>
              <p class="text-xs text-slate-500 mt-0.5">
                Link the parent and pediatrician so both can view/edit records and share reminders.
              </p>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-xs text-slate-600 mb-1">Parent Email</label>
                <input type="email" maxlength="160" data-bf-field="parentEmail" value="${escapeHtml(state.parentEmail)}" placeholder="parent@example.com" class="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs" />
              </div>
              <div>
                <label class="block text-xs text-slate-600 mb-1">Parent Mobile Number</label>
                <input type="tel" maxlength="24" data-bf-field="parentPhone" value="${escapeHtml(state.parentPhone)}" placeholder="+919876543210" class="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono tabular-nums" />
              </div>
              <div>
                <label class="block text-xs text-slate-600 mb-1">Assigned Doctor Email</label>
                <input type="email" maxlength="160" data-bf-field="assignedDoctorEmail" value="${escapeHtml(state.assignedDoctorEmail)}" placeholder="doctor@clinic.com" class="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs" />
              </div>
              <div>
                <label class="block text-xs text-slate-600 mb-1">Assigned Doctor Mobile</label>
                <input type="tel" maxlength="24" data-bf-field="assignedDoctorPhone" value="${escapeHtml(state.assignedDoctorPhone)}" placeholder="+919826000000" class="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono tabular-nums" />
              </div>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label class="block text-xs font-medium text-slate-700 mb-1">Pediatrician / Clinic Name</label>
              <input type="text" maxlength="120" data-bf-field="pediatricianName" value="${escapeHtml(state.pediatricianName)}" placeholder="e.g., Dr. R. Verma · Elgin Hospital" class="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm" />
            </div>
            <div>
              <label class="block text-xs font-medium text-slate-700 mb-1">Emergency Contact Phone</label>
              <input type="text" maxlength="150" data-bf-field="emergencyContact" value="${escapeHtml(state.emergencyContact)}" placeholder="e.g., +91 98260 XXXXX" class="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono tabular-nums" />
            </div>
          </div>

          <div>
            <label class="block text-xs font-medium text-slate-700 mb-1">Known Allergies</label>
            <input type="text" maxlength="300" data-bf-field="allergies" value="${escapeHtml(state.allergies)}" placeholder="e.g., None known, or Lactose sensitivity" class="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm" />
          </div>

          <div>
            <label class="block text-xs font-medium text-slate-700 mb-1">Medical History &amp; Delivery Notes</label>
            <textarea rows="2" maxlength="600" data-bf-field="medicalNotes" placeholder="Birth APGAR notes, NICU summary, or recurring guidance..." class="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm">${escapeHtml(state.medicalNotes)}</textarea>
          </div>

          ${
            mode === 'create'
              ? `<label class="flex items-start gap-2.5 p-3 bg-slate-50 border border-slate-200 rounded-lg cursor-pointer">
                  <input type="checkbox" data-bf-seed ${state.seedStandardSchedule ? 'checked' : ''} class="mt-0.5 rounded border-slate-300 text-teal-700 focus:ring-teal-700" />
                  <span class="text-xs text-slate-700 leading-relaxed">
                    Automatically generate the standard 0–24 month Pediatric Immunization Schedule (13 doses) and 12 Core Developmental Milestones from date of birth.
                  </span>
                </label>`
              : ''
          }

          <div class="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
            <button type="button" data-bf-cancel class="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors">
              Cancel
            </button>
            <button type="submit" ${state.submitting ? 'disabled' : ''} class="px-5 py-2 text-sm font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors">
              ${state.submitting ? 'Saving...' : mode === 'create' ? 'Save Health Card' : 'Update Profile'}
            </button>
          </div>
        </form>
      </div>
    `;

    backdrop.querySelector('[data-bf-close]')?.addEventListener('click', close);
    backdrop.querySelector('[data-bf-cancel]')?.addEventListener('click', close);
    backdrop.querySelectorAll('[data-bf-field]').forEach((el) => {
      el.addEventListener('input', (e) => {
        const field = el.getAttribute('data-bf-field');
        state[field] = e.target.value;
      });
    });
    backdrop.querySelector('[data-bf-seed]')?.addEventListener('change', (e) => {
      state.seedStandardSchedule = e.target.checked;
    });

    backdrop.querySelector('[data-bf-form]')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      state.error = '';
      const trimmedName = state.name.trim();
      if (!trimmedName || trimmedName.length > 80) {
        state.error = 'Please enter a baby name (1–80 characters).';
        render();
        return;
      }
      if (!isValidDateString(state.dateOfBirth)) {
        state.error = 'Please enter a valid date of birth.';
        render();
        return;
      }
      const weight = Number(state.birthWeightKg);
      const height = Number(state.birthHeightCm);
      if (!validateNumberInRange(weight, 0.4, 15)) {
        state.error = 'Birth weight must be between 0.4 and 15 kg.';
        render();
        return;
      }
      if (!validateNumberInRange(height, 25, 100)) {
        state.error = 'Birth height must be between 25 and 100 cm.';
        render();
        return;
      }

      state.submitting = true;
      render();
      try {
        await onSubmit({
          name: trimmedName,
          dateOfBirth: state.dateOfBirth,
          gender: state.gender,
          bloodGroup: state.bloodGroup,
          birthWeightKg: weight,
          birthHeightCm: height,
          allergies: state.allergies.trim(),
          emergencyContact: state.emergencyContact.trim(),
          pediatricianName: state.pediatricianName.trim(),
          medicalNotes: state.medicalNotes.trim(),
          parentEmail: normalizeEmail(state.parentEmail),
          parentPhone: normalizePhone(state.parentPhone),
          assignedDoctorEmail: normalizeEmail(state.assignedDoctorEmail),
          assignedDoctorPhone: normalizePhone(state.assignedDoctorPhone),
          seedStandardSchedule: state.seedStandardSchedule,
        });
        close();
      } catch (err) {
        state.error = err instanceof Error ? err.message : 'Unable to save baby profile.';
        state.submitting = false;
        render();
      }
    });
  };

  render();
}

export function openEmergencyCardModal({ baby, vaccinations, latestGrowth }) {
  const completedVaccines = vaccinations.filter((v) => v.status === 'completed');
  const pendingVaccines = vaccinations.filter((v) => v.status !== 'completed');

  const backdrop = document.createElement('div');
  backdrop.className =
    'fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto gw-backdrop-in';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-labelledby', 'emergency-card-title');
  document.body.appendChild(backdrop);

  backdrop.innerHTML = `
    <div class="bg-white border border-slate-200 rounded-xl max-w-2xl w-full p-6 sm:p-8 my-8 gw-panel-in">
      <div class="flex items-start justify-between gap-4 pb-5 border-b border-slate-200">
        <div class="flex items-center gap-4">
          ${renderResilientImage({
            src: '/src/assets/images/avatar_baby_default_1796122872553.jpg',
            alt: `${baby.name} profile portrait`,
            className: 'w-16 h-16 rounded-xl border border-slate-200 shrink-0',
          })}
          <div>
            <p class="text-xs font-medium text-teal-800 mb-1">
              GrowWell Digital Health Card · Emergency &amp; Clinic Recall
            </p>
            <h2 id="emergency-card-title" class="text-2xl font-bold text-slate-900">${escapeHtml(baby.name)}</h2>
            <p class="text-xs text-slate-500 mt-1 font-mono tabular-nums">
              DOB ${escapeHtml(formatDisplayDate(baby.dateOfBirth))} · Age ${escapeHtml(formatAgeLabel(baby.dateOfBirth))} · Blood Group ${escapeHtml(baby.bloodGroup)}
            </p>
          </div>
        </div>
        <button
          type="button"
          data-ec-close
          aria-label="Close emergency health card"
          class="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 transition-colors no-print"
        >
          ${icon('x', 'w-5 h-5')}
        </button>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-6 py-6 border-b border-slate-200">
        <div>
          <h3 class="text-xs font-semibold text-slate-500 mb-2">Critical Medical Information</h3>
          <dl class="space-y-2 text-sm">
            <div>
              <dt class="text-xs text-slate-500">Known Allergies</dt>
              <dd class="font-medium text-slate-900">${escapeHtml(baby.allergies || 'None reported')}</dd>
            </div>
            <div>
              <dt class="text-xs text-slate-500">Emergency Contact</dt>
              <dd class="font-medium text-slate-900 font-mono tabular-nums">${escapeHtml(baby.emergencyContact || 'Not recorded')}</dd>
            </div>
            <div>
              <dt class="text-xs text-slate-500">Primary Pediatrician</dt>
              <dd class="font-medium text-slate-900">${escapeHtml(baby.pediatricianName || 'Not assigned')}</dd>
            </div>
          </dl>
        </div>

        <div>
          <h3 class="text-xs font-semibold text-slate-500 mb-2">Latest Growth Attributes</h3>
          <dl class="grid grid-cols-2 gap-3 text-sm">
            <div class="bg-slate-50 border border-slate-200 rounded-lg p-3">
              <dt class="text-xs text-slate-500">Weight</dt>
              <dd class="text-base font-semibold text-slate-900 font-mono tabular-nums mt-0.5">
                ${escapeHtml(latestGrowth ? `${latestGrowth.weightKg} kg` : `${baby.birthWeightKg} kg`)}
              </dd>
            </div>
            <div class="bg-slate-50 border border-slate-200 rounded-lg p-3">
              <dt class="text-xs text-slate-500">Height</dt>
              <dd class="text-base font-semibold text-slate-900 font-mono tabular-nums mt-0.5">
                ${escapeHtml(latestGrowth ? `${latestGrowth.heightCm} cm` : `${baby.birthHeightCm} cm`)}
              </dd>
            </div>
            <div class="bg-slate-50 border border-slate-200 rounded-lg p-3">
              <dt class="text-xs text-slate-500">Head Circ.</dt>
              <dd class="text-base font-semibold text-slate-900 font-mono tabular-nums mt-0.5">
                ${escapeHtml(latestGrowth ? `${latestGrowth.headCircumferenceCm} cm` : '34.2 cm')}
              </dd>
            </div>
            <div class="bg-slate-50 border border-slate-200 rounded-lg p-3">
              <dt class="text-xs text-slate-500">Last Measured</dt>
              <dd class="text-xs font-medium text-slate-900 font-mono tabular-nums mt-1">
                ${escapeHtml(latestGrowth ? formatDisplayDate(latestGrowth.recordedDate) : formatDisplayDate(baby.dateOfBirth))}
              </dd>
            </div>
          </dl>
        </div>
      </div>

      ${
        baby.medicalNotes
          ? `<div class="py-4 border-b border-slate-200">
              <h3 class="text-xs font-semibold text-slate-500 mb-1">Medical History &amp; Notes</h3>
              <p class="text-sm text-slate-700 leading-relaxed">${escapeHtml(baby.medicalNotes)}</p>
            </div>`
          : ''
      }

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-6 py-5">
        <div>
          <h3 class="text-xs font-semibold text-green-800 mb-2">
            Completed Immunizations (${completedVaccines.length})
          </h3>
          ${
            completedVaccines.length === 0
              ? '<p class="text-xs text-slate-500">No completed vaccinations recorded yet.</p>'
              : `<ul class="space-y-1.5 text-xs text-slate-700 max-h-40 overflow-y-auto">
                  ${completedVaccines
                    .map(
                      (v) => `
                    <li class="flex items-center justify-between gap-2">
                      <span class="truncate">${escapeHtml(v.vaccineName)}</span>
                      <span class="font-mono tabular-nums text-slate-500 shrink-0">
                        ${escapeHtml(formatDisplayDate(v.administeredDate || v.dueDate))}
                      </span>
                    </li>
                  `
                    )
                    .join('')}
                </ul>`
          }
        </div>
        <div>
          <h3 class="text-xs font-semibold text-amber-800 mb-2">
            Upcoming / Due Doses (${pendingVaccines.length})
          </h3>
          ${
            pendingVaccines.length === 0
              ? '<p class="text-xs text-slate-500">All scheduled vaccinations are complete.</p>'
              : `<ul class="space-y-1.5 text-xs text-slate-700 max-h-40 overflow-y-auto">
                  ${pendingVaccines
                    .slice(0, 6)
                    .map(
                      (v) => `
                    <li class="flex items-center justify-between gap-2">
                      <span class="truncate">${escapeHtml(v.vaccineName)}</span>
                      <span class="font-mono tabular-nums text-slate-500 shrink-0">
                        ${escapeHtml(formatDisplayDate(v.dueDate))}
                      </span>
                    </li>
                  `
                    )
                    .join('')}
                </ul>`
          }
        </div>
      </div>

      <div class="pt-4 border-t border-slate-200 flex items-center justify-end gap-3 no-print">
        <button type="button" data-ec-close class="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors">
          Close
        </button>
        <button type="button" data-ec-print class="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors">
          ${icon('printer', 'w-4 h-4')}
          <span>Print Health Card</span>
        </button>
      </div>
    </div>
  `;

  backdrop.querySelectorAll('[data-ec-close]').forEach((btn) => {
    btn.addEventListener('click', () => backdrop.remove());
  });
  backdrop.querySelector('[data-ec-print]')?.addEventListener('click', () => {
    window.print();
  });
}
