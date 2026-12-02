import { icon } from './icons.js';
import { HEALTHCARE_PROVIDERS } from './pediatricStandards.js';
import { escapeHtml } from './validation.js';

const FILTER_BUTTONS = [
  { id: 'all', label: 'All Facilities' },
  { id: 'Pediatric Hospital', label: 'Hospitals' },
  { id: 'Immunization Center', label: 'Vaccination Centers' },
  { id: 'Primary Health Center', label: 'Rural PHCs' },
  { id: 'emergency', label: '24x7 Emergency' },
];

export function renderHealthcareDirectory(container, { compact = false } = {}) {
  if (!container) return;

  let searchQuery = '';
  let filter = 'all';

  const getFiltered = () => {
    const q = searchQuery.trim().toLowerCase();
    return HEALTHCARE_PROVIDERS.filter((prov) => {
      if (filter === 'emergency' && !prov.emergency24x7) return false;
      if (filter !== 'all' && filter !== 'emergency' && prov.facilityType !== filter) {
        return false;
      }
      if (!q) return true;
      return (
        prov.name.toLowerCase().includes(q) ||
        prov.area.toLowerCase().includes(q) ||
        prov.specialty.toLowerCase().includes(q) ||
        prov.vaccinesAvailable.some((v) => v.toLowerCase().includes(q))
      );
    });
  };

  const renderCards = () => {
    const gridHost = container.querySelector('[data-directory-results]');
    if (!gridHost) return;
    const filtered = getFiltered();

    if (filtered.length === 0) {
      gridHost.innerHTML = `
        <div class="bg-white border border-slate-200 rounded-xl p-8 text-center">
          <p class="text-sm font-medium text-slate-900">No matching clinics or immunization centers found</p>
          <p class="text-xs text-slate-500 mt-1">Try clearing your search filter or searching for a nearby clinic area.</p>
          <button type="button" data-reset-dir class="mt-4 px-4 py-2 text-xs font-medium text-teal-800 bg-teal-50 rounded-lg hover:bg-teal-100 transition-colors">
            Reset Filters
          </button>
        </div>
      `;
      const resetBtn = gridHost.querySelector('[data-reset-dir]');
      resetBtn?.addEventListener('click', () => {
        searchQuery = '';
        filter = 'all';
        const input = container.querySelector('[data-dir-search]');
        if (input) input.value = '';
        updateFilterButtons();
        renderCards();
      });
      return;
    }

    gridHost.innerHTML = `
      <div class="grid grid-cols-1 ${compact ? 'md:grid-cols-2' : 'md:grid-cols-2 xl:grid-cols-3'} gap-4">
        ${filtered
          .map(
            (provider) => `
          <article class="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4">
            <div>
              <div class="text-xs text-slate-500 flex flex-wrap items-center gap-1.5 mb-2">
                <span class="font-medium text-teal-800">${escapeHtml(provider.facilityType)}</span>
                <span aria-hidden="true">·</span>
                <span>${escapeHtml(provider.area)}</span>
                ${
                  provider.emergency24x7
                    ? `<span aria-hidden="true">·</span><span class="font-medium text-red-700">24x7 Emergency</span>`
                    : ''
                }
              </div>
              <h3 class="text-base font-semibold text-slate-900 leading-snug">${escapeHtml(provider.name)}</h3>
              <p class="text-sm text-slate-600 mt-1.5 leading-relaxed">${escapeHtml(provider.specialty)}</p>

              <dl class="mt-4 space-y-2 text-xs text-slate-600">
                <div class="flex items-start gap-2">
                  ${icon('mapPin', 'w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5')}
                  <dd>${escapeHtml(provider.address)}</dd>
                </div>
                <div class="flex items-start gap-2">
                  ${icon('clock', 'w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5')}
                  <dd>${escapeHtml(provider.hours)}</dd>
                </div>
              </dl>

              <div class="mt-3 pt-3 border-t border-slate-100 text-xs text-slate-500">
                <span class="font-medium text-slate-700">Vaccines: </span>
                ${escapeHtml(provider.vaccinesAvailable.join(', '))}
              </div>
            </div>

            <div class="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
              <span class="text-xs text-slate-500 font-mono tabular-nums">${escapeHtml(provider.phone)}</span>
              <a
                href="tel:${escapeHtml(provider.phone.replace(/\s+/g, ''))}"
                class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-teal-800 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                ${icon('phone', 'w-3.5 h-3.5')}
                <span>Call Clinic</span>
              </a>
            </div>
          </article>
        `
          )
          .join('')}
      </div>
    `;
  };

  const updateFilterButtons = () => {
    container.querySelectorAll('[data-dir-filter]').forEach((btn) => {
      const id = btn.getAttribute('data-dir-filter');
      if (id === filter) {
        btn.className =
          'px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 bg-white text-slate-900 shadow-xs';
      } else {
        btn.className =
          'px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 text-slate-600 hover:text-slate-900';
      }
    });
  };

  container.innerHTML = `
    <div class="space-y-5">
      <div class="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div class="relative flex-1 max-w-md">
          <span class="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
            ${icon('search', 'w-4 h-4')}
          </span>
          <input
            type="search"
            data-dir-search
            placeholder="Search clinic, area, or vaccine (e.g., BCG, Garha, Bargi)"
            aria-label="Search healthcare providers"
            class="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-lg text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
          />
        </div>

        <div class="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          ${FILTER_BUTTONS.map(
            (btn) => `
            <button
              type="button"
              data-dir-filter="${escapeHtml(btn.id)}"
              class="px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                filter === btn.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }"
            >
              ${escapeHtml(btn.label)}
            </button>
          `
          ).join('')}
        </div>
      </div>

      <div data-directory-results></div>
    </div>
  `;

  container.querySelector('[data-dir-search]')?.addEventListener('input', (e) => {
    searchQuery = e.target.value;
    renderCards();
  });

  container.querySelectorAll('[data-dir-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      filter = btn.getAttribute('data-dir-filter');
      updateFilterButtons();
      renderCards();
    });
  });

  renderCards();
}
