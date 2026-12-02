import { WHO_GROWTH_REFERENCE } from './pediatricStandards.js';
import { escapeHtml, formatDisplayDate } from './validation.js';

const METRIC_META = {
  combined: {
    label: 'Weight & Height Progress',
    unit: 'kg / cm',
  },
  weightKg: {
    label: 'Weight',
    unit: 'kg',
    whoKey: 'weightKg',
    minY: 2,
    maxY: 18,
  },
  heightCm: {
    label: 'Height / Length',
    unit: 'cm',
    whoKey: 'heightCm',
    minY: 45,
    maxY: 105,
  },
  headCircumferenceCm: {
    label: 'Head Circumference',
    unit: 'cm',
    whoKey: 'headCm',
    minY: 32,
    maxY: 54,
  },
};

/**
 * Growth Tracker component that visualizes baby weight and height progress over time.
 * Reads real-time measurement records backed by Firebase Firestore (or preview data on landing).
 */
export function renderGrowthTracker(
  container,
  records,
  { compact = false, title = 'Growth Tracker', subtitle = '' } = {}
) {
  if (!container) return;

  let metric = 'combined';
  let hoveredIdx = null;
  let animateLine = true;

  const draw = () => {
    const sortedRecords = [...records].sort(
      (a, b) => a.ageMonths - b.ageMonths || a.recordedDate.localeCompare(b.recordedDate)
    );
    const maxData = sortedRecords.reduce((acc, r) => Math.max(acc, Number(r.ageMonths) || 0), 12);
    const maxAgeMonth = maxData <= 12 ? 12 : maxData <= 24 ? 24 : 36;

    const firstRec = sortedRecords[0] || null;
    const lastRec = sortedRecords[sortedRecords.length - 1] || null;
    const weightGain =
      firstRec && lastRec ? Math.round((lastRec.weightKg - firstRec.weightKg) * 100) / 100 : 0;
    const heightGain =
      firstRec && lastRec ? Math.round((lastRec.heightCm - firstRec.heightCm) * 10) / 10 : 0;

    const width = 680;
    const height = compact ? 235 : 300;
    const padLeft = 48;
    const padRight = metric === 'combined' ? 48 : 24;
    const padTop = 20;
    const padBottom = 36;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;

    const xForMonth = (m) =>
      padLeft + (Math.min(maxAgeMonth, Math.max(0, m)) / maxAgeMonth) * plotW;

    const xTicks =
      maxAgeMonth === 12
        ? [0, 3, 6, 9, 12]
        : maxAgeMonth === 24
          ? [0, 6, 12, 18, 24]
          : [0, 6, 12, 18, 24, 30, 36];

    const activePoint =
      hoveredIdx !== null ? sortedRecords[hoveredIdx] : sortedRecords[sortedRecords.length - 1];

    let svgBody = '';
    let legendHtml = '';

    if (metric === 'combined') {
      const minW = 2;
      const peakW = sortedRecords.reduce((acc, r) => Math.max(acc, Number(r.weightKg) || 0), 16);
      const maxW = Math.ceil(Math.max(16, peakW * 1.1));

      const minH = 45;
      const peakH = sortedRecords.reduce((acc, r) => Math.max(acc, Number(r.heightCm) || 0), 95);
      const maxH = Math.ceil(Math.max(95, peakH * 1.08));

      const yForW = (v) => padTop + plotH - ((v - minW) / (maxW - minW)) * plotH;
      const yForH = (v) => padTop + plotH - ((v - minH) / (maxH - minH)) * plotH;

      const wTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round((minW + t * (maxW - minW)) * 10) / 10);
      const hTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(minH + t * (maxH - minH)));

      const weightPath = sortedRecords
        .map(
          (r, idx) =>
            `${idx === 0 ? 'M' : 'L'} ${xForMonth(r.ageMonths).toFixed(1)} ${yForW(r.weightKg).toFixed(1)}`
        )
        .join(' ');

      const heightPath = sortedRecords
        .map(
          (r, idx) =>
            `${idx === 0 ? 'M' : 'L'} ${xForMonth(r.ageMonths).toFixed(1)} ${yForH(r.heightCm).toFixed(1)}`
        )
        .join(' ');

      svgBody = `
        ${wTicks
          .map((tick, idx) => {
            const y = yForW(tick);
            const hTick = hTicks[idx];
            return `
              <g>
                <line x1="${padLeft}" y1="${y}" x2="${width - padRight}" y2="${y}" stroke="#E2E8F0" stroke-width="1" />
                <text x="${padLeft - 8}" y="${y + 4}" text-anchor="end" class="fill-teal-700 text-[11px] font-mono tabular-nums">${tick}kg</text>
                <text x="${width - padRight + 8}" y="${y + 4}" text-anchor="start" class="fill-sky-700 text-[11px] font-mono tabular-nums">${hTick}cm</text>
              </g>
            `;
          })
          .join('')}
        ${xTicks
          .map((m) => {
            const x = xForMonth(m);
            return `
              <g>
                <line x1="${x}" y1="${padTop}" x2="${x}" y2="${height - padBottom}" stroke="#F1F5F9" stroke-width="1" />
                <text x="${x}" y="${height - 12}" text-anchor="middle" class="fill-slate-500 text-[11px] font-mono tabular-nums">${m}m</text>
              </g>
            `;
          })
          .join('')}
        ${heightPath ? `<path d="${heightPath}" pathLength="100" fill="none" stroke="#0369A1" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" class="${animateLine ? 'gw-chart-line' : ''}" />` : ''}
        ${weightPath ? `<path d="${weightPath}" pathLength="100" fill="none" stroke="#0F766E" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" class="${animateLine ? 'gw-chart-line' : ''}" />` : ''}
        ${sortedRecords
          .map((rec, idx) => {
            const cx = xForMonth(rec.ageMonths);
            const cyW = yForW(rec.weightKg);
            const cyH = yForH(rec.heightCm);
            const isSelected = activePoint?.id === rec.id;
            return `
              <g class="cursor-pointer" data-point-idx="${idx}">
                <circle cx="${cx}" cy="${cyH}" r="${isSelected ? 5.5 : 4}" fill="${isSelected ? '#0369A1' : '#FFFFFF'}" stroke="#0369A1" stroke-width="2.2" />
                <circle cx="${cx}" cy="${cyW}" r="${isSelected ? 5.5 : 4}" fill="${isSelected ? '#0F766E' : '#FFFFFF'}" stroke="#0F766E" stroke-width="2.2" />
                <circle cx="${cx}" cy="${(cyW + cyH) / 2}" r="18" fill="transparent" />
              </g>
            `;
          })
          .join('')}
      `;

      legendHtml = `
        <div class="flex flex-wrap items-center gap-5">
          <span class="inline-flex items-center gap-2">
            <span class="w-4 h-0.5 bg-teal-700 inline-block"></span>
            <span>Weight (kg)</span>
          </span>
          <span class="inline-flex items-center gap-2">
            <span class="w-4 h-0.5 bg-sky-700 inline-block"></span>
            <span>Height (cm)</span>
          </span>
        </div>
        ${
          activePoint
            ? `<div class="font-mono tabular-nums text-slate-700">
                ${escapeHtml(formatDisplayDate(activePoint.recordedDate))} · ${escapeHtml(activePoint.ageMonths)} mo ·
                <span class="font-semibold text-teal-800">${escapeHtml(activePoint.weightKg)} kg</span>
                <span aria-hidden="true"> / </span>
                <span class="font-semibold text-sky-800">${escapeHtml(activePoint.heightCm)} cm</span>
              </div>`
            : `<span class="text-slate-400">No measurements recorded yet</span>`
        }
      `;
    } else {
      const meta = METRIC_META[metric];
      const minY = meta.minY;
      const peak = sortedRecords.reduce((acc, r) => Math.max(acc, Number(r[metric]) || 0), meta.maxY);
      const maxY = Math.ceil(Math.max(meta.maxY, peak * 1.1));
      const yForVal = (v) => padTop + plotH - ((v - minY) / (maxY - minY)) * plotH;

      const whoFiltered = WHO_GROWTH_REFERENCE.filter((p) => p.month <= maxAgeMonth);
      const whoPath = whoFiltered
        .map(
          (p, idx) =>
            `${idx === 0 ? 'M' : 'L'} ${xForMonth(p.month).toFixed(1)} ${yForVal(p[meta.whoKey]).toFixed(1)}`
        )
        .join(' ');

      const babyPath = sortedRecords
        .map(
          (r, idx) =>
            `${idx === 0 ? 'M' : 'L'} ${xForMonth(r.ageMonths).toFixed(1)} ${yForVal(r[metric]).toFixed(1)}`
        )
        .join(' ');

      const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round((minY + t * (maxY - minY)) * 10) / 10);
      const lineStroke = metric === 'heightCm' ? '#0369A1' : '#0F766E';

      svgBody = `
        ${yTicks
          .map((tick) => {
            const y = yForVal(tick);
            return `
              <g>
                <line x1="${padLeft}" y1="${y}" x2="${width - padRight}" y2="${y}" stroke="#E2E8F0" stroke-width="1" />
                <text x="${padLeft - 8}" y="${y + 4}" text-anchor="end" class="fill-slate-500 text-[11px] font-mono tabular-nums">${tick}</text>
              </g>
            `;
          })
          .join('')}
        ${xTicks
          .map((m) => {
            const x = xForMonth(m);
            return `
              <g>
                <line x1="${x}" y1="${padTop}" x2="${x}" y2="${height - padBottom}" stroke="#F1F5F9" stroke-width="1" />
                <text x="${x}" y="${height - 12}" text-anchor="middle" class="fill-slate-500 text-[11px] font-mono tabular-nums">${m}m</text>
              </g>
            `;
          })
          .join('')}
        ${whoPath ? `<path d="${whoPath}" fill="none" stroke="#94A3B8" stroke-width="2" stroke-dasharray="5 5" />` : ''}
        ${babyPath ? `<path d="${babyPath}" pathLength="100" fill="none" stroke="${lineStroke}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" class="${animateLine ? 'gw-chart-line' : ''}" />` : ''}
        ${sortedRecords
          .map((rec, idx) => {
            const cx = xForMonth(rec.ageMonths);
            const cy = yForVal(rec[metric]);
            const isSelected = activePoint?.id === rec.id;
            return `
              <g class="cursor-pointer" data-point-idx="${idx}">
                <circle cx="${cx}" cy="${cy}" r="${isSelected ? 6 : 4.5}" fill="${isSelected ? lineStroke : '#FFFFFF'}" stroke="${lineStroke}" stroke-width="2.5" />
                <circle cx="${cx}" cy="${cy}" r="14" fill="transparent" />
              </g>
            `;
          })
          .join('')}
      `;

      legendHtml = `
        <div class="flex items-center gap-5">
          <span class="inline-flex items-center gap-2">
            <span class="w-4 h-0.5 inline-block" style="background-color: ${lineStroke};"></span>
            <span>Baby ${escapeHtml(meta.label)} (${meta.unit})</span>
          </span>
          <span class="inline-flex items-center gap-2">
            <span class="w-4 border-t-2 border-dashed border-slate-400 inline-block"></span>
            <span>WHO Median Reference</span>
          </span>
        </div>
        ${
          activePoint
            ? `<div class="font-mono tabular-nums text-slate-700">
                ${escapeHtml(formatDisplayDate(activePoint.recordedDate))} · ${escapeHtml(activePoint.ageMonths)} mo ·
                <span class="font-semibold text-teal-800">${escapeHtml(activePoint[metric])} ${meta.unit}</span>
              </div>`
            : `<span class="text-slate-400">No measurements recorded yet</span>`
        }
      `;
    }

    const tabs = [
      { id: 'combined', label: 'Weight & Height' },
      { id: 'weightKg', label: 'Weight' },
      { id: 'heightCm', label: 'Height' },
      { id: 'headCircumferenceCm', label: 'Head Circ.' },
    ];

    container.innerHTML = `
      <div class="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
        <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-4">
          <div>
            <h3 class="text-base font-semibold text-slate-900">${escapeHtml(title)}</h3>
            <p class="text-xs text-slate-500 mt-0.5">
              ${escapeHtml(subtitle || `Weight & height progress over ${maxAgeMonth}-month timeline`)}
            </p>
          </div>
          <div class="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start sm:self-auto overflow-x-auto max-w-full">
            ${tabs
              .map(
                (t) => `
              <button
                type="button"
                data-chart-metric="${t.id}"
                class="px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  metric === t.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }"
              >
                ${t.label}
              </button>
            `
              )
              .join('')}
          </div>
        </div>

        ${
          !compact && lastRec
            ? `<div class="grid grid-cols-3 gap-3 mb-5 p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs">
                <div>
                  <span class="text-slate-500 block">Latest Weight</span>
                  <span class="font-mono tabular-nums text-sm font-bold text-teal-800">
                    ${escapeHtml(lastRec.weightKg)} kg
                  </span>
                  <span class="text-slate-500 font-mono tabular-nums ml-1">(${weightGain >= 0 ? '+' : ''}${weightGain} kg)</span>
                </div>
                <div>
                  <span class="text-slate-500 block">Latest Height</span>
                  <span class="font-mono tabular-nums text-sm font-bold text-sky-800">
                    ${escapeHtml(lastRec.heightCm)} cm
                  </span>
                  <span class="text-slate-500 font-mono tabular-nums ml-1">(${heightGain >= 0 ? '+' : ''}${heightGain} cm)</span>
                </div>
                <div>
                  <span class="text-slate-500 block">Checkpoints</span>
                  <span class="font-mono tabular-nums text-sm font-bold text-slate-900">${sortedRecords.length}</span>
                  <span class="text-slate-500 ml-1">logged</span>
                </div>
              </div>`
            : ''
        }

        <div class="w-full overflow-x-auto">
          <svg
            viewBox="0 0 ${width} ${height}"
            class="w-full min-w-[460px] h-auto select-none"
            role="img"
            aria-label="${escapeHtml(title)} chart"
          >
            ${svgBody}
          </svg>
        </div>

        <div class="mt-4 pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-slate-600">
          ${legendHtml}
        </div>
      </div>
    `;

    container.querySelectorAll('[data-chart-metric]').forEach((btn) => {
      btn.addEventListener('click', () => {
        metric = btn.getAttribute('data-chart-metric');
        hoveredIdx = null;
        animateLine = true;
        draw();
      });
    });

    container.querySelectorAll('[data-point-idx]').forEach((node) => {
      node.addEventListener('click', () => {
        hoveredIdx = Number(node.getAttribute('data-point-idx'));
        animateLine = false;
        draw();
      });
    });
  };

  draw();
}
