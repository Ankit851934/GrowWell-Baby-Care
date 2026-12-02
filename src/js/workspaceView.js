import { sendEmailVerification } from 'firebase/auth';
import {
  acknowledgeReminder,
  addGrowthRecord,
  addMilestoneRecord,
  addReminderRecord,
  addVaccinationRecord,
  addWellnessLog,
  createBabyProfile,
  deleteBabyProfile,
  deleteGrowthRecord,
  deleteMilestoneRecord,
  deleteReminderRecord,
  deleteVaccinationRecord,
  deleteWellnessLog,
  markVaccinationCompleted,
  subscribeBabiesForUser,
  subscribeBabyGrowthRecords,
  subscribeBabyMilestones,
  subscribeBabyReminders,
  subscribeBabyVaccinations,
  subscribeBabyWellnessLogs,
  subscribeUserProfile,
  toggleMilestoneStatus,
  updateBabyProfile,
  updateGrowthRecord,
  updateUserPortalPreferences,
  updateVaccinationRecord,
} from './firestoreService.js';
import { openBabyFormModal, openEmergencyCardModal } from './babyModals.js';
import { renderGrowthTracker } from './growthTracker.js';
import { renderHealthcareDirectory } from './healthcareDirectory.js';
import { icon } from './icons.js';
import {
  escapeHtml,
  formatAgeLabel,
  formatDisplayDate,
  getTodayIso,
  inferVaccineStatus,
  renderResilientImage,
} from './validation.js';

const TAB_LABELS = {
  overview: 'Overview',
  vaccinations: 'Vaccinations',
  growth: 'Growth Tracker',
  wellness: 'Fun & Fitness',
  milestones: 'Milestones',
  reminders: 'Reminders',
  directory: 'Clinic Directory',
};

const FEEDING_LABELS = {
  breast_milk: 'Breast Milk',
  formula: 'Formula Feed',
  solid_food: 'Solid Food',
  mixed: 'Mixed Diet',
};

const GUT_LABELS = {
  comfortable: { label: 'Comfortable Digestion', tone: 'text-green-700' },
  mild_gas: { label: 'Mild Gas', tone: 'text-amber-700' },
  constipation: { label: 'Constipation Noted', tone: 'text-amber-700' },
  attention: { label: 'Needs Pediatric Review', tone: 'text-red-700' },
};

const REMINDER_TYPE_LABELS = {
  vaccination: 'Vaccination',
  checkup: 'Clinic Checkup',
  nutrition: 'Diet & Nutrition',
  general: 'General Care',
};

export function mountWorkspace(root, { user, onSignOut }) {
  const state = {
    activeTab: 'overview',
    sidebarOpen: false,
    userProfile: null,
    babies: [],
    loadingBabies: true,
    selectedBabyId: '',
    vaccinations: [],
    growthRecords: [],
    wellnessLogs: [],
    milestones: [],
    reminders: [],
    loadingSubdata: false,
    actionBanner: null,
    notifPermission:
      typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'denied',

    vaxFilter: 'all',
    vaxSearch: '',
    completingVaxId: null,
    completeDate: getTodayIso(),
    completeClinic: '',
    completeNotes: '',
    editingVaxId: null,
    editVaxDueDate: '',
    editVaxClinic: '',
    editVaxNotes: '',
    showAddVax: false,
    newVaxName: '',
    newVaxDose: '',
    newVaxAgeMo: '6',
    newVaxDueDate: getTodayIso(),
    newVaxNotes: '',

    editingGrowthId: null,
    growthDate: getTodayIso(),
    growthWeight: '',
    growthHeight: '',
    growthHead: '',
    growthNotes: '',
    savingGrowth: false,

    wellDate: getTodayIso(),
    wellFeeding: 'breast_milk',
    wellDietNotes: '',
    wellSleep: '12.5',
    wellSunshine: '20',
    wellGut: 'comfortable',
    wellPlay: '',
    wellSupport: '',
    savingWell: false,

    msCategoryFilter: 'all',
    newMsTitle: '',
    newMsCategory: 'physical',
    newMsAge: '6',
    savingMs: false,

    remTitle: '',
    remType: 'vaccination',
    remDueDate: getTodayIso(),
    remMessage: '',
    savingRem: false,
  };

  let unsubProfile = null;
  let unsubBabies = null;
  let subUnsubs = [];
  let subscribedBabyId = '';
  let bannerTimer = null;
  let lastRenderedTab = '';

  const showNotice = (type, text) => {
    state.actionBanner = { type, text };
    if (bannerTimer) window.clearTimeout(bannerTimer);
    bannerTimer = window.setTimeout(() => {
      state.actionBanner = null;
      render();
    }, 4500);
    render();
  };

  const getActiveBaby = () => state.babies.find((b) => b.id === state.selectedBabyId) || null;
  const getPortalMode = () => state.userProfile?.portalMode || 'parent';

  const clearSubListeners = () => {
    subUnsubs.forEach((u) => u());
    subUnsubs = [];
    subscribedBabyId = '';
  };

  const syncSubListeners = () => {
    const activeBaby = getActiveBaby();
    const nextId = activeBaby ? activeBaby.id : '';
    if (nextId === subscribedBabyId) return;

    clearSubListeners();
    if (!activeBaby) {
      state.vaccinations = [];
      state.growthRecords = [];
      state.wellnessLogs = [];
      state.milestones = [];
      state.reminders = [];
      state.loadingSubdata = false;
      return;
    }

    subscribedBabyId = activeBaby.id;
    state.loadingSubdata = true;
    let settled = 0;
    const markSettled = () => {
      settled += 1;
      if (settled >= 5) {
        state.loadingSubdata = false;
      }
      render();
    };

    subUnsubs = [
      subscribeBabyVaccinations(activeBaby, user, (rows) => {
        state.vaccinations = rows;
        markSettled();
      }),
      subscribeBabyGrowthRecords(activeBaby, user, (rows) => {
        state.growthRecords = rows;
        markSettled();
      }),
      subscribeBabyWellnessLogs(activeBaby, user, (rows) => {
        state.wellnessLogs = rows;
        markSettled();
      }),
      subscribeBabyMilestones(activeBaby, user, (rows) => {
        state.milestones = rows;
        markSettled();
      }),
      subscribeBabyReminders(activeBaby, user, (rows) => {
        state.reminders = rows;
        maybeNotifyBrowser(activeBaby, rows);
        markSettled();
      }),
    ];
  };

  const maybeNotifyBrowser = (baby, rows) => {
    if (
      getPortalMode() !== 'parent' ||
      typeof window === 'undefined' ||
      !('Notification' in window) ||
      Notification.permission !== 'granted'
    ) {
      return;
    }
    const unread = rows.filter((r) => r.status === 'unread');
    if (unread.length === 0) return;
    const latest = unread[0];
    const shownKey = `gw_notif_${latest.id}`;
    if (!sessionStorage.getItem(shownKey)) {
      sessionStorage.setItem(shownKey, '1');
      try {
        new Notification(`GrowWell Reminder for ${baby.name}`, {
          body: `${latest.title} — ${latest.message}`,
        });
      } catch {
        // ignore iframe notification restrictions
      }
    }
  };

  const openBabyModal = (mode) => {
    const activeBaby = getActiveBaby();
    openBabyFormModal({
      mode,
      portalMode: getPortalMode(),
      currentUserEmail: user.email,
      currentUserPhone: user.phoneNumber,
      initialBaby: mode === 'edit' && activeBaby ? activeBaby : undefined,
      onSubmit: async (data) => {
        if (mode === 'edit' && activeBaby) {
          await updateBabyProfile(activeBaby, user, data);
          showNotice('success', `Updated ${data.name}'s digital health card.`);
        } else {
          const id = await createBabyProfile(user.uid, data);
          state.selectedBabyId = id;
          syncSubListeners();
          showNotice('success', `Created digital health card for ${data.name}.`);
        }
      },
    });
  };

  const render = () => {
    const activeBaby = getActiveBaby();
    const portalMode = getPortalMode();

    const enrichedVaccinations = state.vaccinations.map((v) => ({
      ...v,
      effectiveStatus: inferVaccineStatus(v.dueDate, v.status),
    }));
    const reminderVaccines = enrichedVaccinations.filter(
      (v) => v.effectiveStatus === 'overdue' || v.effectiveStatus === 'due'
    );
    const completedVaccines = enrichedVaccinations.filter(
      (v) => v.effectiveStatus === 'completed'
    );
    const upcomingVaccines = enrichedVaccinations.filter(
      (v) => v.effectiveStatus === 'upcoming'
    );
    const unreadReminders = state.reminders.filter((r) => r.status === 'unread');
    const totalAlertsCount = unreadReminders.length + reminderVaccines.length;
    const completedVaccinesCount = completedVaccines.length;
    const latestGrowth =
      state.growthRecords.length > 0 ? state.growthRecords[state.growthRecords.length - 1] : null;
    const achievedMilestonesCount = state.milestones.filter((m) => m.achieved).length;

    const filteredVaccinations = enrichedVaccinations.filter((v) => {
      if (state.vaxFilter === 'due' && v.effectiveStatus !== 'due' && v.effectiveStatus !== 'overdue') {
        return false;
      }
      if (state.vaxFilter === 'upcoming' && v.effectiveStatus !== 'upcoming') return false;
      if (state.vaxFilter === 'completed' && v.effectiveStatus !== 'completed') return false;
      const q = state.vaxSearch.trim().toLowerCase();
      if (!q) return true;
      return (
        v.vaccineName.toLowerCase().includes(q) ||
        v.doseLabel.toLowerCase().includes(q) ||
        v.clinicName.toLowerCase().includes(q)
      );
    });

    const filteredMilestones =
      state.msCategoryFilter === 'all'
        ? state.milestones
        : state.milestones.filter((m) => m.category === state.msCategoryFilter);

    const completingVax = enrichedVaccinations.find((v) => v.id === state.completingVaxId) || null;
    const editingVax = enrichedVaccinations.find((v) => v.id === state.editingVaxId) || null;

    const navItems = [
      { id: 'overview', label: 'Overview', iconName: 'baby' },
      { id: 'vaccinations', label: 'Vaccinations', iconName: 'syringe', badge: reminderVaccines.length || undefined },
      { id: 'growth', label: 'Growth Tracker', iconName: 'trendingUp' },
      { id: 'wellness', label: 'Fun & Fitness', iconName: 'sun' },
      { id: 'milestones', label: 'Milestones', iconName: 'activity' },
      { id: 'reminders', label: 'Reminders', iconName: 'bell', badge: unreadReminders.length || undefined },
      { id: 'directory', label: 'Clinic Directory', iconName: 'building2' },
    ];

    const displayUserName =
      state.userProfile?.displayName || user.displayName || 'GrowWell User';
    const userIdentifier = user.email || user.phoneNumber || 'Authenticated Session';

    root.innerHTML = `
      <div class="min-h-screen bg-slate-50 text-slate-900 flex">
        ${
          state.sidebarOpen
            ? `<div data-close-sidebar class="fixed inset-0 z-40 bg-slate-900/40 lg:hidden"></div>`
            : ''
        }

        <aside class="fixed lg:sticky top-0 left-0 z-50 h-screen w-64 bg-white border-r border-slate-200 flex flex-col justify-between transition-transform duration-200 ${
          state.sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }">
          <div class="p-5 space-y-5 overflow-y-auto">
            <div class="flex items-center justify-between">
              <span class="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">GrowWell</span>
              <button type="button" data-close-sidebar aria-label="Close sidebar" class="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 rounded-md">
                ${icon('x', 'w-4 h-4')}
              </button>
            </div>

            <div class="space-y-1.5">
              <span class="block text-xs font-medium text-slate-500">Workspace Role</span>
              <div class="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  data-switch-mode="parent"
                  class="flex items-center justify-center gap-1.5 py-1.5 px-2 text-xs font-medium rounded-md transition-colors ${
                    portalMode === 'parent' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }"
                >
                  ${icon('userRound', 'w-3.5 h-3.5')}
                  <span>Parent</span>
                </button>
                <button
                  type="button"
                  data-switch-mode="doctor"
                  class="flex items-center justify-center gap-1.5 py-1.5 px-2 text-xs font-medium rounded-md transition-colors ${
                    portalMode === 'doctor' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }"
                >
                  ${icon('stethoscope', 'w-3.5 h-3.5')}
                  <span>Doctor</span>
                </button>
              </div>
            </div>

            <div class="space-y-2">
              <label for="baby-selector" class="block text-xs font-medium text-slate-500">
                ${portalMode === 'doctor' ? 'Patient Health Cards' : 'Active Child Profile'}
              </label>
              ${
                state.babies.length > 0
                  ? `<select
                      id="baby-selector"
                      data-baby-select
                      class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                    >
                      ${state.babies
                        .map(
                          (b) =>
                            `<option value="${escapeHtml(b.id)}" ${b.id === state.selectedBabyId ? 'selected' : ''}>${escapeHtml(b.name)} (${escapeHtml(formatAgeLabel(b.dateOfBirth))})</option>`
                        )
                        .join('')}
                    </select>`
                  : `<p class="text-xs text-slate-500 py-1">No baby profiles linked yet</p>`
              }

              <button
                type="button"
                data-add-baby
                class="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 transition-colors"
              >
                ${icon('plus', 'w-3.5 h-3.5')}
                <span>${portalMode === 'doctor' ? 'Add Patient Card' : 'Add Baby Profile'}</span>
              </button>
            </div>

            <nav aria-label="Workspace sections" class="space-y-1">
              ${navItems
                .map((item) => {
                  const isActive = state.activeTab === item.id;
                  return `
                    <button
                      type="button"
                      data-tab-btn="${item.id}"
                      class="w-full flex items-center justify-between px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                        isActive ? 'bg-teal-700 text-white' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                      }"
                    >
                      <span class="inline-flex items-center gap-2.5">
                        ${icon(item.iconName, 'w-4 h-4')}
                        <span>${item.label}</span>
                      </span>
                      ${
                        item.badge !== undefined
                          ? `<span class="text-xs font-mono tabular-nums ${isActive ? 'text-teal-100' : 'text-amber-700 font-semibold'}">${item.badge}</span>`
                          : ''
                      }
                    </button>
                  `;
                })
                .join('')}
            </nav>
          </div>

          <div class="p-4 border-t border-slate-200 space-y-3">
            <div class="min-w-0">
              <p class="text-xs font-semibold text-slate-900 truncate">${escapeHtml(displayUserName)}</p>
              <p class="text-xs text-slate-500 truncate">${escapeHtml(userIdentifier)}</p>
              <p class="text-[11px] text-teal-800 font-medium mt-0.5">
                ${portalMode === 'doctor' ? 'Doctor / Clinic Access' : 'Parent / Caregiver Access'}
              </p>
            </div>
            <button
              type="button"
              data-signout
              class="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
            >
              ${icon('logOut', 'w-3.5 h-3.5')}
              <span>Sign Out / Switch Account</span>
            </button>
          </div>
        </aside>

        <div class="flex-1 min-w-0 flex flex-col">
          <header class="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-slate-200 h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
            <div class="flex items-center gap-3 min-w-0">
              <button type="button" data-open-sidebar aria-label="Open navigation sidebar" class="lg:hidden p-2 text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-100">
                ${icon('menu', 'w-5 h-5')}
              </button>
              <div class="flex items-center gap-2 text-sm min-w-0 truncate">
                <span class="text-slate-500 hidden sm:inline">
                  ${portalMode === 'doctor' ? 'Doctor Console' : 'GrowWell'}
                </span>
                ${
                  activeBaby
                    ? `<span class="text-slate-400 hidden sm:inline">/</span>
                       <span class="font-medium text-slate-700 truncate">${escapeHtml(activeBaby.name)}</span>`
                    : ''
                }
                <span class="text-slate-400">/</span>
                <span class="font-semibold text-slate-900">${TAB_LABELS[state.activeTab]}</span>
              </div>
            </div>

            <div class="flex items-center gap-2.5 shrink-0">
              ${
                activeBaby
                  ? `<button type="button" data-open-emergency class="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0">
                      ${icon('fileHeart', 'w-4 h-4')}
                      <span>Emergency Card</span>
                    </button>`
                  : ''
              }
            </div>
          </header>

          <main class="flex-1 p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto space-y-6">
            ${
              user.email && !user.emailVerified
                ? `<div class="p-3.5 bg-amber-50 border border-amber-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-950">
                    <span>
                      Verify your email address (${escapeHtml(user.email)}) so doctors or parents can automatically share linked baby cards with your account.
                    </span>
                    <button type="button" data-send-verify-email class="px-3 py-1.5 bg-white border border-amber-300 rounded-lg font-semibold hover:bg-amber-100 whitespace-nowrap shrink-0">
                      Send Verification Email
                    </button>
                  </div>`
                : ''
            }

            ${
              state.actionBanner
                ? `<div role="status" class="p-3.5 rounded-lg border text-sm flex items-center justify-between gap-3 ${
                    state.actionBanner.type === 'success'
                      ? 'bg-green-50 border-green-200 text-green-900'
                      : 'bg-red-50 border-red-200 text-red-900'
                  }">
                    <span>${escapeHtml(state.actionBanner.text)}</span>
                    <button type="button" data-dismiss-banner aria-label="Dismiss notice" class="p-1 opacity-70 hover:opacity-100">
                      ${icon('x', 'w-4 h-4')}
                    </button>
                  </div>`
                : ''
            }

            <div class="${state.activeTab !== lastRenderedTab ? 'gw-panel-in' : ''}">
              ${renderMainContent({
                activeBaby,
                portalMode,
                enrichedVaccinations,
                reminderVaccines,
                completedVaccines,
                upcomingVaccines,
                unreadReminders,
                totalAlertsCount,
                completedVaccinesCount,
                latestGrowth,
                achievedMilestonesCount,
                filteredVaccinations,
                filteredMilestones,
                completingVax,
                editingVax,
              })}
            </div>
          </main>
        </div>
      </div>
    `;

    lastRenderedTab = state.activeTab;
    bindEvents({ activeBaby, enrichedVaccinations, latestGrowth });
  };

  const renderMainContent = ({
    activeBaby,
    portalMode,
    enrichedVaccinations,
    reminderVaccines,
    completedVaccines,
    upcomingVaccines,
    unreadReminders,
    totalAlertsCount,
    completedVaccinesCount,
    latestGrowth,
    achievedMilestonesCount,
    filteredVaccinations,
    filteredMilestones,
    completingVax,
    editingVax,
  }) => {
    if (state.loadingBabies) {
      return `
        <div class="space-y-4">
          <div class="h-32 bg-white border border-slate-200 rounded-xl animate-pulse"></div>
          <div class="h-64 bg-white border border-slate-200 rounded-xl animate-pulse"></div>
        </div>
      `;
    }

    if (!activeBaby && state.activeTab !== 'directory') {
      return `
        <div class="bg-white border border-slate-200 rounded-xl p-8 sm:p-10 text-center max-w-2xl mx-auto mt-6">
          ${renderResilientImage({
            src: '/src/assets/images/avatar_baby_default_1796122872553.jpg',
            alt: 'Baby profile portrait',
            className: 'w-20 h-20 rounded-full mx-auto mb-4 border border-slate-200',
          })}
          <h1 class="font-display text-2xl font-bold text-slate-900">
            ${portalMode === 'doctor' ? 'Add your first pediatric patient card' : "Create your baby's digital health card"}
          </h1>
          <p class="text-sm text-slate-600 mt-2 leading-relaxed max-w-md mx-auto">
            ${
              portalMode === 'doctor'
                ? 'Create a patient record and link the parent email or mobile number so they receive vaccination schedules, growth charts, and doctor reminders.'
                : "Add your child's birth profile or ask your pediatrician to link your email/mobile number to automatically sync their immunization schedule and reminders."
            }
          </p>
          <div class="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button type="button" data-add-baby class="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors">
              ${icon('plus', 'w-4 h-4')}
              <span>${portalMode === 'doctor' ? 'Create Patient Card' : 'Create Baby Profile'}</span>
            </button>
            <button type="button" data-go-tab="directory" class="px-4 py-2.5 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors">
              Browse Clinic Directory
            </button>
          </div>
        </div>
      `;
    }

    if (state.activeTab === 'overview' && activeBaby) {
      return `
        <div class="space-y-6">
          ${
            portalMode === 'doctor'
              ? `<div class="bg-teal-50 border border-teal-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div class="flex items-start gap-3">
                    ${icon('stethoscope', 'w-5 h-5 text-teal-800 shrink-0 mt-0.5')}
                    <div>
                      <h2 class="text-sm font-semibold text-teal-950">
                        Doctor Management Active · ${state.babies.length} Patient Card${state.babies.length === 1 ? '' : 's'}
                      </h2>
                      <p class="text-xs text-teal-900 mt-0.5">
                        You can edit records, mark vaccinations, update growth metrics, and send reminders directly to ${escapeHtml(activeBaby.parentEmail || activeBaby.parentPhone || 'the linked parent')}.
                      </p>
                    </div>
                  </div>
                  <button type="button" data-go-tab="reminders" class="px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap shrink-0">
                    Send Parent Reminder
                  </button>
                </div>`
              : ''
          }

          ${
            totalAlertsCount > 0
              ? `<div class="bg-amber-50 border border-amber-200 rounded-xl p-5 space-y-3">
                  <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div class="flex items-start gap-3">
                      ${icon('alertCircle', 'w-5 h-5 text-amber-700 shrink-0 mt-0.5')}
                      <div>
                        <h2 class="text-sm font-semibold text-amber-950">
                          Active Parent Alerts (${unreadReminders.length} Care Reminder${unreadReminders.length === 1 ? '' : 's'} · ${reminderVaccines.length} Due/Overdue Vaccine${reminderVaccines.length === 1 ? '' : 's'})
                        </h2>
                        ${
                          unreadReminders[0]
                            ? `<p class="text-xs text-amber-900 mt-1">
                                Latest note from <span class="font-semibold">${escapeHtml(unreadReminders[0].senderName)}</span>: ${escapeHtml(unreadReminders[0].title)} (Due ${escapeHtml(formatDisplayDate(unreadReminders[0].dueDate))})
                              </p>`
                            : reminderVaccines[0]
                              ? `<p class="text-xs text-amber-900 mt-1">
                                  Next due: <span class="font-semibold">${escapeHtml(reminderVaccines[0].vaccineName)}</span> (${escapeHtml(reminderVaccines[0].doseLabel)}) · Target date <span class="font-mono tabular-nums">${escapeHtml(formatDisplayDate(reminderVaccines[0].dueDate))}</span>
                                </p>`
                              : ''
                        }
                      </div>
                    </div>
                    <div class="flex items-center gap-2 shrink-0">
                      ${
                        state.notifPermission !== 'granted'
                          ? `<button type="button" data-enable-notif class="px-3 py-2 text-xs font-medium text-amber-950 bg-white border border-amber-300 rounded-lg hover:bg-amber-100 whitespace-nowrap">
                              Enable Alerts
                            </button>`
                          : ''
                      }
                      <button type="button" data-go-tab="${unreadReminders.length > 0 ? 'reminders' : 'vaccinations'}" class="px-4 py-2 text-xs font-semibold text-amber-950 bg-white border border-amber-300 rounded-lg hover:bg-amber-100 transition-colors whitespace-nowrap">
                        ${unreadReminders.length > 0 ? 'View Reminders' : 'Review Schedule'}
                      </button>
                    </div>
                  </div>
                </div>`
              : ''
          }

          <div class="bg-white border border-slate-200 rounded-xl p-6">
            <div class="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-slate-100">
              <div class="flex items-center gap-4">
                ${renderResilientImage({
                  src: '/src/assets/images/avatar_baby_default_1796122872553.jpg',
                  alt: `${activeBaby.name} portrait`,
                  className: 'w-16 h-16 rounded-xl border border-slate-200 shrink-0',
                })}
                <div>
                  <p class="text-xs font-medium text-teal-800">Digital Baby Health Card</p>
                  <h1 class="font-display text-2xl font-bold text-slate-900 mt-0.5">${escapeHtml(activeBaby.name)}</h1>
                  <p class="text-xs text-slate-500 mt-1 font-mono tabular-nums">
                    DOB ${escapeHtml(formatDisplayDate(activeBaby.dateOfBirth))} · Age ${escapeHtml(formatAgeLabel(activeBaby.dateOfBirth))} · Blood Group ${escapeHtml(activeBaby.bloodGroup)} · ${escapeHtml(activeBaby.gender)}
                  </p>
                </div>
              </div>
              <div class="flex items-center gap-2 shrink-0">
                <button type="button" data-edit-baby class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors">
                  ${icon('edit3', 'w-3.5 h-3.5')}
                  <span>Edit Card</span>
                </button>
                ${
                  activeBaby.ownerId === user.uid
                    ? `<button type="button" data-delete-baby class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 border border-slate-200 rounded-lg hover:bg-red-50 transition-colors">
                        ${icon('trash2', 'w-3.5 h-3.5')}
                        <span>Delete</span>
                      </button>`
                    : ''
                }
              </div>
            </div>

            <dl class="grid grid-cols-2 lg:grid-cols-4 gap-5 pt-5">
              <div>
                <dt class="text-xs text-slate-500">Current Weight</dt>
                <dd class="text-xl font-bold text-slate-900 font-mono tabular-nums mt-1">
                  ${escapeHtml(latestGrowth ? `${latestGrowth.weightKg} kg` : `${activeBaby.birthWeightKg} kg`)}
                </dd>
                <dd class="text-xs text-slate-500 mt-0.5">Birth: ${escapeHtml(activeBaby.birthWeightKg)} kg</dd>
              </div>
              <div>
                <dt class="text-xs text-slate-500">Current Height</dt>
                <dd class="text-xl font-bold text-slate-900 font-mono tabular-nums mt-1">
                  ${escapeHtml(latestGrowth ? `${latestGrowth.heightCm} cm` : `${activeBaby.birthHeightCm} cm`)}
                </dd>
                <dd class="text-xs text-slate-500 mt-0.5">Birth: ${escapeHtml(activeBaby.birthHeightCm)} cm</dd>
              </div>
              <div>
                <dt class="text-xs text-slate-500">Immunizations Completed</dt>
                <dd class="text-xl font-bold text-slate-900 font-mono tabular-nums mt-1">
                  ${completedVaccinesCount} / ${enrichedVaccinations.length}
                </dd>
                <dd class="text-xs text-slate-500 mt-0.5">${reminderVaccines.length} due or overdue</dd>
              </div>
              <div>
                <dt class="text-xs text-slate-500">Milestones Achieved</dt>
                <dd class="text-xl font-bold text-slate-900 font-mono tabular-nums mt-1">
                  ${achievedMilestonesCount} / ${state.milestones.length}
                </dd>
                <dd class="text-xs text-slate-500 mt-0.5">Physical, cognitive, emotional</dd>
              </div>
            </dl>
          </div>

          <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div class="lg:col-span-7">
              ${
                state.loadingSubdata && state.growthRecords.length === 0
                  ? '<div class="h-72 bg-white border border-slate-200 rounded-xl animate-pulse"></div>'
                  : '<div data-overview-chart></div>'
              }
            </div>

            <div class="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-5">
              <div class="space-y-4">
                <h2 class="text-base font-semibold text-slate-900">Care Team &amp; Medical Details</h2>
                <dl class="space-y-2.5 text-sm">
                  <div>
                    <dt class="text-xs text-slate-500">Primary Pediatrician</dt>
                    <dd class="font-medium text-slate-900 mt-0.5">${escapeHtml(activeBaby.pediatricianName || 'Not assigned yet')}</dd>
                  </div>
                  <div>
                    <dt class="text-xs text-slate-500">Linked Parent Contact</dt>
                    <dd class="text-xs text-slate-800 mt-0.5 font-mono tabular-nums">
                      ${escapeHtml([activeBaby.parentEmail, activeBaby.parentPhone].filter(Boolean).join(' · ') || 'Not linked yet (Edit Card to link)')}
                    </dd>
                  </div>
                  <div>
                    <dt class="text-xs text-slate-500">Linked Doctor Contact</dt>
                    <dd class="text-xs text-slate-800 mt-0.5 font-mono tabular-nums">
                      ${escapeHtml([activeBaby.assignedDoctorEmail, activeBaby.assignedDoctorPhone].filter(Boolean).join(' · ') || 'No doctor linked yet')}
                    </dd>
                  </div>
                  <div>
                    <dt class="text-xs text-slate-500">Allergies</dt>
                    <dd class="font-medium text-slate-900 mt-0.5">${escapeHtml(activeBaby.allergies || 'None reported')}</dd>
                  </div>
                  <div>
                    <dt class="text-xs text-slate-500">Latest Wellness Log</dt>
                    <dd class="text-xs text-slate-700 mt-0.5">
                      ${
                        state.wellnessLogs[0]
                          ? escapeHtml(
                              `${formatDisplayDate(state.wellnessLogs[0].logDate)} · ${FEEDING_LABELS[state.wellnessLogs[0].feedingType]} · ${state.wellnessLogs[0].sunshineMinutes} min sun · ${state.wellnessLogs[0].sleepHours} hrs sleep`
                            )
                          : 'No daily wellness logs recorded yet.'
                      }
                    </dd>
                  </div>
                </dl>
              </div>

              <div class="grid grid-cols-2 gap-2.5 pt-4 border-t border-slate-100">
                <button type="button" data-go-tab="growth" class="px-3 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors">
                  + Log Measurement
                </button>
                <button type="button" data-go-tab="reminders" class="px-3 py-2 text-xs font-medium text-teal-800 border border-teal-200 bg-teal-50 rounded-lg hover:bg-teal-100 transition-colors">
                  Reminders (${unreadReminders.length})
                </button>
              </div>
            </div>
          </div>

          <section class="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div>
                <h2 class="text-base font-semibold text-slate-900">Vaccination Schedule: Due vs. Completed</h2>
                <p class="text-xs text-slate-500 mt-0.5">
                  Real-time immunization checklist for ${escapeHtml(activeBaby.name)} · ${completedVaccinesCount} completed, ${reminderVaccines.length} due or overdue
                </p>
              </div>
              <button type="button" data-go-tab="vaccinations" class="text-xs font-semibold text-teal-800 hover:underline self-start sm:self-auto">
                Open Full Schedule →
              </button>
            </div>

            <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div class="border border-amber-200 bg-amber-50/50 rounded-xl p-4 space-y-3">
                <div class="flex items-center justify-between">
                  <h3 class="text-xs font-semibold text-amber-900 flex items-center gap-1.5">
                    ${icon('alertCircle', 'w-4 h-4 text-amber-700')}
                    <span>Due &amp; Overdue Vaccines (${reminderVaccines.length})</span>
                  </h3>
                  <span class="text-xs font-mono tabular-nums text-amber-800">Action Needed</span>
                </div>
                ${
                  reminderVaccines.length === 0
                    ? '<p class="text-xs text-slate-600 py-3">All doses due up to today are complete.</p>'
                    : `<ul class="divide-y divide-amber-200/70">
                        ${reminderVaccines
                          .slice(0, 5)
                          .map(
                            (v) => `
                          <li class="py-2.5 flex items-center justify-between gap-3">
                            <div class="min-w-0">
                              <p class="text-xs font-semibold text-slate-900 truncate">${escapeHtml(v.vaccineName)} <span class="font-normal text-slate-500">(${escapeHtml(v.doseLabel)})</span></p>
                              <p class="text-[11px] font-mono tabular-nums mt-0.5 ${v.effectiveStatus === 'overdue' ? 'text-red-700 font-semibold' : 'text-amber-800'}">
                                ${v.effectiveStatus === 'overdue' ? 'Overdue' : 'Due Soon'} · Target ${escapeHtml(formatDisplayDate(v.dueDate))}
                              </p>
                            </div>
                            <button type="button" data-mark-vax="${escapeHtml(v.id)}" class="px-2.5 py-1 text-xs font-medium text-teal-800 bg-white border border-teal-200 rounded-md hover:bg-teal-50 whitespace-nowrap shrink-0">
                              Mark Given
                            </button>
                          </li>
                        `
                          )
                          .join('')}
                      </ul>`
                }
              </div>

              <div class="border border-slate-200 bg-slate-50/60 rounded-xl p-4 space-y-3">
                <div class="flex items-center justify-between">
                  <h3 class="text-xs font-semibold text-green-800 flex items-center gap-1.5">
                    ${icon('checkCircle2', 'w-4 h-4 text-green-700')}
                    <span>Completed Vaccines (${completedVaccinesCount})</span>
                  </h3>
                  <span class="text-xs font-mono tabular-nums text-slate-600">${upcomingVaccines.length} upcoming later</span>
                </div>
                ${
                  completedVaccines.length === 0
                    ? '<p class="text-xs text-slate-500 py-3">No vaccines recorded as completed yet. Click Mark Given once a dose is administered.</p>'
                    : `<ul class="divide-y divide-slate-200/70">
                        ${completedVaccines
                          .slice(-5)
                          .reverse()
                          .map(
                            (v) => `
                          <li class="py-2.5 flex items-center justify-between gap-3">
                            <div class="min-w-0">
                              <p class="text-xs font-medium text-slate-900 truncate">${escapeHtml(v.vaccineName)} <span class="font-normal text-slate-500">(${escapeHtml(v.doseLabel)})</span></p>
                              <p class="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                                Given ${escapeHtml(formatDisplayDate(v.administeredDate || v.dueDate))}${v.clinicName ? ` · ${escapeHtml(v.clinicName)}` : ''}
                              </p>
                            </div>
                            <span class="text-xs font-medium text-green-700 whitespace-nowrap shrink-0">Completed</span>
                          </li>
                        `
                          )
                          .join('')}
                      </ul>`
                }
              </div>
            </div>
          </section>
        </div>
      `;
    }

    if (state.activeTab === 'vaccinations' && activeBaby) {
      return `
        <div class="space-y-5">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 class="font-display text-2xl font-bold text-slate-900">Vaccination Schedule</h1>
              <p class="text-xs text-slate-500 mt-1">
                Automated reminders and real-time immunization history for ${escapeHtml(activeBaby.name)}
              </p>
            </div>
            <button type="button" data-toggle-add-vax class="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors self-start sm:self-auto">
              ${icon('plus', 'w-4 h-4')}
              <span>Add Custom Vaccine</span>
            </button>
          </div>

          <div class="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <button type="button" data-vax-filter="due" class="text-left p-4 rounded-xl border gw-card-lift ${
              state.vaxFilter === 'due' ? 'bg-amber-50 border-amber-400' : 'bg-white border-slate-200 hover:border-amber-300'
            }">
              <span class="text-xs font-medium text-amber-800 block">Due &amp; Overdue</span>
              <span class="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1 block">${reminderVaccines.length}</span>
              <span class="text-[11px] text-slate-500 mt-0.5 block">Requires scheduling</span>
            </button>
            <button type="button" data-vax-filter="completed" class="text-left p-4 rounded-xl border gw-card-lift ${
              state.vaxFilter === 'completed' ? 'bg-green-50 border-green-400' : 'bg-white border-slate-200 hover:border-green-300'
            }">
              <span class="text-xs font-medium text-green-800 block">Completed</span>
              <span class="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1 block">${completedVaccinesCount}</span>
              <span class="text-[11px] text-slate-500 mt-0.5 block">Administered doses</span>
            </button>
            <button type="button" data-vax-filter="upcoming" class="text-left p-4 rounded-xl border gw-card-lift ${
              state.vaxFilter === 'upcoming' ? 'bg-sky-50 border-sky-400' : 'bg-white border-slate-200 hover:border-sky-300'
            }">
              <span class="text-xs font-medium text-sky-800 block">Upcoming Later</span>
              <span class="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1 block">${upcomingVaccines.length}</span>
              <span class="text-[11px] text-slate-500 mt-0.5 block">Future milestones</span>
            </button>
            <button type="button" data-vax-filter="all" class="text-left p-4 rounded-xl border gw-card-lift ${
              state.vaxFilter === 'all' ? 'bg-teal-50 border-teal-400' : 'bg-white border-slate-200 hover:border-teal-300'
            }">
              <span class="text-xs font-medium text-teal-800 block">Total Progress</span>
              <span class="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1 block">${completedVaccinesCount} / ${enrichedVaccinations.length}</span>
              <span class="text-[11px] text-slate-500 mt-0.5 block">View all doses</span>
            </button>
          </div>

          ${
            state.showAddVax
              ? `<form data-add-vax-form class="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                  <h2 class="text-sm font-semibold text-slate-900">Add Immunization Entry</h2>
                  <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <input type="text" required maxlength="100" placeholder="Vaccine name (e.g., Influenza)" data-state-input="newVaxName" value="${escapeHtml(state.newVaxName)}" class="px-3 py-2 border border-slate-200 rounded-lg text-sm" />
                    <input type="text" required maxlength="60" placeholder="Dose label (e.g., 6 Months)" data-state-input="newVaxDose" value="${escapeHtml(state.newVaxDose)}" class="px-3 py-2 border border-slate-200 rounded-lg text-sm" />
                    <input type="number" min="0" max="60" step="0.5" placeholder="Age (months)" data-state-input="newVaxAgeMo" value="${escapeHtml(state.newVaxAgeMo)}" class="px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono tabular-nums" />
                    <input type="date" required data-state-input="newVaxDueDate" value="${escapeHtml(state.newVaxDueDate)}" class="px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono tabular-nums" />
                  </div>
                  <input type="text" maxlength="300" placeholder="Optional clinic or doctor notes" data-state-input="newVaxNotes" value="${escapeHtml(state.newVaxNotes)}" class="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm" />
                  <div class="flex justify-end gap-2">
                    <button type="button" data-toggle-add-vax class="px-3 py-1.5 text-xs font-medium text-slate-600 border border-slate-200 rounded-lg">Cancel</button>
                    <button type="submit" class="px-4 py-1.5 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800">Save Vaccine</button>
                  </div>
                </form>`
              : ''
          }

          <div class="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div class="relative flex-1 max-w-sm">
              <span class="text-slate-400 absolute left-3 top-1/2 -translate-y-1/2">${icon('search', 'w-4 h-4')}</span>
              <input type="search" data-vax-search value="${escapeHtml(state.vaxSearch)}" placeholder="Search vaccine or clinic..." class="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-lg text-sm" />
            </div>
            <div class="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
              ${[
                { id: 'all', label: 'All' },
                { id: 'due', label: 'Due & Overdue' },
                { id: 'upcoming', label: 'Upcoming' },
                { id: 'completed', label: 'Completed' },
              ]
                .map(
                  (t) => `
                <button type="button" data-vax-filter="${t.id}" class="px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  state.vaxFilter === t.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }">${t.label}</button>
              `
                )
                .join('')}
            </div>
          </div>

          ${
            completingVax
              ? `<form data-complete-vax-form class="bg-teal-50 border border-teal-200 rounded-xl p-5 space-y-3">
                  <div class="flex items-center justify-between">
                    <h3 class="text-sm font-semibold text-teal-950">
                      Record Administration: ${escapeHtml(completingVax.vaccineName)} (${escapeHtml(completingVax.doseLabel)})
                    </h3>
                    <button type="button" data-cancel-complete-vax class="text-xs text-teal-800 hover:underline">Cancel</button>
                  </div>
                  <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label class="block text-xs text-teal-900 mb-1">Administered Date</label>
                      <input type="date" required max="${getTodayIso()}" data-state-input="completeDate" value="${escapeHtml(state.completeDate)}" class="w-full px-3 py-2 bg-white border border-teal-200 rounded-lg text-sm font-mono tabular-nums" />
                    </div>
                    <div>
                      <label class="block text-xs text-teal-900 mb-1">Clinic / Hospital</label>
                      <input type="text" maxlength="120" placeholder="e.g., Elgin Hospital" data-state-input="completeClinic" value="${escapeHtml(state.completeClinic)}" class="w-full px-3 py-2 bg-white border border-teal-200 rounded-lg text-sm" />
                    </div>
                    <div>
                      <label class="block text-xs text-teal-900 mb-1">Batch / Reaction Notes</label>
                      <input type="text" maxlength="300" placeholder="Optional notes" data-state-input="completeNotes" value="${escapeHtml(state.completeNotes)}" class="w-full px-3 py-2 bg-white border border-teal-200 rounded-lg text-sm" />
                    </div>
                  </div>
                  <div class="flex justify-end">
                    <button type="submit" class="px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800">Confirm Completed</button>
                  </div>
                </form>`
              : ''
          }

          ${
            editingVax
              ? `<form data-edit-vax-form class="bg-slate-100 border border-slate-300 rounded-xl p-5 space-y-3">
                  <div class="flex items-center justify-between">
                    <h3 class="text-sm font-semibold text-slate-900">
                      Edit Schedule: ${escapeHtml(editingVax.vaccineName)} (${escapeHtml(editingVax.doseLabel)})
                    </h3>
                    <button type="button" data-cancel-edit-vax class="text-xs text-slate-600 hover:underline">Cancel</button>
                  </div>
                  <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label class="block text-xs text-slate-700 mb-1">Due Date</label>
                      <input type="date" required data-state-input="editVaxDueDate" value="${escapeHtml(state.editVaxDueDate)}" class="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm font-mono tabular-nums" />
                    </div>
                    <div>
                      <label class="block text-xs text-slate-700 mb-1">Clinic</label>
                      <input type="text" maxlength="120" data-state-input="editVaxClinic" value="${escapeHtml(state.editVaxClinic)}" class="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm" />
                    </div>
                    <div>
                      <label class="block text-xs text-slate-700 mb-1">Notes</label>
                      <input type="text" maxlength="300" data-state-input="editVaxNotes" value="${escapeHtml(state.editVaxNotes)}" class="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm" />
                    </div>
                  </div>
                  <div class="flex justify-end">
                    <button type="submit" class="px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800">Save Changes</button>
                  </div>
                </form>`
              : ''
          }

          <div class="bg-white border border-slate-200 rounded-xl overflow-hidden">
            ${
              filteredVaccinations.length === 0
                ? '<div class="p-8 text-center text-sm text-slate-500">No vaccinations match this filter.</div>'
                : `<div class="overflow-x-auto">
                    <table class="w-full text-left border-collapse">
                      <thead>
                        <tr class="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                          <th class="py-3 px-4">Vaccine &amp; Dose</th>
                          <th class="py-3 px-4">Target Date</th>
                          <th class="py-3 px-4">Status</th>
                          <th class="py-3 px-4">Clinic / Notes</th>
                          <th class="py-3 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody class="divide-y divide-slate-100 text-sm">
                        ${filteredVaccinations
                          .map((v) => {
                            let statusHtml = '<span class="text-slate-600">Upcoming</span>';
                            if (v.effectiveStatus === 'completed') {
                              statusHtml = `<span class="inline-flex items-center gap-1.5 text-green-700">${icon('checkCircle2', 'w-3.5 h-3.5')}<span>Completed</span></span>`;
                            } else if (v.effectiveStatus === 'due') {
                              statusHtml = '<span class="text-amber-700 font-semibold">Due Soon</span>';
                            } else if (v.effectiveStatus === 'overdue') {
                              statusHtml = '<span class="text-red-700 font-semibold">Overdue</span>';
                            }

                            return `
                              <tr class="hover:bg-slate-50/70">
                                <td class="py-3.5 px-4">
                                  <p class="font-medium text-slate-900">${escapeHtml(v.vaccineName)}</p>
                                  <p class="text-xs text-slate-500">${escapeHtml(v.doseLabel)}</p>
                                </td>
                                <td class="py-3.5 px-4 font-mono tabular-nums text-xs text-slate-700">
                                  ${
                                    v.effectiveStatus === 'completed'
                                      ? `Given ${escapeHtml(formatDisplayDate(v.administeredDate || v.dueDate))}`
                                      : escapeHtml(formatDisplayDate(v.dueDate))
                                  }
                                </td>
                                <td class="py-3.5 px-4 text-xs font-medium">${statusHtml}</td>
                                <td class="py-3.5 px-4 text-xs text-slate-600 max-w-xs">
                                  <p class="truncate">${escapeHtml(v.clinicName || v.notes || '—')}</p>
                                </td>
                                <td class="py-3.5 px-4 text-right whitespace-nowrap space-x-1.5">
                                  ${
                                    v.effectiveStatus !== 'completed'
                                      ? `<button type="button" data-remind-vax="${escapeHtml(v.id)}" title="Send reminder to parent" class="px-2.5 py-1 text-xs font-medium text-amber-800 border border-amber-200 rounded-md hover:bg-amber-50 transition-colors">Remind</button>
                                         <button type="button" data-edit-vax="${escapeHtml(v.id)}" aria-label="Edit ${escapeHtml(v.vaccineName)}" class="p-1.5 text-slate-500 hover:text-slate-900 rounded-md align-middle">${icon('edit3', 'w-3.5 h-3.5')}</button>
                                         <button type="button" data-mark-vax="${escapeHtml(v.id)}" class="px-2.5 py-1 text-xs font-medium text-teal-800 border border-teal-200 rounded-md hover:bg-teal-50 transition-colors">Mark Given</button>`
                                      : ''
                                  }
                                  <button type="button" data-delete-vax="${escapeHtml(v.id)}" aria-label="Delete ${escapeHtml(v.vaccineName)}" class="p-1.5 text-slate-400 hover:text-red-700 rounded-md transition-colors align-middle">${icon('trash2', 'w-3.5 h-3.5')}</button>
                                </td>
                              </tr>
                            `;
                          })
                          .join('')}
                      </tbody>
                    </table>
                  </div>`
            }
          </div>
        </div>
      `;
    }

    if (state.activeTab === 'growth' && activeBaby) {
      return `
        <div class="space-y-6">
          <div>
            <h1 class="font-display text-2xl font-bold text-slate-900">Growth Tracker</h1>
            <p class="text-xs text-slate-500 mt-1">Visualize baby weight and height progress over time using Firebase Firestore</p>
          </div>

          <div data-full-chart></div>

          <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form data-growth-form class="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4 self-start">
              <div class="flex items-center justify-between">
                <h2 class="text-sm font-semibold text-slate-900">
                  ${state.editingGrowthId ? 'Edit Measurement' : 'Log New Measurement'}
                </h2>
                ${
                  state.editingGrowthId
                    ? '<button type="button" data-cancel-growth-edit class="text-xs text-slate-500 hover:underline">Cancel</button>'
                    : ''
                }
              </div>
              <div>
                <label class="block text-xs text-slate-600 mb-1">Measurement Date</label>
                <input type="date" required max="${getTodayIso()}" data-state-input="growthDate" value="${escapeHtml(state.growthDate)}" class="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono tabular-nums" />
              </div>
              <div class="grid grid-cols-3 gap-2.5">
                <div>
                  <label class="block text-xs text-slate-600 mb-1">Weight (kg)</label>
                  <input type="number" step="0.05" min="0.4" max="40" required placeholder="6.5" data-state-input="growthWeight" value="${escapeHtml(state.growthWeight)}" class="w-full px-2.5 py-2 border border-slate-200 rounded-lg text-sm font-mono tabular-nums" />
                </div>
                <div>
                  <label class="block text-xs text-slate-600 mb-1">Height (cm)</label>
                  <input type="number" step="0.5" min="25" max="150" required placeholder="62" data-state-input="growthHeight" value="${escapeHtml(state.growthHeight)}" class="w-full px-2.5 py-2 border border-slate-200 rounded-lg text-sm font-mono tabular-nums" />
                </div>
                <div>
                  <label class="block text-xs text-slate-600 mb-1">Head (cm)</label>
                  <input type="number" step="0.1" min="20" max="70" required placeholder="41" data-state-input="growthHead" value="${escapeHtml(state.growthHead)}" class="w-full px-2.5 py-2 border border-slate-200 rounded-lg text-sm font-mono tabular-nums" />
                </div>
              </div>
              <div>
                <label class="block text-xs text-slate-600 mb-1">Notes</label>
                <input type="text" maxlength="300" placeholder="Checkup notes" data-state-input="growthNotes" value="${escapeHtml(state.growthNotes)}" class="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm" />
              </div>
              <button type="submit" ${state.savingGrowth ? 'disabled' : ''} class="w-full py-2.5 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors">
                ${state.savingGrowth ? 'Saving...' : state.editingGrowthId ? 'Update Measurement' : 'Save Measurement'}
              </button>
            </form>

            <div class="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div class="px-5 py-4 border-b border-slate-200">
                <h2 class="text-sm font-semibold text-slate-900">Measurement History (${state.growthRecords.length})</h2>
              </div>
              ${
                state.growthRecords.length === 0
                  ? '<div class="p-8 text-center text-sm text-slate-500">Log your baby\'s first measurement on the left to build their growth curve.</div>'
                  : `<div class="overflow-x-auto">
                      <table class="w-full text-left border-collapse">
                        <thead>
                          <tr class="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                            <th class="py-3 px-4">Date</th>
                            <th class="py-3 px-4 text-right">Age</th>
                            <th class="py-3 px-4 text-right">Weight</th>
                            <th class="py-3 px-4 text-right">Height</th>
                            <th class="py-3 px-4 text-right">Head Circ.</th>
                            <th class="py-3 px-4">Notes</th>
                            <th class="py-3 px-4 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody class="divide-y divide-slate-100 text-sm">
                          ${[...state.growthRecords]
                            .reverse()
                            .map(
                              (rec) => `
                            <tr class="hover:bg-slate-50/70">
                              <td class="py-3 px-4 font-mono tabular-nums text-xs text-slate-800">${escapeHtml(formatDisplayDate(rec.recordedDate))}</td>
                              <td class="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-600">${escapeHtml(rec.ageMonths)} mo</td>
                              <td class="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900">${escapeHtml(rec.weightKg)} kg</td>
                              <td class="py-3 px-4 text-right font-mono tabular-nums text-slate-700">${escapeHtml(rec.heightCm)} cm</td>
                              <td class="py-3 px-4 text-right font-mono tabular-nums text-slate-700">${escapeHtml(rec.headCircumferenceCm)} cm</td>
                              <td class="py-3 px-4 text-xs text-slate-500 max-w-[160px] truncate">${escapeHtml(rec.notes || '—')}</td>
                              <td class="py-3 px-4 text-right whitespace-nowrap">
                                <button type="button" data-edit-growth="${escapeHtml(rec.id)}" aria-label="Edit measurement" class="p-1.5 text-slate-400 hover:text-slate-900 rounded-md">${icon('edit3', 'w-3.5 h-3.5')}</button>
                                <button type="button" data-delete-growth="${escapeHtml(rec.id)}" aria-label="Delete measurement" class="p-1.5 text-slate-400 hover:text-red-700 rounded-md">${icon('trash2', 'w-3.5 h-3.5')}</button>
                              </td>
                            </tr>
                          `
                            )
                            .join('')}
                        </tbody>
                      </table>
                    </div>`
              }
            </div>
          </div>
        </div>
      `;
    }

    if (state.activeTab === 'wellness' && activeBaby) {
      return `
        <div class="space-y-6">
          <div>
            <h1 class="font-display text-2xl font-bold text-slate-900">Fun &amp; Fitness Health Tracker</h1>
            <p class="text-xs text-slate-500 mt-1">Diet Check, Sunshine Day Planner, Gut Health, Sleep, and Parental Support logs</p>
          </div>

          <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form data-wellness-form class="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4 self-start">
              <h2 class="text-sm font-semibold text-slate-900">Log Daily Wellness &amp; Sunshine Window</h2>
              <div class="grid grid-cols-2 gap-3">
                <div>
                  <label class="block text-xs text-slate-600 mb-1">Log Date</label>
                  <input type="date" required max="${getTodayIso()}" data-state-input="wellDate" value="${escapeHtml(state.wellDate)}" class="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono tabular-nums" />
                </div>
                <div>
                  <label class="block text-xs text-slate-600 mb-1">Diet Check</label>
                  <select data-state-input="wellFeeding" class="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white">
                    <option value="breast_milk" ${state.wellFeeding === 'breast_milk' ? 'selected' : ''}>Breast Milk</option>
                    <option value="formula" ${state.wellFeeding === 'formula' ? 'selected' : ''}>Formula Feed</option>
                    <option value="solid_food" ${state.wellFeeding === 'solid_food' ? 'selected' : ''}>Solid Food</option>
                    <option value="mixed" ${state.wellFeeding === 'mixed' ? 'selected' : ''}>Mixed Diet</option>
                  </select>
                </div>
              </div>
              <div class="grid grid-cols-2 gap-3">
                <div>
                  <label class="block text-xs text-slate-600 mb-1">Sleep (hours/day)</label>
                  <input type="number" step="0.5" min="0" max="24" required data-state-input="wellSleep" value="${escapeHtml(state.wellSleep)}" class="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono tabular-nums" />
                </div>
                <div>
                  <label class="block text-xs text-slate-600 mb-1">Sunshine Planner (min)</label>
                  <input type="number" step="5" min="0" max="300" required data-state-input="wellSunshine" value="${escapeHtml(state.wellSunshine)}" class="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono tabular-nums" />
                </div>
              </div>
              <div>
                <label class="block text-xs text-slate-600 mb-1">Gut Health &amp; Digestion</label>
                <select data-state-input="wellGut" class="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white">
                  <option value="comfortable" ${state.wellGut === 'comfortable' ? 'selected' : ''}>Comfortable Digestion</option>
                  <option value="mild_gas" ${state.wellGut === 'mild_gas' ? 'selected' : ''}>Mild Gas</option>
                  <option value="constipation" ${state.wellGut === 'constipation' ? 'selected' : ''}>Constipation Noted</option>
                  <option value="attention" ${state.wellGut === 'attention' ? 'selected' : ''}>Needs Pediatric Review</option>
                </select>
              </div>
              <div>
                <label class="block text-xs text-slate-600 mb-1">Nutrition &amp; Feeding Notes</label>
                <input type="text" maxlength="250" placeholder="e.g., 6 feeds + mashed banana &amp; dal water" data-state-input="wellDietNotes" value="${escapeHtml(state.wellDietNotes)}" class="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm" />
              </div>
              <div>
                <label class="block text-xs text-slate-600 mb-1">Play &amp; Fitness Activity</label>
                <input type="text" maxlength="150" placeholder="e.g., 20 min tummy time &amp; morning garden walk" data-state-input="wellPlay" value="${escapeHtml(state.wellPlay)}" class="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm" />
              </div>
              <div>
                <label class="block text-xs text-slate-600 mb-1">Parental Support (Reading, Cuddling, Bonding)</label>
                <input type="text" maxlength="250" placeholder="e.g., Picture book story before bedtime" data-state-input="wellSupport" value="${escapeHtml(state.wellSupport)}" class="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm" />
              </div>
              <button type="submit" ${state.savingWell ? 'disabled' : ''} class="w-full py-2.5 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors">
                ${state.savingWell ? 'Saving...' : 'Save Wellness Entry'}
              </button>
            </form>

            <div class="lg:col-span-7 space-y-4">
              <div class="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col sm:flex-row">
                ${renderResilientImage({
                  src: '/src/assets/images/card_baby_sunshine_1796122872371.jpg',
                  alt: 'Parent holding toddler in morning sunlight',
                  className: 'w-full sm:w-44 h-36 sm:h-auto shrink-0',
                })}
                <div class="p-5 flex items-start gap-3">
                  ${icon('sun', 'w-5 h-5 text-amber-600 shrink-0 mt-0.5')}
                  <div>
                    <h2 class="text-sm font-semibold text-slate-900">Sunshine Day Planner Guidance</h2>
                    <p class="text-xs text-slate-600 mt-1 leading-relaxed">
                      Aim for 15–25 minutes of gentle morning sunlight (7:30 AM – 9:30 AM) for Vitamin D synthesis and healthy bone growth.
                    </p>
                  </div>
                </div>
              </div>

              ${
                state.wellnessLogs.length === 0
                  ? '<div class="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">No daily wellness logs yet. Record today\'s feeding, sleep, and sunshine window on the left.</div>'
                  : `<div class="space-y-3">
                      ${state.wellnessLogs
                        .map(
                          (log) => `
                        <article class="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                          <div class="flex items-start justify-between gap-3">
                            <div>
                              <p class="text-xs font-mono tabular-nums text-slate-500">${escapeHtml(formatDisplayDate(log.logDate))}</p>
                              <h3 class="text-sm font-semibold text-slate-900 mt-0.5">
                                ${escapeHtml(FEEDING_LABELS[log.feedingType] || log.feedingType)} ·
                                <span class="${GUT_LABELS[log.gutHealthStatus]?.tone || ''}">${escapeHtml(GUT_LABELS[log.gutHealthStatus]?.label || log.gutHealthStatus)}</span>
                              </h3>
                            </div>
                            <button type="button" data-delete-well="${escapeHtml(log.id)}" aria-label="Delete wellness log" class="p-1.5 text-slate-400 hover:text-red-700 rounded-md">${icon('trash2', 'w-3.5 h-3.5')}</button>
                          </div>
                          <dl class="grid grid-cols-2 gap-3 text-xs bg-slate-50 border border-slate-200 rounded-lg p-3">
                            <div>
                              <dt class="text-slate-500">Sleep</dt>
                              <dd class="font-mono tabular-nums font-semibold text-slate-900 mt-0.5">${escapeHtml(log.sleepHours)} hrs</dd>
                            </div>
                            <div>
                              <dt class="text-slate-500">Sunshine Time</dt>
                              <dd class="font-mono tabular-nums font-semibold text-slate-900 mt-0.5">${escapeHtml(log.sunshineMinutes)} min</dd>
                            </div>
                          </dl>
                          ${
                            log.dietNotes || log.playActivity || log.parentalSupportNote
                              ? `<div class="text-xs text-slate-600 space-y-1">
                                  ${log.dietNotes ? `<p><span class="font-medium text-slate-800">Diet: </span>${escapeHtml(log.dietNotes)}</p>` : ''}
                                  ${log.playActivity ? `<p><span class="font-medium text-slate-800">Activity: </span>${escapeHtml(log.playActivity)}</p>` : ''}
                                  ${log.parentalSupportNote ? `<p><span class="font-medium text-slate-800">Parental Support: </span>${escapeHtml(log.parentalSupportNote)}</p>` : ''}
                                </div>`
                              : ''
                          }
                        </article>
                      `
                        )
                        .join('')}
                    </div>`
              }
            </div>
          </div>
        </div>
      `;
    }

    if (state.activeTab === 'milestones' && activeBaby) {
      return `
        <div class="space-y-6">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 class="font-display text-2xl font-bold text-slate-900">Core Growth Milestones</h1>
              <p class="text-xs text-slate-500 mt-1">
                Physical, cognitive, and emotional development checklist (${achievedMilestonesCount} of ${state.milestones.length} achieved)
              </p>
            </div>
            <div class="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
              ${[
                { id: 'all', label: 'All Areas' },
                { id: 'physical', label: 'Physical' },
                { id: 'cognitive', label: 'Cognitive' },
                { id: 'emotional', label: 'Emotional' },
              ]
                .map(
                  (c) => `
                <button type="button" data-ms-filter="${c.id}" class="px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  state.msCategoryFilter === c.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }">${c.label}</button>
              `
                )
                .join('')}
            </div>
          </div>

          <form data-milestone-form class="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div class="sm:col-span-5">
              <label class="block text-xs text-slate-600 mb-1">Custom Milestone Title</label>
              <input type="text" required maxlength="120" placeholder="e.g., Waves bye-bye when leaving" data-state-input="newMsTitle" value="${escapeHtml(state.newMsTitle)}" class="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm" />
            </div>
            <div class="sm:col-span-2">
              <label class="block text-xs text-slate-600 mb-1">Domain</label>
              <select data-state-input="newMsCategory" class="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white">
                <option value="physical" ${state.newMsCategory === 'physical' ? 'selected' : ''}>Physical</option>
                <option value="cognitive" ${state.newMsCategory === 'cognitive' ? 'selected' : ''}>Cognitive</option>
                <option value="emotional" ${state.newMsCategory === 'emotional' ? 'selected' : ''}>Emotional</option>
              </select>
            </div>
            <div class="sm:col-span-2">
              <label class="block text-xs text-slate-600 mb-1">Target (mo)</label>
              <input type="number" min="0" max="48" data-state-input="newMsAge" value="${escapeHtml(state.newMsAge)}" class="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono tabular-nums" />
            </div>
            <div class="sm:col-span-3">
              <button type="submit" ${state.savingMs ? 'disabled' : ''} class="w-full py-2 px-4 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors">
                ${state.savingMs ? 'Adding...' : '+ Add Milestone'}
              </button>
            </div>
          </form>

          <div class="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            ${
              filteredMilestones.length === 0
                ? '<div class="p-8 text-center text-sm text-slate-500">No milestones in this category yet.</div>'
                : filteredMilestones
                    .map(
                      (ms) => `
                  <div class="p-4 sm:px-5 flex items-start justify-between gap-4 hover:bg-slate-50/70">
                    <div class="flex items-start gap-3.5 min-w-0">
                      <button
                        type="button"
                        data-toggle-ms="${escapeHtml(ms.id)}"
                        aria-label="Mark ${escapeHtml(ms.title)} as ${ms.achieved ? 'incomplete' : 'achieved'}"
                        class="mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                          ms.achieved ? 'bg-teal-700 border-teal-700 text-white' : 'bg-white border-slate-300 hover:border-teal-700'
                        }"
                      >
                        ${ms.achieved ? icon('check', 'w-3.5 h-3.5') : ''}
                      </button>
                      <div class="min-w-0">
                        <p class="text-sm font-medium ${ms.achieved ? 'text-slate-500 line-through' : 'text-slate-900'}">${escapeHtml(ms.title)}</p>
                        <p class="text-xs text-slate-500 mt-0.5">
                          <span class="capitalize font-medium text-teal-800">${escapeHtml(ms.category)}</span>
                          <span aria-hidden="true"> · </span>
                          <span class="font-mono tabular-nums">Target ${escapeHtml(ms.targetAgeMonths)} mo</span>
                          ${
                            ms.achieved && ms.achievedDate
                              ? `<span aria-hidden="true"> · </span><span class="text-green-700 font-mono tabular-nums">Achieved ${escapeHtml(formatDisplayDate(ms.achievedDate))}</span>`
                              : ''
                          }
                        </p>
                        ${ms.notes ? `<p class="text-xs text-slate-600 mt-1">${escapeHtml(ms.notes)}</p>` : ''}
                      </div>
                    </div>
                    <button type="button" data-delete-ms="${escapeHtml(ms.id)}" aria-label="Delete milestone ${escapeHtml(ms.title)}" class="p-1.5 text-slate-400 hover:text-red-700 rounded-md shrink-0">
                      ${icon('trash2', 'w-3.5 h-3.5')}
                    </button>
                  </div>
                `
                    )
                    .join('')
            }
          </div>
        </div>
      `;
    }

    if (state.activeTab === 'reminders' && activeBaby) {
      return `
        <div class="space-y-6">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 class="font-display text-2xl font-bold text-slate-900">Care Reminders &amp; Parent Alerts</h1>
              <p class="text-xs text-slate-500 mt-1">
                Send immunization or checkup reminders for ${escapeHtml(activeBaby.name)} and review upcoming alerts
              </p>
            </div>
            ${
              state.notifPermission !== 'granted'
                ? `<button type="button" data-enable-notif class="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 self-start sm:self-auto">
                    ${icon('bell', 'w-3.5 h-3.5')}
                    <span>Enable Browser Alerts</span>
                  </button>`
                : ''
            }
          </div>

          <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form data-reminder-form class="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4 self-start">
              <div>
                <h2 class="text-sm font-semibold text-slate-900">
                  ${portalMode === 'doctor' ? 'Send Reminder to Parent' : 'Create Care Reminder'}
                </h2>
                <p class="text-xs text-slate-500 mt-0.5">
                  Delivered immediately to the parent's GrowWell inbox in real time.
                </p>
              </div>
              <div>
                <label class="block text-xs text-slate-600 mb-1">Reminder Title *</label>
                <input type="text" required maxlength="120" data-state-input="remTitle" value="${escapeHtml(state.remTitle)}" placeholder="e.g., Pentavalent-2 Dose Due Next Week" class="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm" />
              </div>
              <div class="grid grid-cols-2 gap-3">
                <div>
                  <label class="block text-xs text-slate-600 mb-1">Category</label>
                  <select data-state-input="remType" class="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white">
                    <option value="vaccination" ${state.remType === 'vaccination' ? 'selected' : ''}>Vaccination</option>
                    <option value="checkup" ${state.remType === 'checkup' ? 'selected' : ''}>Clinic Checkup</option>
                    <option value="nutrition" ${state.remType === 'nutrition' ? 'selected' : ''}>Diet &amp; Nutrition</option>
                    <option value="general" ${state.remType === 'general' ? 'selected' : ''}>General Care</option>
                  </select>
                </div>
                <div>
                  <label class="block text-xs text-slate-600 mb-1">Due Date *</label>
                  <input type="date" required data-state-input="remDueDate" value="${escapeHtml(state.remDueDate)}" class="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono tabular-nums" />
                </div>
              </div>
              <div>
                <label class="block text-xs text-slate-600 mb-1">Instructions / Message *</label>
                <textarea rows="3" required maxlength="500" data-state-input="remMessage" placeholder="Please bring the baby between 9:30 AM and 12:30 PM for immunization and weight check." class="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm">${escapeHtml(state.remMessage)}</textarea>
              </div>
              <button type="submit" ${state.savingRem ? 'disabled' : ''} class="w-full inline-flex items-center justify-center gap-2 py-2.5 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors">
                ${icon('send', 'w-3.5 h-3.5')}
                <span>${state.savingRem ? 'Sending...' : 'Send In-App Reminder'}</span>
              </button>

              ${
                activeBaby.parentEmail || activeBaby.parentPhone
                  ? `<div class="pt-3 border-t border-slate-100 space-y-2">
                      <p class="text-xs font-medium text-slate-600">Also notify parent directly:</p>
                      <div class="flex flex-wrap gap-2">
                        ${
                          activeBaby.parentEmail
                            ? `<a href="mailto:${encodeURIComponent(activeBaby.parentEmail)}?subject=${encodeURIComponent(
                                state.remTitle || `GrowWell Reminder for ${activeBaby.name}`
                              )}&body=${encodeURIComponent(
                                state.remMessage || `Reminder due ${state.remDueDate} for ${activeBaby.name}.`
                              )}" class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50">${icon('mail', 'w-3.5 h-3.5')}<span>Email Parent</span></a>`
                            : ''
                        }
                        ${
                          activeBaby.parentPhone
                            ? `<a href="sms:${escapeHtml(activeBaby.parentPhone)}?body=${encodeURIComponent(
                                `GrowWell Reminder (${activeBaby.name}): ${state.remTitle || 'Upcoming visit'} on ${state.remDueDate}. ${state.remMessage}`
                              )}" class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50">${icon('messageSquare', 'w-3.5 h-3.5')}<span>SMS Parent</span></a>`
                            : ''
                        }
                      </div>
                    </div>`
                  : ''
              }
            </form>

            <div class="lg:col-span-7 space-y-3">
              ${
                state.reminders.length === 0
                  ? `<div class="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
                      No custom reminders yet. Doctor reminders and care notes sent for ${escapeHtml(activeBaby.name)} will appear here immediately.
                    </div>`
                  : state.reminders
                      .map(
                        (rem) => `
                    <article class="border rounded-xl p-5 space-y-3 ${rem.status === 'unread' ? 'bg-amber-50/70 border-amber-200' : 'bg-white border-slate-200'}">
                      <div class="flex items-start justify-between gap-3">
                        <div>
                          <div class="text-xs text-slate-500 flex flex-wrap items-center gap-1.5">
                            <span class="font-semibold text-teal-800">${escapeHtml(REMINDER_TYPE_LABELS[rem.reminderType] || rem.reminderType)}</span>
                            <span aria-hidden="true">·</span>
                            <span class="font-mono tabular-nums">Due ${escapeHtml(formatDisplayDate(rem.dueDate))}</span>
                            <span aria-hidden="true">·</span>
                            <span class="${rem.status === 'unread' ? 'font-semibold text-amber-800' : 'text-green-700'}">
                              ${rem.status === 'unread' ? 'Unread' : 'Acknowledged'}
                            </span>
                          </div>
                          <h3 class="text-sm font-semibold text-slate-900 mt-1">${escapeHtml(rem.title)}</h3>
                        </div>
                        <button type="button" data-delete-rem="${escapeHtml(rem.id)}" aria-label="Delete reminder" class="p-1.5 text-slate-400 hover:text-red-700 rounded-md">${icon('trash2', 'w-3.5 h-3.5')}</button>
                      </div>
                      <p class="text-xs text-slate-700 leading-relaxed">${escapeHtml(rem.message)}</p>
                      <div class="pt-2 border-t border-slate-200/70 flex items-center justify-between gap-3">
                        <span class="text-xs text-slate-500">From ${escapeHtml(rem.senderName)} (${escapeHtml(rem.senderRole)})</span>
                        ${
                          rem.status === 'unread'
                            ? `<button type="button" data-ack-rem="${escapeHtml(rem.id)}" class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-teal-800 bg-white border border-teal-200 rounded-lg hover:bg-teal-50 transition-colors">
                                ${icon('check', 'w-3.5 h-3.5')}
                                <span>Mark Acknowledged</span>
                              </button>`
                            : ''
                        }
                      </div>
                    </article>
                  `
                      )
                      .join('')
              }
            </div>
          </div>
        </div>
      `;
    }

    if (state.activeTab === 'directory') {
      return `
        <div class="space-y-6">
          <div>
            <h1 class="font-display text-2xl font-bold text-slate-900">Healthcare Provider &amp; Immunization Directory</h1>
            <p class="text-xs text-slate-500 mt-1">Locate nearby pediatric hospitals, immunization centers, and rural primary health units</p>
          </div>
          <div data-workspace-directory></div>
        </div>
      `;
    }

    return '';
  };

  const bindEvents = ({ activeBaby, enrichedVaccinations, latestGrowth }) => {
    root.querySelector('[data-open-sidebar]')?.addEventListener('click', () => {
      state.sidebarOpen = true;
      render();
    });
    root.querySelectorAll('[data-close-sidebar]').forEach((el) => {
      el.addEventListener('click', () => {
        state.sidebarOpen = false;
        render();
      });
    });

    root.querySelectorAll('[data-switch-mode]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const nextMode = btn.getAttribute('data-switch-mode');
        try {
          await updateUserPortalPreferences(user.uid, { portalMode: nextMode });
          showNotice(
            'success',
            nextMode === 'doctor'
              ? 'Switched to Doctor / Clinic Management mode.'
              : 'Switched to Parent / Caregiver mode.'
          );
        } catch (err) {
          showNotice('error', err instanceof Error ? err.message : 'Unable to switch mode.');
        }
      });
    });

    root.querySelector('[data-baby-select]')?.addEventListener('change', (e) => {
      state.selectedBabyId = e.target.value;
      syncSubListeners();
      render();
    });

    root.querySelectorAll('[data-add-baby]').forEach((btn) => {
      btn.addEventListener('click', () => openBabyModal('create'));
    });
    root.querySelector('[data-edit-baby]')?.addEventListener('click', () => openBabyModal('edit'));
    root.querySelector('[data-delete-baby]')?.addEventListener('click', async () => {
      if (!activeBaby) return;
      await deleteBabyProfile(activeBaby.id);
      showNotice('success', `Removed ${activeBaby.name}'s profile.`);
    });

    root.querySelectorAll('[data-tab-btn]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activeTab = btn.getAttribute('data-tab-btn');
        state.sidebarOpen = false;
        render();
      });
    });

    root.querySelectorAll('[data-go-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activeTab = btn.getAttribute('data-go-tab');
        render();
      });
    });

    root.querySelector('[data-signout]')?.addEventListener('click', onSignOut);
    root.querySelector('[data-dismiss-banner]')?.addEventListener('click', () => {
      state.actionBanner = null;
      render();
    });

    root.querySelector('[data-open-emergency]')?.addEventListener('click', () => {
      if (!activeBaby) return;
      openEmergencyCardModal({
        baby: activeBaby,
        vaccinations: enrichedVaccinations,
        latestGrowth,
      });
    });

    root.querySelector('[data-send-verify-email]')?.addEventListener('click', async () => {
      try {
        await sendEmailVerification(user);
        showNotice('success', `Verification email sent to ${user.email}. Refresh after confirming.`);
      } catch (err) {
        showNotice('error', err instanceof Error ? err.message : 'Unable to send verification email.');
      }
    });

    root.querySelectorAll('[data-enable-notif]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (typeof window === 'undefined' || !('Notification' in window)) {
          showNotice('error', 'Browser notifications are not supported in this browser.');
          return;
        }
        const perm = await Notification.requestPermission();
        state.notifPermission = perm;
        if (perm === 'granted') {
          showNotice('success', 'Browser reminders enabled for upcoming vaccines and doctor notes.');
        } else {
          render();
        }
      });
    });

    root.querySelectorAll('[data-state-input]').forEach((el) => {
      el.addEventListener('input', (e) => {
        const key = el.getAttribute('data-state-input');
        state[key] = e.target.value;
      });
    });

    // Charts & directory mount
    if (state.activeTab === 'overview' && activeBaby) {
      const overviewChart = root.querySelector('[data-overview-chart]');
      if (overviewChart) {
        renderGrowthTracker(overviewChart, state.growthRecords, {
          compact: true,
          title: 'Growth Tracker',
          subtitle: 'Weight & height progress over time (Firebase Firestore)',
        });
      }
    }
    if (state.activeTab === 'growth' && activeBaby) {
      const fullChart = root.querySelector('[data-full-chart]');
      if (fullChart) {
        renderGrowthTracker(fullChart, state.growthRecords, {
          title: 'Growth Tracker',
          subtitle: 'Weight, height & head circumference synced via Firebase Firestore',
        });
      }
    }
    if (state.activeTab === 'directory') {
      const dirHost = root.querySelector('[data-workspace-directory]');
      if (dirHost) renderHealthcareDirectory(dirHost);
    }

    // Vaccinations events
    root.querySelector('[data-toggle-add-vax]')?.addEventListener('click', () => {
      state.showAddVax = !state.showAddVax;
      render();
    });
    root.querySelectorAll('[data-toggle-add-vax]')[1]?.addEventListener('click', () => {
      state.showAddVax = false;
      render();
    });
    root.querySelector('[data-vax-search]')?.addEventListener('input', (e) => {
      state.vaxSearch = e.target.value;
      render();
      const input = root.querySelector('[data-vax-search]');
      if (input) {
        input.focus();
        input.setSelectionRange(input.value.length, input.value.length);
      }
    });
    root.querySelectorAll('[data-vax-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.vaxFilter = btn.getAttribute('data-vax-filter');
        render();
      });
    });
    root.querySelector('[data-add-vax-form]')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!activeBaby) return;
      try {
        await addVaccinationRecord(activeBaby, user.uid, {
          vaccineName: state.newVaxName,
          doseLabel: state.newVaxDose,
          recommendedAgeMonths: Number(state.newVaxAgeMo) || 0,
          dueDate: state.newVaxDueDate,
          status: inferVaccineStatus(state.newVaxDueDate, 'upcoming'),
          administeredDate: '',
          clinicName: '',
          notes: state.newVaxNotes,
        });
        showNotice('success', `Added ${state.newVaxName} to vaccination schedule.`);
        state.newVaxName = '';
        state.newVaxDose = '';
        state.newVaxNotes = '';
        state.showAddVax = false;
        render();
      } catch (err) {
        showNotice('error', err instanceof Error ? err.message : 'Unable to add vaccine.');
      }
    });
    root.querySelectorAll('[data-mark-vax]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-mark-vax');
        const v = enrichedVaccinations.find((item) => item.id === id);
        if (!v) return;
        state.activeTab = 'vaccinations';
        state.completingVaxId = id;
        state.completeDate = getTodayIso();
        state.completeClinic = v.clinicName || '';
        state.completeNotes = v.notes || '';
        render();
      });
    });
    root.querySelector('[data-cancel-complete-vax]')?.addEventListener('click', () => {
      state.completingVaxId = null;
      render();
    });
    root.querySelector('[data-complete-vax-form]')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!activeBaby || !state.completingVaxId) return;
      const v = enrichedVaccinations.find((item) => item.id === state.completingVaxId);
      try {
        await markVaccinationCompleted(
          activeBaby.id,
          state.completingVaxId,
          state.completeDate,
          state.completeClinic,
          state.completeNotes
        );
        state.completingVaxId = null;
        state.completeClinic = '';
        state.completeNotes = '';
        showNotice('success', `${v?.vaccineName || 'Vaccination'} marked as completed.`);
      } catch (err) {
        showNotice('error', err instanceof Error ? err.message : 'Failed to update vaccination.');
      }
    });
    root.querySelectorAll('[data-edit-vax]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-edit-vax');
        const v = enrichedVaccinations.find((item) => item.id === id);
        if (!v) return;
        state.editingVaxId = id;
        state.editVaxDueDate = v.dueDate;
        state.editVaxClinic = v.clinicName || '';
        state.editVaxNotes = v.notes || '';
        render();
      });
    });
    root.querySelector('[data-cancel-edit-vax]')?.addEventListener('click', () => {
      state.editingVaxId = null;
      render();
    });
    root.querySelector('[data-edit-vax-form]')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!activeBaby || !state.editingVaxId) return;
      const v = enrichedVaccinations.find((item) => item.id === state.editingVaxId);
      if (!v) return;
      try {
        await updateVaccinationRecord(activeBaby.id, v.id, {
          vaccineName: v.vaccineName,
          doseLabel: v.doseLabel,
          recommendedAgeMonths: v.recommendedAgeMonths,
          dueDate: state.editVaxDueDate,
          status: inferVaccineStatus(state.editVaxDueDate, 'upcoming'),
          clinicName: state.editVaxClinic,
          notes: state.editVaxNotes,
        });
        state.editingVaxId = null;
        showNotice('success', `Updated ${v.vaccineName} schedule.`);
      } catch (err) {
        showNotice('error', err instanceof Error ? err.message : 'Failed to update vaccine.');
      }
    });
    root.querySelectorAll('[data-remind-vax]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!activeBaby) return;
        const id = btn.getAttribute('data-remind-vax');
        const v = enrichedVaccinations.find((item) => item.id === id);
        if (!v) return;
        try {
          const senderLabel =
            state.userProfile?.displayName || user.displayName || user.email || 'Pediatrician';
          await addReminderRecord(activeBaby, user.uid, {
            senderName: senderLabel,
            senderRole: portalMode === 'doctor' ? 'doctor' : 'system',
            title: `${v.vaccineName} (${v.doseLabel}) Reminder`,
            message: `Scheduled immunization due on ${formatDisplayDate(v.dueDate)} for ${activeBaby.name}. Please visit your pediatric clinic with the GrowWell Digital Health Card.`,
            reminderType: 'vaccination',
            dueDate: v.dueDate,
          });
          showNotice('success', `Parent reminder dispatched for ${v.vaccineName}.`);
        } catch (err) {
          showNotice('error', err instanceof Error ? err.message : 'Unable to send reminder.');
        }
      });
    });
    root.querySelectorAll('[data-delete-vax]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!activeBaby) return;
        deleteVaccinationRecord(activeBaby.id, btn.getAttribute('data-delete-vax'));
      });
    });

    // Growth form events
    root.querySelector('[data-cancel-growth-edit]')?.addEventListener('click', () => {
      state.editingGrowthId = null;
      state.growthWeight = '';
      state.growthHeight = '';
      state.growthHead = '';
      state.growthNotes = '';
      render();
    });
    root.querySelector('[data-growth-form]')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!activeBaby) return;
      state.savingGrowth = true;
      render();
      try {
        if (state.editingGrowthId) {
          await updateGrowthRecord(activeBaby, state.editingGrowthId, {
            recordedDate: state.growthDate,
            weightKg: Number(state.growthWeight),
            heightCm: Number(state.growthHeight),
            headCircumferenceCm: Number(state.growthHead),
            notes: state.growthNotes,
          });
          state.editingGrowthId = null;
          showNotice('success', 'Growth measurement updated.');
        } else {
          await addGrowthRecord(activeBaby, user.uid, {
            recordedDate: state.growthDate,
            weightKg: Number(state.growthWeight),
            heightCm: Number(state.growthHeight),
            headCircumferenceCm: Number(state.growthHead),
            notes: state.growthNotes,
          });
          showNotice('success', 'Growth measurement saved to chart.');
        }
        state.growthWeight = '';
        state.growthHeight = '';
        state.growthHead = '';
        state.growthNotes = '';
      } catch (err) {
        showNotice('error', err instanceof Error ? err.message : 'Invalid growth measurement.');
      } finally {
        state.savingGrowth = false;
        render();
      }
    });
    root.querySelectorAll('[data-edit-growth]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-edit-growth');
        const rec = state.growthRecords.find((r) => r.id === id);
        if (!rec) return;
        state.editingGrowthId = id;
        state.growthDate = rec.recordedDate;
        state.growthWeight = String(rec.weightKg);
        state.growthHeight = String(rec.heightCm);
        state.growthHead = String(rec.headCircumferenceCm);
        state.growthNotes = rec.notes || '';
        render();
      });
    });
    root.querySelectorAll('[data-delete-growth]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!activeBaby) return;
        deleteGrowthRecord(activeBaby.id, btn.getAttribute('data-delete-growth'));
      });
    });

    // Wellness form events
    root.querySelector('[data-wellness-form]')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!activeBaby) return;
      state.savingWell = true;
      render();
      try {
        await addWellnessLog(activeBaby, user.uid, {
          logDate: state.wellDate,
          feedingType: state.wellFeeding,
          dietNotes: state.wellDietNotes,
          sleepHours: Number(state.wellSleep),
          sunshineMinutes: Number(state.wellSunshine),
          gutHealthStatus: state.wellGut,
          playActivity: state.wellPlay,
          parentalSupportNote: state.wellSupport,
        });
        state.wellDietNotes = '';
        state.wellPlay = '';
        state.wellSupport = '';
        showNotice('success', 'Daily Fun & Fitness log saved.');
      } catch (err) {
        showNotice('error', err instanceof Error ? err.message : 'Unable to save wellness log.');
      } finally {
        state.savingWell = false;
        render();
      }
    });
    root.querySelectorAll('[data-delete-well]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!activeBaby) return;
        deleteWellnessLog(activeBaby.id, btn.getAttribute('data-delete-well'));
      });
    });

    // Milestones events
    root.querySelectorAll('[data-ms-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.msCategoryFilter = btn.getAttribute('data-ms-filter');
        render();
      });
    });
    root.querySelector('[data-milestone-form]')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!activeBaby) return;
      state.savingMs = true;
      render();
      try {
        await addMilestoneRecord(activeBaby, user.uid, {
          title: state.newMsTitle,
          category: state.newMsCategory,
          targetAgeMonths: Number(state.newMsAge) || 0,
          notes: '',
        });
        state.newMsTitle = '';
        showNotice('success', 'Added milestone to development plan.');
      } catch (err) {
        showNotice('error', err instanceof Error ? err.message : 'Unable to add milestone.');
      } finally {
        state.savingMs = false;
        render();
      }
    });
    root.querySelectorAll('[data-toggle-ms]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!activeBaby) return;
        const id = btn.getAttribute('data-toggle-ms');
        const ms = state.milestones.find((m) => m.id === id);
        if (!ms) return;
        toggleMilestoneStatus(activeBaby.id, ms.id, !ms.achieved, ms.notes);
      });
    });
    root.querySelectorAll('[data-delete-ms]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!activeBaby) return;
        deleteMilestoneRecord(activeBaby.id, btn.getAttribute('data-delete-ms'));
      });
    });

    // Reminders events
    root.querySelector('[data-reminder-form]')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!activeBaby) return;
      state.savingRem = true;
      render();
      try {
        const senderLabel =
          state.userProfile?.displayName ||
          user.displayName ||
          user.email ||
          user.phoneNumber ||
          'Care Team';
        await addReminderRecord(activeBaby, user.uid, {
          senderName:
            portalMode === 'doctor' && state.userProfile?.clinicName
              ? `${senderLabel} (${state.userProfile.clinicName})`
              : senderLabel,
          senderRole: portalMode === 'doctor' ? 'doctor' : 'parent',
          title: state.remTitle,
          message: state.remMessage,
          reminderType: state.remType,
          dueDate: state.remDueDate,
        });
        state.remTitle = '';
        state.remMessage = '';
        showNotice('success', `Reminder sent for ${activeBaby.name}.`);
      } catch (err) {
        showNotice('error', err instanceof Error ? err.message : 'Unable to send reminder.');
      } finally {
        state.savingRem = false;
        render();
      }
    });
    root.querySelectorAll('[data-ack-rem]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!activeBaby) return;
        acknowledgeReminder(activeBaby.id, btn.getAttribute('data-ack-rem'));
      });
    });
    root.querySelectorAll('[data-delete-rem]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!activeBaby) return;
        deleteReminderRecord(activeBaby.id, btn.getAttribute('data-delete-rem'));
      });
    });
  };

  unsubProfile = subscribeUserProfile(user.uid, (prof) => {
    state.userProfile = prof;
    render();
  });

  unsubBabies = subscribeBabiesForUser(user, (list) => {
    state.babies = list;
    state.loadingBabies = false;
    if (!state.selectedBabyId || !list.some((b) => b.id === state.selectedBabyId)) {
      state.selectedBabyId = list[0]?.id || '';
    }
    syncSubListeners();
    render();
  });

  render();

  return () => {
    if (bannerTimer) window.clearTimeout(bannerTimer);
    if (unsubProfile) unsubProfile();
    if (unsubBabies) unsubBabies();
    clearSubListeners();
  };
}
