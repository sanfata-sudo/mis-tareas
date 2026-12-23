'use strict';
/* ===== Panel e informes + Calendario ===== */
const DASH_W = () => [['kpi', 'Indicadores'], ['state', 'Estado (rosco)'], ['groups', 'Resumen por grupo (barras + tabla)'], ['time', 'Duración (días)'], ['weeks', 'Creadas vs completadas por semana'], ['upcoming', 'Próximos vencimientos'], ...(cloud.on ? [['people', 'Carga por persona']] : []), ['tasks', 'Tabla de tareas']];
function dashCfg() {
  const d = S.settings.dash ||= {};
  d.title ??= 'Informe de tareas'; d.notes ??= ''; d.group ??= 'tag'; d.maxRows ??= 100; d.off ??= [];
  d.filters ??= { list: '', tag: '', person: '', period: 'all', status: '' }; d.filters.dateBy ??= 'due'; d.filters.grp ??= ''; d.filters.q ??= ''; d.filters.from ??= ''; d.filters.to ??= '';
  const ids = DASH_W().map(w => w[0]); d.order = [...(d.order || []).filter(i => ids.includes(i)), ...ids.filter(i => !(d.order || []).includes(i))];
  return d;
}
const ST = { done: ['Completadas', 'var(--viz-done)'], doing: ['En curso', 'var(--viz-doing)'], wait: ['En espera', 'var(--viz-wait)'], todo: ['Sin empezar', 'var(--viz-todo)'], late: ['Atrasadas', 'var(--viz-late)'] };
const ST_ICON = { done: '✓', doing: '◐', wait: '⏸', todo: '○', late: '!' };
function statusOf(t) { if (t.done) return 'done'; if (t.wait) return 'wait'; if (t.due && t.due < today()) return 'late'; if (prog(t).pct > 0 || (t.start && t.start <= today())) return 'doing'; return 'todo'; }
// Grupo de la lista de una tarea (o vacío si la lista no está en ningún grupo).
const grpName = t => groups().find(g => g.id === lgOf(t.listId))?.name || '';
const DATE_BY = [['due', 'Vencimiento'], ['start', 'Inicio'], ['created', 'Creación'], ['completedAt', 'Completada']];
const dateOf = (t, by) => by === 'due' || by === 'start' ? t[by] || '' : t[by] ? ymd(new Date(t[by])) : '';
function dashTasks() {
  const f = dashCfg().filters; let ts = S.tasks;
  if (f.list) ts = ts.filter(t => t.listId === f.list);
  if (f.grp) ts = ts.filter(t => (lgOf(t.listId) && groups().some(g => g.id === lgOf(t.listId)) ? lgOf(t.listId) : 'none') === f.grp);
  if (f.q) { const q = f.q.toLowerCase(); ts = ts.filter(t => (t.title + ' ' + t.note + ' ' + t.steps.map(s => s.t).join(' ')).toLowerCase().includes(q)); }
  if (f.tag) ts = ts.filter(t => t.tags.includes(f.tag));
  if (f.person) ts = ts.filter(t => t.assignees.some(a => a.email === f.person));
  if (f.period !== 'all') { const lim = Date.now() - f.period * 864e5; ts = ts.filter(t => t.created >= lim || (t.completedAt || 0) >= lim); }
  if (f.status) ts = ts.filter(t => statusOf(t) === f.status);
  if (f.from || f.to) ts = ts.filter(t => { const v = dateOf(t, f.dateBy); return v && (!f.from || v >= f.from) && (!f.to || v <= f.to); });
  return ts;
}
const dd = n => n ? `${n} d` : '–';
function groupRows(ts, by) {
  const map = new Map(), add = (k, t) => { if (!map.has(k)) map.set(k, []); map.get(k).push(t); };
  ts.forEach(t => {
    if (by === 'tag') (t.tags.length ? t.tags : ['(sin temática)']).forEach(k => add(k, t));
    else if (by === 'list') add(L(t.listId)?.name || '?', t);
    else if (by === 'grp') add(grpName(t) || '(sin grupo)', t);
    else if (by === 'person') (t.assignees.length ? t.assignees.map(a => nameOf(a.email)) : ['(sin asignar)']).forEach(k => add(k, t));
    else add(t.important ? 'Importantes' : 'Normales', t);
  });
  return [...map.entries()].map(([name, a]) => {
    const c = { done: 0, doing: 0, todo: 0, late: 0, wait: 0 }; a.forEach(t => c[statusOf(t)]++);
    return { name, n: a.length, ...c, time: a.reduce((x, t) => x + days(t), 0), pct: Math.round(a.reduce((x, t) => x + prog(t).pct, 0) / a.length) };
  }).sort((x, y) => y.n - x.n);
}
const legend = keys => `<div class="lg">${keys.map(k => `<span><i style="background:${ST[k][1]}"></i>${ST[k][0]}</span>`).join('')}</div>`;
function donut(c, total) {
  let off = 25; const keys = Object.keys(ST), live = keys.filter(k => c[k] > 0).length;
  const arcs = keys.filter(k => c[k]).map(k => { const p = c[k] / total * 100, len = Math.max(0, p - (live > 1 ? 1 : 0)), a = `<circle r="15.9155" cx="21" cy="21" fill="none" stroke="${ST[k][1]}" stroke-width="5" stroke-dasharray="${len} ${100 - len}" stroke-dashoffset="${off}"><title>${ST[k][0]}: ${c[k]}</title></circle>`; off -= p; return a; }).join('');
  return `<svg viewBox="0 0 42 42" class="donut" role="img" aria-label="Estado de las tareas"><circle r="15.9155" cx="21" cy="21" fill="none" stroke="var(--line)" stroke-width="5"/>${arcs}<text x="21" y="22.5" text-anchor="middle" class="dn">${total}</text><text x="21" y="27" text-anchor="middle" class="ds">tareas</text></svg>`;
}
function stackBar(r) {
  return `<div class="hb"><div class="hl" title="${esc(r.name)}">${esc(r.name)}</div><div class="ht">${Object.keys(ST).filter(k => r[k]).map(k => `<i style="flex:${r[k]};background:${ST[k][1]}" title="${ST[k][0]}: ${r[k]}"></i>`).join('')}</div><div class="hv">${r.n}</div></div>`;
}
function columns(labels, series, opt = {}) {
  const W = 560, H = 190, L0 = 26, B = 24, T0 = 14, n = labels.length, max = Math.max(1, ...series.flatMap(s => s.v)), ticks = [0, Math.ceil(max / 2), max].filter((v, i, a) => a.indexOf(v) === i);
  const bw = Math.min(16, (W - L0) / n / (series.length + 1)), gw = (W - L0) / n, y = v => H - B - (H - B - T0) * v / max;
  let g = ticks.map(v => `<line x1="${L0}" x2="${W}" y1="${y(v)}" y2="${y(v)}" class="gl"/><text x="${L0 - 4}" y="${y(v) + 3}" text-anchor="end" class="ax">${v}</text>`).join('');
  labels.forEach((lb, i) => {
    const cx = L0 + gw * i + gw / 2, x0 = cx - bw * series.length / 2;
    g += `<text x="${cx}" y="${H - 8}" text-anchor="middle" class="ax">${esc(lb)}</text>`;
    series.forEach((s, k) => { const v = s.v[i], h = Math.max(0, H - B - y(v)), col = (opt.colors && opt.colors[i]) || s.c;
      if (v) g += `<path d="M${x0 + k * bw} ${H - B}v${-Math.max(0, h - 4)}q0 -4 4 -4h${bw - 8}q4 0 4 4v${Math.max(0, h - 4)}z" fill="${col}"><title>${esc(lb)} · ${esc(s.n)}: ${v}</title></path><text x="${x0 + k * bw + bw / 2}" y="${y(v) - 3}" text-anchor="middle" class="val">${v}</text>`; });
  });
  return `<svg viewBox="0 0 ${W} ${H}" class="cols" role="img" aria-label="${esc(opt.label || '')}">${g}</svg>`;
}
function wk(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - (x.getDay() + 6) % 7); return x; }
const card = (title, body, cls = '') => `<section class="dcard ${cls}"><h3>${title}</h3>${body}</section>`;

const WIDGETS = {
  kpi(ts) {
    const c = { done: 0, doing: 0, todo: 0, late: 0, wait: 0 }; ts.forEach(t => c[statusOf(t)]++);
    const hoy = ts.filter(t => !t.done && t.due === today()).length, pct = ts.length ? Math.round(ts.reduce((a, t) => a + prog(t).pct, 0) / ts.length) : 0, tm = ts.reduce((a, t) => a + days(t), 0);
    const k = (v, l, cls = '') => `<div class="kpi ${cls}"><b>${v}</b><span>${l}</span></div>`;
    return `<section class="dcard wide"><div class="kpis">${k(ts.length, 'Tareas')}${k(c.done, 'Completadas', 'ok')}${k(c.doing + c.todo + c.wait, 'Pendientes')}${k(c.wait, 'En espera')}${k(c.late, 'Atrasadas', c.late ? 'bad' : '')}${k(hoy, 'Vencen hoy')}${k(dd(tm), 'Días planificados')}</div><div class="gp"><span>Progreso global</span><b>${pct}%</b></div>${bar(pct, 'big')}</section>`;
  },
  state(ts) {
    const c = { done: 0, doing: 0, todo: 0, late: 0, wait: 0 }; ts.forEach(t => c[statusOf(t)]++);
    if (!ts.length) return card('Estado de las tareas', '<p class="hint">Sin tareas con estos filtros.</p>');
    return card('Estado de las tareas', `<div class="dn-wrap">${donut(c, ts.length)}<ul class="dl">${Object.keys(ST).map(k => `<li><i style="background:${ST[k][1]}"></i><span>${ST_ICON[k]} ${ST[k][0]}</span><b>${c[k]}</b><em>${Math.round(c[k] / ts.length * 100)}%</em></li>`).join('')}</ul></div>`);
  },
  groups(ts) {
    const d = dashCfg(), rows = groupRows(ts, d.group), lbl = { tag: 'temática', list: 'lista', grp: 'grupo', person: 'persona', prio: 'prioridad' }[d.group];
    const note = d.group === 'tag' || d.group === 'person' ? '<p class="hint">Una tarea con varias ' + (d.group === 'tag' ? 'temáticas' : 'personas') + ' cuenta en cada una.</p>' : '';
    return card(`Resumen por ${lbl}`, `${legend(Object.keys(ST))}${rows.map(stackBar).join('') || '<p class="hint">Sin datos.</p>'}${note}
      <details open><summary>Tabla</summary><div class="tw"><table><thead><tr><th>${lbl[0].toUpperCase() + lbl.slice(1)}</th><th>Total</th><th>Completadas</th><th>En curso</th><th>En espera</th><th>Sin empezar</th><th>Atrasadas</th><th>Días</th><th>Progreso</th></tr></thead><tbody>${rows.map(r => `<tr><td>${esc(r.name)}</td><td>${r.n}</td><td>${r.done}</td><td>${r.doing}</td><td>${r.wait}</td><td>${r.todo}</td><td class="${r.late ? 'over' : ''}">${r.late}</td><td>${dd(r.time)}</td><td class="pc">${bar(r.pct)}<span>${r.pct}%</span></td></tr>`).join('')}</tbody></table></div></details>`, 'wide');
  },
  time(ts) {
    const d = dashCfg(), rows = groupRows(ts, d.group).filter(r => r.time > 0).sort((a, b) => b.time - a.time), mx = Math.max(1, ...rows.map(r => r.time));
    return card('Duración (días)', `<p class="hint">Suma de días entre inicio y fin de cada tarea: ${dd(rows.reduce((a, r) => a + r.time, 0))}</p>${rows.length ? rows.map(r => `<div class="hb"><div class="hl" title="${esc(r.name)}">${esc(r.name)}</div><div class="ht one"><i style="flex:none;width:${r.time / mx * 100}%;background:var(--viz-s1)" title="${dd(r.time)}"></i></div><div class="hv wide">${dd(r.time)}</div></div>`).join('') : '<p class="hint">Aún no hay tareas con inicio y fin: pon una fecha de inicio en la tarea.</p>'}`);
  },
  weeks(ts) {
    const labels = [], cr = [], co = [], w0 = wk(new Date());
    for (let i = 7; i >= 0; i--) { const a = new Date(w0); a.setDate(a.getDate() - 7 * i); const b = new Date(a); b.setDate(b.getDate() + 7); labels.push(a.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })); cr.push(ts.filter(t => t.created >= a && t.created < b).length); co.push(ts.filter(t => t.completedAt >= a && t.completedAt < b).length); }
    return card('Creadas vs completadas por semana', `<div class="lg"><span><i style="background:var(--viz-s1)"></i>Creadas</span><span><i style="background:var(--viz-s2)"></i>Completadas</span></div>${columns(labels, [{ n: 'Creadas', v: cr, c: 'var(--viz-s1)' }, { n: 'Completadas', v: co, c: 'var(--viz-s2)' }], { label: 'Tareas creadas y completadas por semana' })}`, 'wide');
  },
  upcoming(ts) {
    const pend = ts.filter(t => !t.done && t.due), labels = ['Atras.'], v = [pend.filter(t => t.due < today()).length], cols = ['var(--viz-late)'];
    for (let i = 0; i < 14; i++) { const d = addDays(today(), i); labels.push(i === 0 ? 'Hoy' : parseD(d).toLocaleDateString('es-ES', { day: 'numeric', month: 'numeric' })); v.push(pend.filter(t => t.due === d).length); cols.push('var(--viz-s1)'); }
    return card('Próximos vencimientos (14 días)', columns(labels, [{ n: 'Tareas', v, c: 'var(--viz-s1)' }], { colors: cols, label: 'Tareas que vencen cada día' }), 'wide');
  },
  people(ts) {
    const rows = groupRows(ts.filter(t => t.assignees.length), 'person');
    return card('Carga por persona', `${legend(Object.keys(ST))}${rows.map(stackBar).join('') || '<p class="hint">Aún no hay tareas asignadas.</p>'}`);
  },
  tasks(ts) {
    const rows = [...ts].sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'));
    const gs = [...new Set(rows.map(grpName))].sort(), ls = [...new Set(rows.map(t => t.listId))].map(L).filter(Boolean), tg = [...new Set(rows.flatMap(t => t.tags))].sort();
    const o = (id, first, opts) => `<select id="${id}"><option value="">${first}</option>${opts.map(([v, n]) => `<option value="${esc(v)}">${esc(n)}</option>`).join('')}</select>`;
    const fbar = `<div class="dfbar sflt noprint"><label>Buscar<input id="tfQ" placeholder="tarea, paso, nota…"></label><label>Grupo${o('tfG', 'Todos', gs.map(g => [g || '-', g || '(sin grupo)']))}</label><label>Lista${o('tfL', 'Todas', ls.map(l => [l.id, l.name]))}</label><label>Estado${o('tfS', 'Todos', Object.entries(ST).map(([k, v]) => [k, v[0]]))}</label>${tg.length ? `<label>Temática${o('tfT', 'Todas', tg.map(g => [g, g]))}</label>` : ''}</div>`;
    return card(`Tareas (<span id="tfN">${ts.length}</span>)`, `${fbar}<div class="tw"><table class="tt"><thead><tr><th>Tarea</th><th>Grupo</th><th>Lista</th><th>Temáticas</th>${cloud.on ? '<th>Responsables</th>' : ''}<th>Estado</th><th>Vence</th><th>Progreso</th><th>Días</th></tr></thead><tbody>${rows.map(t => { const s = statusOf(t); return `<tr data-act="dash" data-do="open" data-id="${t.id}" data-g="${esc(grpName(t) || '-')}" data-l="${t.listId}" data-s="${s}" data-tg="${esc('|' + t.tags.join('|') + '|')}" data-txt="${esc((t.title + ' ' + t.note + ' ' + t.steps.map(x => x.t).join(' ')).toLowerCase())}"><td>${esc(t.title)}</td><td>${esc(grpName(t) || '–')}</td><td>${esc(L(t.listId)?.name || '')}</td><td>${t.tags.map(g => `<span class="tg" style="--tc:${tagColor(g)}">${esc(g)}</span>`).join(' ')}</td>${cloud.on ? `<td>${t.assignees.map(a => esc(nameOf(a.email)) + (a.email === t.coordinator ? '★' : '')).join(', ')}</td>` : ''}<td><span class="stb" style="--sc:${ST[s][1]}">${ST_ICON[s]} ${ST[s][0]}</span></td><td>${t.due ? fmtDate(t.due) : '–'}</td><td class="pc">${bar(prog(t).pct)}<span>${prog(t).pct}%</span></td><td>${dd(days(t))}</td></tr>`; }).join('')}</tbody></table></div>`, 'wide');
  },
};

function renderDash(m) {
  m.dataset.bg = 'none';
  const d = dashCfg(), ts = dashTasks(), f = d.filters, W = DASH_W(), open = ui.dashCfg;
  const sel = (key, val, opts) => `<select data-dc="${key}">${opts.map(o => `<option value="${esc(o[0])}" ${String(val) === String(o[0]) ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select>`;
  const cfg = open ? `<div class="dashcfg noprint">
    <div class="cfgrid">
      <label>Título del informe<input data-dc="title" value="${esc(d.title)}"></label>
      <label>Lista${sel('f.list', f.list, [['', 'Todas'], ...S.lists.map(l => [l.id, l.name])])}</label>
      <label>Temática${sel('f.tag', f.tag, [['', 'Todas'], ...allTags().map(g => [g, g])])}</label>
      ${cloud.on ? `<label>Persona${sel('f.person', f.person, [['', 'Todas'], ...[...new Set(S.lists.flatMap(l => (l.members || []).map(x => x.email)))].map(e => [e, nameOf(e)])])}</label>` : ''}
      <label>Periodo${sel('f.period', f.period, [['all', 'Todo'], ['7', 'Últimos 7 días'], ['30', 'Últimos 30 días'], ['90', 'Últimos 90 días'], ['365', 'Último año']])}</label>
      <label>Estado${sel('f.status', f.status, [['', 'Todos'], ...Object.entries(ST).map(([k, v]) => [k, v[0]])])}</label>
      <label>Agrupar por${sel('group', d.group, [['tag', 'Temática'], ['list', 'Lista'], ['grp', 'Grupo'], ...(cloud.on ? [['person', 'Persona']] : []), ['prio', 'Prioridad']])}</label>
      <label>Filas de la tabla${sel('maxRows', d.maxRows, [[25, '25'], [50, '50'], [100, '100'], [500, '500']])}</label>
    </div>
    <label class="full">Notas / conclusiones (salen en el informe)<textarea data-dcn="notes" rows="3">${esc(d.notes)}</textarea></label>
    <div class="cfgw"><b>Bloques</b>${d.order.map((id, i) => `<div class="wrow"><label><input type="checkbox" data-act="dash" data-do="wtoggle" data-id="${id}" ${d.off.includes(id) ? '' : 'checked'}> ${esc(W.find(w => w[0] === id)[1])}</label><button class="x" data-act="dash" data-do="wup" data-i="${i}">▲</button><button class="x" data-act="dash" data-do="wdown" data-i="${i}">▼</button></div>`).join('')}</div>
    <div class="cfgw"><b>Colores de temáticas</b>${allTags().map(g => `<label class="tcol"><input type="color" data-tc="${esc(g)}" value="${tagColor(g)}"> ${esc(g)}</label>`).join('') || '<span class="hint"> Aún no hay temáticas.</span>'}</div>
    <div class="dlgBtns left"><button data-act="dash" data-do="reset">Restablecer</button></div></div>` : '';
  const flt = [f.grp && 'Grupo: ' + (f.grp === 'none' ? '(sin grupo)' : groups().find(g => g.id === f.grp)?.name || ''), f.q && `Texto: «${f.q}»`, f.list && 'Lista: ' + (L(f.list)?.name || ''), f.tag && 'Temática: ' + f.tag, f.person && 'Persona: ' + nameOf(f.person), f.period !== 'all' && 'Últimos ' + f.period + ' días', f.status && ST[f.status][0], (f.from || f.to) && `${DATE_BY.find(x => x[0] === f.dateBy)[1]}: ${f.from ? fmtDate(f.from) : '…'} – ${f.to ? fmtDate(f.to) : '…'}`].filter(Boolean).join(' · ');
  const fl = f.grp && f.grp !== 'none' ? S.lists.filter(l => lgOf(l.id) === f.grp) : f.grp === 'none' ? S.lists.filter(l => !groups().some(g => g.id === lgOf(l.id))) : S.lists;
  const qbar = `<div class="dfbar noprint"><label>Buscar<input data-dc="f.q" value="${esc(f.q)}" placeholder="texto y Enter"></label><label>Grupo${sel('f.grp', f.grp, [['', 'Todos'], ...groups().map(g => [g.id, g.name]), ['none', '(sin grupo)']])}</label><label>Lista${sel('f.list', f.list, [['', 'Todas'], ...fl.map(l => [l.id, l.name])])}</label><label>Estado${sel('f.status', f.status, [['', 'Todos'], ...Object.entries(ST).map(([k, v]) => [k, v[0]])])}</label><label>Temática${sel('f.tag', f.tag, [['', 'Todas'], ...allTags().map(g => [g, g])])}</label><label>Fecha de${sel('f.dateBy', f.dateBy, DATE_BY)}</label><label>Desde<input type="date" data-dc="f.from" value="${esc(f.from)}"></label><label>Hasta<input type="date" data-dc="f.to" value="${esc(f.to)}"></label>${f.tag || f.from || f.to || f.grp || f.list || f.status || f.q ? '<button class="pill" data-act="dash" data-do="fclr">✕ Quitar filtros</button>' : ''}<span class="hint">${ts.length} tareas</span></div>`;
  const body = d.order.filter(id => !d.off.includes(id)).map(id => WIDGETS[id](ts)).join('');
  m.innerHTML = `<div class="mhead noprint"><button class="burger" data-act="burger">☰</button><h1>📊 Panel e informes</h1><div class="tools"><button data-act="dash" data-do="cfg">⚙ Personalizar</button><button data-act="dash" data-do="print">🖨 PDF</button><button data-act="dash" data-do="csv">⬇ CSV</button><button data-act="dash" data-do="copy">📋 Resumen</button></div></div>
    <div class="scroll dash" id="scroll">${cfg}${qbar}<div class="rephead"><h2>${esc(d.title)}</h2><div class="hint">${new Date().toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })}${flt ? ' · ' + esc(flt) : ''}</div>${d.notes ? `<p class="repnotes">${esc(d.notes).replace(/\n/g, '<br>')}</p>` : ''}</div>
    <div class="dgrid">${body}</div></div>`;
  taskTableFlt(m);
}
// Filtro de la tabla «Tareas» del panel: oculta filas sin volver a pintar; muestra como mucho «Filas de la tabla».
function taskTableFlt(m) {
  if (!$('#tfQ')) return; const f = ui.tf ||= { q: '', g: '', l: '', s: '', t: '' }, max = dashCfg().maxRows, ids = { q: 'tfQ', g: 'tfG', l: 'tfL', s: 'tfS', t: 'tfT' };
  Object.entries(ids).forEach(([k, id]) => { const el = $('#' + id); if (!el) return; el.value = f[k]; if (el.value !== f[k]) f[k] = ''; el[el.tagName === 'INPUT' ? 'oninput' : 'onchange'] = e => { f[k] = e.target.value; apply(); }; });
  function apply() { let n = 0, shown = 0; m.querySelectorAll('.tt tr[data-s]').forEach(tr => { const d = tr.dataset, ok = (!f.q || d.txt.includes(f.q.toLowerCase())) && (!f.g || d.g === f.g) && (!f.l || d.l === f.l) && (!f.s || d.s === f.s) && (!f.t || d.tg.includes('|' + f.t + '|')); n += ok; const vis = ok && shown < max; shown += vis; tr.style.display = vis ? '' : 'none'; }); $('#tfN').textContent = n > max ? `${max} de ${n}` : n; }
  apply();
}
function summaryText() {
  const ts = dashTasks(), d = dashCfg(), c = { done: 0, doing: 0, todo: 0, late: 0, wait: 0 }; ts.forEach(t => c[statusOf(t)]++);
  const lines = [`${d.title} — ${new Date().toLocaleDateString('es-ES')}`, `Tareas: ${ts.length} · Completadas: ${c.done} · En curso: ${c.doing} · En espera: ${c.wait} · Sin empezar: ${c.todo} · Atrasadas: ${c.late}`, `Días planificados: ${dd(ts.reduce((a, t) => a + days(t), 0))}`, ''];
  groupRows(ts, d.group).forEach(r => lines.push(`• ${r.name}: ${r.done}/${r.n} completadas (${r.pct}%)${r.late ? `, ${r.late} atrasadas` : ''}`));
  const late = ts.filter(t => statusOf(t) === 'late'); if (late.length) { lines.push('', 'Atrasadas:'); late.forEach(t => lines.push(`- ${t.title} (venció ${fmtDate(t.due)})`)); }
  const wt = ts.filter(t => statusOf(t) === 'wait'); if (wt.length) { lines.push('', 'En espera:'); wt.forEach(t => lines.push(`- ${t.title} (espera: ${t.wait}${t.waitSince ? ', desde ' + fmtDate(t.waitSince) : ''})`)); }
  if (d.notes) lines.push('', d.notes); return lines.join('\n');
}
function csvExport() {
  const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"', rows = [['Tarea', 'Grupo', 'Lista', 'Temáticas', 'Responsables', 'Coordinación', 'Estado', 'Vence', 'Hora', 'Progreso %', 'Inicio', 'Días', 'Creada', 'Completada']];
  dashTasks().forEach(t => rows.push([t.title, grpName(t), L(t.listId)?.name, t.tags.join(', '), t.assignees.map(a => a.email).join(', '), t.coordinator, ST[statusOf(t)][0], t.due, t.time, prog(t).pct, t.start, days(t) || '', new Date(t.created).toLocaleDateString('es-ES'), t.completedAt ? new Date(t.completedAt).toLocaleDateString('es-ES') : '']));
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.map(r => r.map(q).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' })); a.download = `informe-tareas-${today()}.csv`; a.click();
}
function dashAction(b) {
  const d = dashCfg(), a = b.dataset.do;
  if (a === 'cfg') { ui.dashCfg = !ui.dashCfg; renderMain(); }
  else if (a === 'print') window.print();
  else if (a === 'csv') csvExport();
  else if (a === 'copy') navigator.clipboard.writeText(summaryText()).then(() => toast('Resumen copiado: pégalo donde quieras'), () => toast('No se pudo copiar'));
  else if (a === 'open') { ui.sel = b.dataset.id; renderDetail(); }
  else if (a === 'wtoggle') { const id = b.dataset.id; d.off = d.off.includes(id) ? d.off.filter(x => x !== id) : [...d.off, id]; save(); renderMain(); }
  else if (a === 'wup' || a === 'wdown') { const i = +b.dataset.i, j = a === 'wup' ? i - 1 : i + 1; if (j >= 0 && j < d.order.length) { [d.order[i], d.order[j]] = [d.order[j], d.order[i]]; save(); renderMain(); } }
  else if (a === 'fclr') { Object.assign(dashCfg().filters, { tag: '', from: '', to: '', grp: '', list: '', status: '', q: '' }); save(); renderMain(); }
  else if (a === 'reset') { if (confirm('¿Restablecer el panel?')) { S.settings.dash = null; save(); renderMain(); } }
}
document.addEventListener('change', e => {
  const k = e.target.dataset?.dc, tc = e.target.dataset?.tc;
  if (tc) { S.settings.tagColors[tc] = e.target.value; save(); renderMain(); return; }
  if (!k) return; const d = dashCfg();
  if (k.startsWith('f.')) d.filters[k.slice(2)] = e.target.value; if (k === 'f.grp') d.filters.list = ''; else d[k] = k === 'maxRows' ? +e.target.value : e.target.value;
  save(); renderMain();
});
document.addEventListener('input', e => { if (e.target.dataset?.dcn) { dashCfg()[e.target.dataset.dcn] = e.target.value; save(); } });

/* ===== Calendario ===== */
// Calendario con vista Mes / Semana / Día (la vista elegida se recuerda en este equipo).
function renderCal(m) {
  m.dataset.bg = 'none'; m.style.background = '';
  const view = ui.calView ||= localStorage.getItem('todo.calView') || 'month';
  ui.calSel ||= today(); ui.calMonth = ui.calSel.slice(0, 7); if (!ui.newDue) ui.newDue = ui.calSel;
  const by = {}; S.tasks.filter(t => t.due && (ui.calDone || !t.done)).forEach(t => (by[t.due] ||= []).push(t));
  const sortT = a => [...a].sort((p, q) => (p.time || '99').localeCompare(q.time || '99'));
  const ln = t => L(t.listId)?.name || '';
  const chip = (t, full) => `<div class="cchip ${t.done ? 'dn' : ''} ${full ? 'full' : ''}" draggable="true" data-id="${t.id}" data-act="dash" data-do="open" style="--sc:${ST[statusOf(t)][1]}" title="${esc(t.title)} · ${esc(ln(t))}">${t.time ? `<b>${t.time}</b> ` : ''}${esc(t.title)}${full ? `<small>${esc(ln(t))}</small>` : ''}</div>`;
  const evc = (e, full) => `<a class="cchip gev ${full ? 'full' : ''}" href="${esc(e.link)}" target="_blank" rel="noopener" data-act="noop" style="--sc:${esc(e.color)}" title="${esc(e.title)} · ${esc(e.cal)}">${e.time ? `<b>${e.time}</b> ` : ''}${esc(e.title)}${full ? `<small>${esc(e.cal)}</small>` : ''}</a>`;
  const HH = 48, hm = s => { const [h, mi] = s.split(':').map(Number); return h * 60 + mi; };
  const lum = c => { const h = /^#([0-9a-f]{6})$/i.exec(c || ''); if (!h) return 0; const n = parseInt(h[1], 16); return (n >> 16) * .299 + ((n >> 8) & 255) * .587 + (n & 255) * .114; };
  const place = evs => {
    evs.sort((a, b) => a.s - b.s || b.e - a.e); let cl = [], cend = 0;
    const flush = () => { const ends = []; cl.forEach(v => { let c = ends.findIndex(x => x <= v.s); if (c < 0) { c = ends.length; ends.push(0); } ends[c] = v.e; v.c = c; }); cl.forEach(v => { v.n = ends.length; }); cl = []; };
    evs.forEach(v => { if (cl.length && v.s >= cend) { flush(); cend = 0; } cl.push(v); cend = Math.max(cend, v.e); }); flush(); return evs;
  };
  const nowD = new Date(), nowM = nowD.getHours() * 60 + nowD.getMinutes();
  const tgrid = days => {
    const pos = v => `top:${v.s * HH / 60}px;height:${(v.e - v.s) * HH / 60 - 2}px;left:calc(${v.c / v.n * 100}% + 1px);width:calc(${100 / v.n}% - 3px)`;
    const hd = days.map(ds => { const dt = parseD(ds); return `<div class="tg-dh ${ds === today() ? 'tod' : ''} ${ds === ui.calSel ? 'sel' : ''}" data-day="${ds}" data-act="calDay"><span>${dt.toLocaleDateString('es-ES', { weekday: 'short' }).replace('.', '')}</span><b data-act="calOpenDay" data-day="${ds}">${dt.getDate()}</b></div>`; }).join('');
    const isAll = e => e.allDay || !e.t0;
    const ad = days.map(ds => `<div class="tg-ad ${ds === today() ? 'tod' : ''}" data-day="${ds}" data-act="calDay">${sortT((by[ds] || []).filter(t => !t.time)).map(t => chip(t)).join('')}${(window.gevFor?.(ds) || []).filter(isAll).map(e => evc(e)).join('')}</div>`).join('');
    const cols = days.map(ds => {
      const evs = [];
      (by[ds] || []).filter(t => t.time).forEach(t => { const s = hm(t.time); evs.push({ s, e: Math.min(1440, s + 60), t }); });
      (window.gevFor?.(ds) || []).filter(e => !isAll(e)).forEach(e => { const s = hm(e.t0), en = e.t1 ? hm(e.t1) : 1440; if (en > s) evs.push({ s, e: Math.min(1440, Math.max(en, s + 30)), g: e }); });
      const html = place(evs).map(v => v.t
        ? `<div class="tgev ${v.t.done ? 'dn' : ''}" draggable="true" data-id="${v.t.id}" data-act="dash" data-do="open" style="${pos(v)};--sc:${ST[statusOf(v.t)][1]}" title="${esc(v.t.title)} · ${esc(ln(v.t))}"><b>${v.t.time}</b> ${esc(v.t.title)}<small>${esc(ln(v.t))}</small></div>`
        : `<a class="tgev gev ${lum(v.g.color) > 170 ? 'lt' : ''}" href="${esc(v.g.link)}" target="_blank" rel="noopener" data-act="noop" style="${pos(v)};--sc:${esc(v.g.color)}" title="${esc(v.g.title)} · ${esc(v.g.cal)}"><b>${v.g.t0}${v.g.t1 ? '–' + v.g.t1 : ''}</b> ${esc(v.g.title)}<small>${esc(v.g.cal)}</small></a>`).join('');
      return `<div class="tg-col ${ds === today() ? 'tod' : ''}" data-day="${ds}" data-act="calDay">${html}${ds === today() ? `<div class="tg-now" style="top:${nowM * HH / 60}px"></div>` : ''}</div>`;
    }).join('');
    const hours = [...Array(23)].map((_, i) => `<span style="top:${(i + 1) * HH}px">${String(i + 1).padStart(2, '0')}:00</span>`).join('');
    return `<div class="cweek tgw"><div class="tg-body" id="tgBody"><div class="tg-head" style="--n:${days.length}"><div class="tg-gut"></div>${hd}</div><div class="tg-alld" style="--n:${days.length}"><div class="tg-gut"><span>Todo el día</span></div>${ad}</div><div class="tg-in" style="--n:${days.length}"><div class="tg-hours">${hours}</div>${cols}</div></div></div>`;
  };
  const seg = [['month', 'Mes'], ['week', 'Semana'], ['day', 'Día']].map(([k, n]) => `<button data-act="calView" data-v="${k}" class="${view === k ? 'on' : ''}">${n}</button>`).join('');
  const d0 = parseD(ui.calSel), wd = (d0.getDay() + 6) % 7, wkStart = addDays(ui.calSel, -wd);
  const ds7inc = () => [...Array(7)].some((_, i) => addDays(wkStart, i) === today());
  let title, grid;
  if (view === 'month') {
    const [y, mo] = ui.calMonth.split('-').map(Number), off = (new Date(y, mo - 1, 1).getDay() + 6) % 7, nd = new Date(y, mo, 0).getDate(), n = Math.ceil((off + nd) / 7) * 7;
    let cells = '';
    for (let i = 0; i < n; i++) {
      const dt = new Date(y, mo - 1, 1 - off + i), ds = ymd(dt), a = sortT(by[ds] || []);
      const ev = window.gevFor?.(ds) || [], MAX = 4, nT = Math.min(a.length, MAX), nE = Math.min(ev.length, MAX - nT), rest = a.length + ev.length - nT - nE;
      cells += `<div class="cday ${dt.getMonth() !== mo - 1 ? 'oth' : ''} ${ds === today() ? 'tod' : ''} ${ds === ui.calSel ? 'sel' : ''}" data-day="${ds}" data-act="calDay"><div class="dnum">${dt.getDate()}</div>${a.slice(0, nT).map(t => chip(t)).join('')}${ev.slice(0, nE).map(e => evc(e)).join('')}${rest > 0 ? `<div class="more" data-act="calOpenDay" data-day="${ds}">+${rest} más</div>` : ''}</div>`;
    }
    title = new Date(y, mo - 1, 1).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
    grid = `<div class="cal big"><div class="cwd">${['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map(x => `<div>${x}</div>`).join('')}</div><div class="cgrid">${cells}</div></div>`;
  } else if (view === 'week') {
    const ds7 = [...Array(7)].map((_, i) => addDays(wkStart, i));
    grid = tgrid(ds7);
    const a = parseD(ds7[0]), b = parseD(ds7[6]);
    title = `${a.getDate()} ${a.getMonth() !== b.getMonth() ? a.toLocaleDateString('es-ES', { month: 'short' }) + ' ' : ''}– ${b.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })}`;
  } else {
    title = d0.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    grid = tgrid([ui.calSel]);
  }
  const sel = sortT(by[ui.calSel] || []), selEv = window.gevFor?.(ui.calSel) || [];
  const dayList = `<div class="secH">${view === 'day' ? 'Tareas y eventos' : fmtDate(ui.calSel)} <span class="ct">${sel.length + selEv.length}</span></div>${selEv.map(e => `<a class="gevrow" href="${esc(e.link)}" target="_blank" rel="noopener" data-act="noop"><span class="gdot" style="background:${esc(e.color)}"></span>${e.time ? `<b>${e.time}</b> ` : '<b>Todo el día</b> '}${esc(e.title)} <span class="hint">· ${esc(e.cal)}</span></a>`).join('')}${sel.map(t => row(t)).join('') || '<div class="hint">Nada este día. Escribe arriba para añadir, o arrastra una tarea a este día.</div>'}`;
  m.innerHTML = `<div class="mhead"><button class="burger" data-act="burger">☰</button><h1>🗓️ ${esc(title)}</h1><div class="tools"><span class="segm">${seg}</span><button data-act="calPrev">◀</button><button data-act="calToday">Hoy</button><button data-act="calNext">▶</button><button data-act="calDone">${ui.calDone ? '☑' : '☐'} Completadas</button>${S.settings.gcals?.length ? `<button data-act="gevLoad" title="Ver eventos de Google Calendar">${window.gevLoaded?.() ? '↻' : '📅'} Google</button>` : ''}</div></div>
    <div class="addbox"><span class="plus">＋</span><input type="text" id="addIn" placeholder="Añadir tarea · ${fmtDate(ui.calSel)}" autocomplete="off"><input type="date" id="addDue" value="${ui.newDue}" title="Fecha de vencimiento"></div>
    <div class="scroll">${grid}${dayList}</div>`;
  const tb = m.querySelector('#tgBody'), tkey = view + '|' + (view === 'day' ? ui.calSel : wkStart); if (ui.tgKey !== tkey) { ui.tgKey = tkey; ui.tgTop = undefined; }
  if (tb) { tb.scrollTop = ui.tgTop ?? Math.max(0, (view === 'day' ? ui.calSel === today() : ds7inc()) ? (nowM / 60 - 2) * HH : 7 * HH); tb.onscroll = () => { ui.tgTop = tb.scrollTop; }; }
  window.gevEnsure?.(ui.calMonth); if (view === 'week') { const e = addDays(wkStart, 6).slice(0, 7); if (e !== ui.calMonth) window.gevEnsure?.(e); }
}
