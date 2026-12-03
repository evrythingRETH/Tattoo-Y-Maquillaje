/* ------------------------------------------------------------------
   Makeup survey (Formulario sin título.csv, 33 responses, Nov 2026)
   for the head page. Open answers were read one by one and coded
   into themes; one person can count in several themes.
   Each person: alt = "se considera parte de una comunidad alternativa".
------------------------------------------------------------------ */

// freq: d = daily, o = special occasions, n = rarely/never
// learn: r = redes sociales, a = amigos, f = familiares, s = autodidacta
// why / feel / reason: theme codes (see QUESTIONS below); null = no answer
// perc: does makeup change how others see you (true / false / null)
const P = (alt, freq, learn, why, feel, perc, reason) => ({ alt, freq, learn, why, feel, perc, reason });
const RESPONSES = [
  P(false, 'd', 's', 'outfit', 'calma musica', true, 'confianza'),
  P(false, 'n', null, null, null, null, null),
  P(false, 'd', 's', 'basico', 'musica', true, 'estigma'),
  P(false, 'o', 'r a f s', 'animo', 'musica', true, 'apariencia'),
  P(false, 'n', null, null, null, null, null),
  P(true, 'd', 'r s', 'experimentar', 'calma musica', true, 'apariencia'),
  P(true, 'd', 's', 'experimentar', 'calma compania', true, 'confianza'),
  P(true, 'd', 'r s', 'animo outfit', 'musica calma', false, null),
  P(true, 'd', 'r s', 'expresion experimentar', 'musica', false, null),
  P(false, 'o', 'a', 'ocasion', 'musica videos', true, 'apariencia'),
  P(true, 'n', null, null, null, null, null),
  P(true, 'd', 'r s', 'outfit experimentar', 'videos calma', true, 'arreglo'),
  P(true, 'n', null, 'verse', 'compania', true, 'genero'),
  P(true, 'o', 's', 'verse', 'rapida', false, null),
  P(false, 'n', null, null, null, null, null),
  P(false, 'n', null, null, null, true, 'expresion'),
  P(true, 'd', 'r s', 'autocuidado outfit animo', 'calma', false, null),
  P(true, 'd', 'r', 'experimentar', 'musica videos calma', true, 'trato'),
  P(true, 'd', 'r a f s', 'experimentar outfit', 'rapida musica calma', true, 'arreglo expresion'),
  P(true, 'o', 's', 'expresion', 'musica', true, 'genero'),
  P(true, 'd', 'a s', 'animo', 'musica videos', true, 'expresion'),
  P(true, 'n', 'a', 'animo', 'musica calma', true, 'apariencia'),
  P(true, 'd', 's', 'outfit', null, false, null),
  P(true, 'o', 'r', 'verse outfit animo', 'rapida calma', true, 'expresion'),
  P(false, 'o', 'a s', 'animo ocasion', 'compania musica calma', true, 'expresion'),
  P(false, 'd', 'r s', 'expresion animo', 'calma musica', true, 'trato'),
  P(true, 'd', 'r a s', null, null, true, 'expresion'),
  P(false, 'o', 'r a s', 'ocasion', 'musica', true, 'estigma'),
  P(false, 'o', 'a', 'verse', 'musica', true, 'apariencia'),
  P(true, 'd', 's', 'animo experimentar verse', 'musica', true, 'expresion'),
  P(false, 'o', 's', 'outfit animo verse', 'rapida', true, 'arreglo'),
  P(true, 'd', 'r s', 'expresion animo', 'musica calma', true, 'expresion apariencia'),
  P(true, 'd', 'r s', 'basico', 'musica', false, null),
];

const QUESTIONS = [
  {
    id: 'freq', tab: 'Frecuencia', title: '¿Con qué frecuencia usan maquillaje?',
    note: 'Una respuesta por persona.',
    cats: { d: 'Diariamente o casi', o: 'Solo en ocasiones especiales', n: 'Casi nunca o nunca' },
    get: (r) => r.freq,
  },
  {
    id: 'learn', tab: 'Aprendizaje', title: '¿Cómo aprendieron a maquillarse?',
    note: 'Podían elegir varias opciones.',
    cats: { s: 'Por su cuenta (autodidacta)', r: 'Redes sociales', a: 'Amigos', f: 'Familiares' },
    get: (r) => r.learn,
  },
  {
    id: 'why', tab: 'Motivos', title: '¿Qué decide el look del día?',
    note: 'Respuestas abiertas agrupadas por tema; una persona puede aparecer en varios.',
    cats: {
      animo: 'Su estado de ánimo', outfit: 'El outfit o la ropa', experimentar: 'Experimentar, crear',
      verse: 'Verse bien o linda/o', expresion: 'Expresarse, sentirse “yo”', ocasion: 'Una ocasión (Halloween, salir)',
      basico: 'Siempre lo mismo o lo básico', autocuidado: 'Tiempo para sí misma/o',
    },
    get: (r) => r.why,
  },
  {
    id: 'feel', tab: 'Rutina', title: '¿Cómo es su rutina al maquillarse?',
    note: 'Respuestas abiertas agrupadas por tema; una persona puede aparecer en varios.',
    cats: {
      musica: 'Escuchan música o podcasts', calma: 'Se sienten en calma o bien', videos: 'Ven videos o series',
      rapida: 'Es rápida o automática', compania: 'Con amigas/os o familia',
    },
    get: (r) => r.feel,
  },
  {
    id: 'perc', tab: 'Percepción', title: '¿El maquillaje cambia cómo te perciben los demás?',
    note: 'Una respuesta por persona.',
    cats: { si: 'Sí', no: 'No' },
    get: (r) => (r.perc == null ? null : r.perc ? 'si' : 'no'),
  },
  {
    id: 'reason', tab: 'Por qué', title: 'Si cambia la percepción, ¿por qué?',
    note: 'Solo quienes respondieron “sí” y explicaron. Agrupado por tema; una persona puede aparecer en varios.',
    cats: {
      expresion: 'Comunica personalidad o ánimo', apariencia: 'Cambia la apariencia', arreglo: 'Te ven más arreglada/o',
      estigma: 'Estigma, estándares de belleza', trato: 'Cambia cómo te tratan', genero: 'Cambia cómo leen tu género',
      confianza: 'Cambia tu actitud o seguridad',
    },
    get: (r) => r.reason,
  },
];

const GROUPS = [
  { key: true, name: 'Comunidad alternativa', cls: 's1' },
  { key: false, name: 'Fuera de una comunidad alternativa', cls: 's2' },
];

// share of each group (among people who answered) that gave each answer
function summarise(q) {
  const counts = GROUPS.map(() => ({}));
  const totals = GROUPS.map(() => 0);
  RESPONSES.forEach((r) => {
    const v = q.get(r);
    if (v == null) return;
    const g = GROUPS.findIndex((x) => x.key === r.alt);
    totals[g]++;
    v.split(' ').forEach((c) => { counts[g][c] = (counts[g][c] || 0) + 1; });
  });
  const rows = Object.entries(q.cats).map(([code, label]) => ({
    label,
    vals: GROUPS.map((_, g) => {
      const n = counts[g][code] || 0;
      return { n, of: totals[g], pct: totals[g] ? (n / totals[g]) * 100 : 0 };
    }),
  }));
  // biggest overall first (single-choice questions keep their natural order)
  if (q.id !== 'freq' && q.id !== 'perc') {
    rows.sort((a, b) => (b.vals[0].n + b.vals[1].n) - (a.vals[0].n + a.vals[1].n));
  }
  return { rows, totals };
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pct = (v) => `${Math.round(v)}%`;

function barPath(x, y, w, h, r) {
  // flat at the baseline (left), rounded at the data end (right)
  if (w <= 0) return '';
  r = Math.min(r, w, h / 2);
  return `M${x},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h - r}Q${x + w},${y + h} ${x + w - r},${y + h}H${x}Z`;
}

export function mountSurvey({ chartEl, titleEl, subEl, tableWrap, toggle }) {
  let q = QUESTIONS[0];
  chartEl.classList.add('survey');

  // question tabs, above the chart
  const tabs = document.createElement('div');
  tabs.className = 'q-tabs';
  tabs.setAttribute('role', 'group');
  tabs.setAttribute('aria-label', 'Pregunta de la encuesta');
  tabs.innerHTML = QUESTIONS.map((x, i) =>
    `<button type="button" data-q="${x.id}" aria-pressed="${i === 0}">${x.tab}</button>`).join('');
  chartEl.parentElement.insertBefore(tabs, chartEl.parentElement.firstChild);

  const legend = document.createElement('div');
  legend.className = 'legend';
  chartEl.parentElement.insertBefore(legend, chartEl);

  const tooltip = document.createElement('div');
  tooltip.className = 'tooltip left';
  tooltip.setAttribute('role', 'status');

  const hideTip = () => { chartEl.classList.remove('hovering'); tooltip.classList.remove('show'); };
  addEventListener('keydown', (e) => { if (e.key === 'Escape') hideTip(); });

  function draw() {
    const { rows, totals } = summarise(q);
    titleEl.firstChild.textContent = q.title;
    subEl.textContent = `Encuesta propia, ${RESPONSES.length} personas · % de cada grupo que respondió. ${q.note}`;
    legend.innerHTML = GROUPS.map((g, i) =>
      `<span><i class="sw ${g.cls}" aria-hidden="true"></i>${g.name} <span class="n">(n = ${totals[i]})</span></span>`).join('');

    const W = Math.max(280, chartEl.clientWidth);
    const m = { top: 6, right: 44, bottom: 24, left: 0 };
    const labelH = 20, barH = 11, gap = 2, rowGap = 16;
    const rowH = labelH + barH * 2 + gap + rowGap;
    const H = m.top + rows.length * rowH - rowGap + 10 + m.bottom;
    const iw = W - m.left - m.right;
    const x = (v) => m.left + (v / 100) * iw;
    const plotBottom = H - m.bottom;

    let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(q.title)}. Barras horizontales: porcentaje de cada grupo por respuesta. Usa el botón de tabla para ver los valores.">`;
    [0, 25, 50, 75, 100].forEach((v) => {
      s += `<line class="${v ? 'gridline' : 'baseline'}" x1="${x(v)}" x2="${x(v)}" y1="${m.top}" y2="${plotBottom}"/>`;
      s += `<text class="tick" x="${x(v)}" y="${H - 6}" text-anchor="${v === 0 ? 'start' : v === 100 ? 'end' : 'middle'}">${v}%</text>`;
    });
    rows.forEach((row, i) => {
      const y0 = m.top + i * rowH;
      s += `<text class="cat" x="${m.left}" y="${y0 + 13}">${esc(row.label)}</text>`;
      row.vals.forEach((v, g) => {
        const by = y0 + labelH + g * (barH + gap);
        s += `<path class="bar ${GROUPS[g].cls}" data-i="${i}" d="${barPath(x(0), by, x(v.pct) - x(0), barH, 4)}"/>`;
        s += `<text class="val" x="${x(v.pct) + 6}" y="${by + barH - 1.5}">${pct(v.pct)}</text>`;
      });
      s += `<rect class="hit" data-i="${i}" x="0" y="${y0}" width="${W}" height="${rowH - rowGap / 2}"/>`;
    });
    s += '</svg>';
    chartEl.innerHTML = s;
    chartEl.appendChild(tooltip);

    const bars = chartEl.querySelectorAll('.bar');
    chartEl.querySelectorAll('.hit').forEach((hit) => {
      const i = +hit.dataset.i;
      hit.addEventListener('pointerenter', () => {
        chartEl.classList.add('hovering');
        bars.forEach((b) => b.classList.toggle('on', +b.dataset.i === i));
        const row = rows[i];
        tooltip.innerHTML = `<span class="k">${esc(row.label)}</span>` + row.vals.map((v, g) =>
          `<span class="tt-row"><i class="sw ${GROUPS[g].cls}" aria-hidden="true"></i>${GROUPS[g].name}: <b>${pct(v.pct)}</b> <span class="n">(${v.n} de ${v.of})</span></span>`).join('');
        const scale = chartEl.clientWidth / W;
        const right = Math.max(x(row.vals[0].pct), x(row.vals[1].pct));
        tooltip.style.left = `${Math.min(right + 40, W * 0.45) * scale}px`;
        tooltip.style.top = `${(m.top + i * rowH + labelH) * scale}px`;
        tooltip.classList.add('show');
      });
      hit.addEventListener('pointerleave', hideTip);
    });

    tableWrap.innerHTML = `<table class="data-table survey-table"><caption class="sr-only">${esc(q.title)}</caption><thead><tr><th scope="col">respuesta</th>${
      GROUPS.map((g, i) => `<th scope="col">${g.name} (n = ${totals[i]})</th>`).join('')
    }</tr></thead><tbody>${
      rows.map((r) => `<tr><td>${esc(r.label)}</td>${r.vals.map((v) => `<td>${pct(v.pct)} · ${v.n}</td>`).join('')}</tr>`).join('')
    }</tbody></table>`;
  }

  tabs.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-q]');
    if (!b) return;
    q = QUESTIONS.find((x) => x.id === b.dataset.q);
    tabs.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    hideTip();
    draw();
  });

  toggle.addEventListener('click', () => {
    const showTable = tableWrap.hidden;
    tableWrap.hidden = !showTable;
    chartEl.hidden = showTable;
    legend.hidden = showTable;
    toggle.textContent = showTable ? 'Ver como gráfica' : 'Ver como tabla';
    toggle.setAttribute('aria-expanded', String(showTable));
  });

  draw();
  let rt;
  addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(draw, 120); });
}
