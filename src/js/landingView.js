import { renderGrowthTracker } from './growthTracker.js';
import { renderHealthcareDirectory } from './healthcareDirectory.js';
import { icon } from './icons.js';
import { renderResilientImage } from './validation.js';

const SAMPLE_GROWTH_RECORDS = [
  { id: 'sample-0', recordedDate: '2026-01-10', ageMonths: 0, weightKg: 3.2, heightCm: 49.5, headCircumferenceCm: 34.2, notes: 'Birth baseline' },
  { id: 'sample-3', recordedDate: '2026-04-10', ageMonths: 3, weightKg: 5.9, heightCm: 60.2, headCircumferenceCm: 39.8, notes: '3-month checkup' },
  { id: 'sample-6', recordedDate: '2026-07-10', ageMonths: 6, weightKg: 7.5, heightCm: 66.5, headCircumferenceCm: 42.6, notes: 'Started mashed solids' },
  { id: 'sample-9', recordedDate: '2026-10-10', ageMonths: 9, weightKg: 8.7, heightCm: 71.4, headCircumferenceCm: 44.3, notes: 'MR-1 visit' },
  { id: 'sample-12', recordedDate: '2026-12-01', ageMonths: 11, weightKg: 9.2, heightCm: 74.1, headCircumferenceCm: 45.2, notes: 'Routine wellness check' },
];

const SAMPLE_VACCINE_PREVIEW = {
  due: [
    { name: 'MR-1 (Measles & Rubella)', dose: '9–12 Months', date: '15 Dec 2026', status: 'Due Soon' },
    { name: 'PCV Booster', dose: '12 Months', date: '10 Jan 2027', status: 'Due Next' },
  ],
  completed: [
    { name: 'Pentavalent-3 & OPV-3', dose: '14 Weeks', date: '22 Apr 2026' },
    { name: 'Rotavirus-2 & fIPV-2', dose: '14 Weeks', date: '22 Apr 2026' },
    { name: 'BCG & Hep-B Birth Dose', dose: 'At Birth', date: '10 Jan 2026' },
  ],
};

const CARE_SHOWCASE = [
  {
    title: 'Vaccination & Doctor Sync',
    summary: 'Automated 0–24 month immunization reminders shared directly between pediatricians and parents.',
    image: '/src/assets/images/card_baby_vaccination_1796122870101.jpg',
    alt: 'Pediatrician checking a smiling baby held by a parent in a bright clinic',
  },
  {
    title: 'Growth & Milestones',
    summary: 'Track weight, height, crawling, and early speech against WHO child development curves.',
    image: '/src/assets/images/card_baby_growth_1796122871416.jpg',
    alt: 'Happy baby playing with wooden blocks during tummy time',
  },
  {
    title: 'Sunshine, Diet & Gut Health',
    summary: 'Log daily breast milk or solid meals, digestion comfort, sleep hours, and morning sunlight.',
    image: '/src/assets/images/card_baby_sunshine_1796122872371.jpg',
    alt: 'Parent holding a joyful toddler outdoors in morning sunlight',
  },
];

export function renderLandingPage(root, { onSignIn }) {
  let mobileMenuOpen = false;

  root.innerHTML = `
    <div class="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <header class="sticky top-0 z-40 bg-white/95 backdrop-blur-xs border-b border-slate-200">
        <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <a href="#overview" class="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            GrowWell Baby Care
          </a>

          <nav aria-label="Primary navigation" class="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#overview" class="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0">Overview</a>
            <a href="#growth-areas" class="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0">Care &amp; Growth</a>
            <a href="#directory" class="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0">Clinic Directory</a>
            <a href="#methodology" class="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0">About</a>
          </nav>

          <div class="flex items-center gap-3 shrink-0">
            <button
              type="button"
              data-open-auth
              class="hidden sm:inline-flex items-center justify-center px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0"
            >
              Sign In / Register
            </button>
            <button
              type="button"
              data-toggle-mobile-menu
              aria-label="Toggle navigation menu"
              aria-expanded="false"
              class="md:hidden p-2 text-slate-700 rounded-lg hover:bg-slate-100 transition-colors"
            >
              ${icon('menu', 'w-5 h-5')}
            </button>
          </div>
        </div>

        <div data-mobile-menu class="hidden md:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-3">
          <nav class="flex flex-col space-y-2 text-sm font-medium text-slate-700">
            <a href="#overview" data-mobile-link class="py-1.5 hover:text-teal-800">Overview</a>
            <a href="#growth-areas" data-mobile-link class="py-1.5 hover:text-teal-800">Care &amp; Growth</a>
            <a href="#directory" data-mobile-link class="py-1.5 hover:text-teal-800">Clinic Directory</a>
            <a href="#methodology" data-mobile-link class="py-1.5 hover:text-teal-800">About</a>
          </nav>
          <button
            type="button"
            data-open-auth
            class="w-full px-4 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors"
          >
            Sign In / Register
          </button>
        </div>
      </header>

      <main class="flex-1">
        <section id="overview" class="border-b border-slate-200 bg-white">
          <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-14">
            <div class="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
              <div class="lg:col-span-6 flex flex-col justify-between gap-6 gw-fade-up">
                <div>
                  <p class="text-xs font-semibold text-teal-800 mb-3">
                    Pediatric Digital Health &amp; Immunization Portal
                  </p>
                  <h1 class="font-display font-bold tracking-tight text-slate-900 leading-[1.1] max-w-xl gw-hero-title">
                    Smart baby health cards for parents and pediatricians.
                  </h1>

                  <div class="mt-7 flex flex-wrap items-center gap-3.5">
                    <button
                      type="button"
                      data-open-auth
                      class="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 gw-btn-press whitespace-nowrap shrink-0"
                    >
                      <span>Open Parent / Doctor Portal</span>
                      ${icon('arrowRight', 'w-4 h-4')}
                    </button>
                    <a
                      href="#directory"
                      class="inline-flex items-center px-4 py-3 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 gw-btn-press whitespace-nowrap shrink-0"
                    >
                      Find Nearby Clinics
                    </a>
                  </div>
                </div>

                <div class="bg-slate-50 border border-slate-200 rounded-xl p-4 flex items-center gap-4 gw-card-lift">
                  ${renderResilientImage({
                    src: '/src/assets/images/avatar_baby_default_1796122872553.jpg',
                    alt: 'Sample baby profile portrait',
                    className: 'w-14 h-14 rounded-lg shrink-0 border border-slate-200',
                  })}
                  <div class="min-w-0 flex-1">
                    <div class="flex items-center justify-between gap-2">
                      <p class="text-sm font-semibold text-slate-900 truncate">Ananya Verma · 11 mo</p>
                      <span class="text-xs font-medium text-amber-700 whitespace-nowrap shrink-0">MR-1 Due Soon</span>
                    </div>
                    <p class="text-xs text-slate-600 font-mono tabular-nums mt-1">
                      9.2 kg · 74.1 cm · Blood Group O+ · Synced with Pediatrician
                    </p>
                  </div>
                </div>
              </div>

              <div class="lg:col-span-6 gw-fade-up gw-delay-1">
                <div class="relative h-full min-h-[300px] lg:min-h-[420px] rounded-xl overflow-hidden border border-slate-200 gw-card-lift">
                  ${renderResilientImage({
                    src: '/src/assets/images/hero_baby_pediatric_1796122870106.jpg',
                    alt: 'Smiling healthy baby held by mother during a pediatric wellness checkup',
                    className: 'w-full h-full gw-img-zoom',
                  })}
                  <div class="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-900/80 via-slate-900/35 to-transparent p-6 text-white">
                    <p class="text-sm font-semibold">Paperless Infant Care from Birth to 3 Years</p>
                    <p class="text-xs text-slate-200 mt-1">
                      Instant vaccine reminders, WHO growth curves, and emergency medical recall.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div class="mt-10 pt-8 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              <div>
                <p class="text-sm font-semibold text-slate-900">01. Due &amp; Completed Vaccines</p>
                <p class="text-xs text-slate-600 mt-1 leading-relaxed">Track scheduled doses from birth with timely parent and clinic reminders.</p>
              </div>
              <div>
                <p class="text-sm font-semibold text-slate-900">02. Weight &amp; Height Charts</p>
                <p class="text-xs text-slate-600 mt-1 leading-relaxed">Monitor monthly infant growth milestones alongside WHO reference curves.</p>
              </div>
              <div>
                <p class="text-sm font-semibold text-slate-900">03. Feeding, Sleep &amp; Sunshine</p>
                <p class="text-xs text-slate-600 mt-1 leading-relaxed">Log daily nutrition, digestion comfort, rest hours, and outdoor play.</p>
              </div>
              <div>
                <p class="text-sm font-semibold text-slate-900">04. Emergency Health Card</p>
                <p class="text-xs text-slate-600 mt-1 leading-relaxed">Keep blood group, allergy notes, and pediatrician contacts ready anywhere.</p>
              </div>
            </div>
          </div>
        </section>

        <section id="growth-areas" class="py-14 border-b border-slate-200">
          <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
            <div class="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <p class="text-xs font-semibold text-teal-800 mb-1.5">Holistic Pediatric Care</p>
                <h2 class="font-display text-3xl font-bold tracking-tight text-slate-900">
                  Designed around every stage of your baby's growth.
                </h2>
              </div>
              <button type="button" data-open-auth class="text-xs font-semibold text-teal-800 hover:underline self-start md:self-auto">
                Create a Baby Health Card →
              </button>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
              ${CARE_SHOWCASE.map(
                (item, idx) => `
                <article class="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col gw-card-lift gw-fade-up gw-delay-${idx + 1}">
                  <div class="aspect-4/3 overflow-hidden bg-slate-100">
                    ${renderResilientImage({
                      src: item.image,
                      alt: item.alt,
                      className: 'w-full h-full gw-img-zoom',
                    })}
                  </div>
                  <div class="p-5">
                    <h3 class="text-base font-semibold text-slate-900">${item.title}</h3>
                    <p class="text-xs text-slate-600 mt-1.5 leading-relaxed">${item.summary}</p>
                  </div>
                </article>
              `
              ).join('')}
            </div>

            <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              <div class="lg:col-span-7" data-landing-chart></div>

              <div class="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-5">
                <div class="space-y-4">
                  <div class="flex items-center justify-between gap-2">
                    <div>
                      <h3 class="text-base font-semibold text-slate-900">Vaccination Schedule</h3>
                      <p class="text-xs text-slate-500 mt-0.5">Live status of due vs. completed doses</p>
                    </div>
                    <span class="text-xs font-mono tabular-nums font-semibold text-teal-800">3 / 5 Done</span>
                  </div>

                  <div class="space-y-2">
                    <p class="text-xs font-semibold text-amber-800 flex items-center gap-1.5">
                      ${icon('alertCircle', 'w-3.5 h-3.5 text-amber-700')}
                      <span>Due &amp; Upcoming</span>
                    </p>
                    <ul class="divide-y divide-amber-100 bg-amber-50/70 border border-amber-200 rounded-lg px-3.5">
                      ${SAMPLE_VACCINE_PREVIEW.due
                        .map(
                          (v) => `
                        <li class="py-2.5 flex items-center justify-between gap-3 text-xs">
                          <div class="min-w-0">
                            <p class="font-semibold text-slate-900 truncate">${v.name}</p>
                            <p class="text-slate-600 font-mono tabular-nums mt-0.5">${v.dose} · Target ${v.date}</p>
                          </div>
                          <span class="font-semibold text-amber-800 whitespace-nowrap shrink-0">${v.status}</span>
                        </li>
                      `
                        )
                        .join('')}
                    </ul>
                  </div>

                  <div class="space-y-2">
                    <p class="text-xs font-semibold text-green-800 flex items-center gap-1.5">
                      ${icon('checkCircle2', 'w-3.5 h-3.5 text-green-700')}
                      <span>Completed Doses</span>
                    </p>
                    <ul class="divide-y divide-slate-100 border border-slate-200 rounded-lg px-3.5">
                      ${SAMPLE_VACCINE_PREVIEW.completed
                        .map(
                          (v) => `
                        <li class="py-2.5 flex items-center justify-between gap-3 text-xs">
                          <div class="min-w-0">
                            <p class="font-medium text-slate-900 truncate">${v.name}</p>
                            <p class="text-slate-500 font-mono tabular-nums mt-0.5">${v.dose} · Given ${v.date}</p>
                          </div>
                          <span class="text-green-700 font-medium whitespace-nowrap shrink-0">Completed</span>
                        </li>
                      `
                        )
                        .join('')}
                    </ul>
                  </div>
                </div>

                <button
                  type="button"
                  data-open-auth
                  class="w-full py-2.5 px-4 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors"
                >
                  Track Your Baby's Schedule Free
                </button>
              </div>
            </div>
          </div>
        </section>

        <section id="directory" class="py-14 bg-white border-b border-slate-200">
          <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-7">
            <div class="max-w-2xl">
              <p class="text-xs font-semibold text-teal-800 mb-1.5">Healthcare Provider Locator</p>
              <h2 class="font-display text-3xl font-bold tracking-tight text-slate-900">
                Nearby pediatric clinics &amp; immunization centers.
              </h2>
            </div>
            <div data-landing-directory></div>
          </div>
        </section>

        <section id="methodology" class="py-12">
          <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row md:items-center justify-between gap-6 bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
            <div class="max-w-xl">
              <p class="text-xs font-semibold text-teal-800 mb-1">GrowWell Baby Care</p>
              <h2 class="font-display text-xl font-bold text-slate-900">
                Built for families, pediatricians, and child care clinics.
              </h2>
              <p class="text-xs text-slate-600 mt-1.5 leading-relaxed">
                Keep vaccination schedules, growth charts, and emergency health records organized in one place.
              </p>
            </div>
            <button
              type="button"
              data-open-auth
              class="px-5 py-2.5 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap shrink-0 self-start md:self-auto"
            >
              Sign In to GrowWell
            </button>
          </div>
        </section>
      </main>

      <footer class="bg-white border-t border-slate-200 py-7">
        <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500">
          <div>
            <span class="font-semibold text-slate-800">GrowWell Baby Care</span>
            <span aria-hidden="true"> · </span>
            <span>Digital Pediatric Health &amp; Immunization Portal</span>
          </div>
          <div class="flex items-center gap-5">
            <a href="#overview" class="hover:text-slate-900">Overview</a>
            <a href="#growth-areas" class="hover:text-slate-900">Care &amp; Growth</a>
            <a href="#directory" class="hover:text-slate-900">Clinics</a>
            <button type="button" data-open-auth class="font-medium text-teal-800 hover:underline">
              Parent / Doctor Portal
            </button>
          </div>
        </div>
      </footer>
    </div>
  `;

  const mobileMenu = root.querySelector('[data-mobile-menu]');
  const mobileBtn = root.querySelector('[data-toggle-mobile-menu]');
  mobileBtn?.addEventListener('click', () => {
    mobileMenuOpen = !mobileMenuOpen;
    mobileMenu?.classList.toggle('hidden', !mobileMenuOpen);
    mobileBtn.setAttribute('aria-expanded', String(mobileMenuOpen));
    mobileBtn.innerHTML = icon(mobileMenuOpen ? 'x' : 'menu', 'w-5 h-5');
  });

  root.querySelectorAll('[data-mobile-link]').forEach((link) => {
    link.addEventListener('click', () => {
      mobileMenuOpen = false;
      mobileMenu?.classList.add('hidden');
      mobileBtn?.setAttribute('aria-expanded', 'false');
      if (mobileBtn) mobileBtn.innerHTML = icon('menu', 'w-5 h-5');
    });
  });

  root.querySelectorAll('[data-open-auth]').forEach((btn) => {
    btn.addEventListener('click', () => {
      mobileMenuOpen = false;
      mobileMenu?.classList.add('hidden');
      onSignIn();
    });
  });

  renderGrowthTracker(root.querySelector('[data-landing-chart]'), SAMPLE_GROWTH_RECORDS, {
    title: 'Growth Tracker',
    subtitle: 'Interactive weight and height progress chart synced via Firebase Firestore',
  });
  renderHealthcareDirectory(root.querySelector('[data-landing-directory]'));
}
