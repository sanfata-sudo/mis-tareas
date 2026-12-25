'use strict';
window.cloud ||= { on: false, me: '', meId: '' };
/* ===== utilidades ===== */
const $ = (s, r = document) => r.querySelector(s);
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseD = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const today = () => ymd(new Date());
const addDays = (s, n) => { const d = parseD(s); d.setDate(d.getDate() + n); return ymd(d); };
const dayDiff = (a, b) => Math.round((parseD(a) - parseD(b)) / 864e5);
const localDT = d => `${ymd(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 3200); }
function fmtDate(s) {
  const n = dayDiff(s, today());
  if (n === 0) return 'Hoy'; if (n === 1) return 'Mañana'; if (n === -1) return 'Ayer';
  const d = parseD(s), opt = { weekday: 'short', day: 'numeric', month: 'short' };
  if (d.getFullYear() !== new Date().getFullYear()) opt.year = 'numeric';
  return d.toLocaleDateString('es-ES', opt);
}
function nextDate(s, r) {
  const d = parseD(s), n = Math.max(1, r.n || 1);
  const addM = k => { const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + k); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); };
  if (r.unit === 'weekdays') { do { d.setDate(d.getDate() + 1); } while (d.getDay() === 0 || d.getDay() === 6); }
  else if (r.unit === 'day') d.setDate(d.getDate() + n);
  else if (r.unit === 'week') d.setDate(d.getDate() + 7 * n);
  else if (r.unit === 'month') addM(n);
  else if (r.unit === 'year') addM(12 * n);
  return ymd(d);
}
function repLabel(r) {
  if (!r) return '';
  if (r.unit === 'weekdays') return 'Entre semana';
  const u = { day: ['día', 'días'], week: ['semana', 'semanas'], month: ['mes', 'meses'], year: ['año', 'años'] }[r.unit];
  if ((r.n || 1) === 1) return { day: 'Diariamente', week: 'Semanalmente', month: 'Mensualmente', year: 'Anualmente' }[r.unit];
  return `Cada ${r.n} ${u[1]}`;
}

/* ===== estado ===== */
let KEY = cloud.on ? 'todo.cloud.pending' : 'todo.v1';
const COLORS = ['#4f46e5', '#0f766e', '#be123c', '#b45309', '#7c3aed', '#0369a1', '#15803d', '#57534e'];
const BGS = [['none', 'Sin fondo', '#999'], ['blue', 'Azul', '#2d6fc4'], ['green', 'Verde', '#3f9a5e'], ['purple', 'Violeta', '#7b4fc0'], ['sunset', 'Atardecer', '#e0771a'], ['night', 'Noche', '#1e293b'], ['rose', 'Rosa', '#d6407f'], ['l-sand', 'Arena', '#f3ead8'], ['l-mint', 'Menta', '#dff3e8'], ['l-sky', 'Cielo', '#dcebfa'], ['l-lav', 'Lavanda', '#ebe3f7'], ['l-peach', 'Melocotón', '#fde6d8'], ['l-pearl', 'Gris perla', '#eceff1']];
// Fondo: el de la lista; si no tiene, el fondo general de Ajustes. Admite un color propio (#rrggbb).
function applyBg(m, bg) {
  const hex = /^#[0-9a-f]{6}$/i.test(bg || ''), lum = hex ? [1, 3, 5].map(i => parseInt(bg.slice(i, i + 2), 16)).reduce((a, v, i) => a + v * [.299, .587, .114][i], 0) : 0;
  m.dataset.bg = hex ? (lum > 150 ? 'l-own' : 'own') : (bg || 'none'); m.style.background = hex ? bg : '';
}
function fresh() {
  return { lists: [{ id: 'inbox', name: 'Tareas', emoji: '🏠', color: COLORS[0], bg: 'none', inbox: true }], tasks: [], settings: { theme: 'auto', accent: COLORS[0], clientId: '', calId: 'primary', autoSync: true, gConnected: false, sort: {}, tagColors: {}, dash: null } };
}
let S;
try { S = JSON.parse(localStorage.getItem(KEY)) || fresh(); } catch { S = fresh(); }
function normTask(t) { t.tags ||= []; t.assignees ||= []; t.coordinator ||= ''; t.createdBy ||= ''; t.timeLog ||= []; t.timer ||= null; t.estimate ||= 0; t.start ||= ''; t.pct ||= 0; t.wait ||= ''; t.waitSince ||= ''; t.sec ||= ''; return t; }
S.settings = Object.assign(fresh().settings, S.settings); S.templates ||= []; (S.tasks ||= []).forEach(normTask);
const save = () => { localStorage.setItem(KEY, JSON.stringify(S)); cloud.onSave?.(); };
const gcid = () => S.settings.clientId || window.TODO_CONFIG?.googleClientId || '';
const inboxId = () => (S.lists.find(l => l.inbox) || S.lists[0] || {}).id;
const ME = () => cloud.me || 'yo';
const nameOf = e => e === cloud.me ? 'Yo' : (e || '').split('@')[0].replace(/[._-]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
const initials = e => nameOf(e).split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
const hueOf = e => [...(e || '')].reduce((a, c) => a + c.charCodeAt(0), 0) % 360;
const avatar = (e, extra = '') => `<span class="av ${extra}" style="background:hsl(${hueOf(e)} 55% 42%)" title="${esc(nameOf(e))}">${esc(initials(e))}</span>`;
function prog(t) {
  const total = t.steps.length + t.assignees.length, done = t.steps.filter(s => s.done).length + t.assignees.filter(a => a.done).length;
  return { done, total, pct: t.done ? 100 : total ? Math.round(done / total * 100) : (t.pct || 0) };
}
const bar = (pct, cls = '') => `<div class="pbar ${cls}"><i style="width:${pct}%"></i></div>`;
// Duración en días (inicio→fin, ambos incluidos) y día del plazo en que estamos.
const days = t => t.start && t.due && t.start <= t.due ? dayDiff(t.due, t.start) + 1 : 0;
const dayNow = t => days(t) ? Math.min(days(t), Math.max(0, dayDiff(today(), t.start) + 1)) : 0;
function canManage(t) { return !cloud.on || !t.coordinator || t.coordinator === cloud.me || L(t.listId)?.owner === cloud.meId; }
const allTags = () => [...new Set(S.tasks.flatMap(t => t.tags))].sort((a, b) => a.localeCompare(b, 'es'));
const TAGPAL = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
const tagColor = tg => S.settings.tagColors[tg] || TAGPAL[[...tg].reduce((a, c) => a + c.charCodeAt(0), 0) % TAGPAL.length];
let ui = { view: 'myday', sel: null, showDone: {}, sugg: false, menu: null, q: '', newDue: '', newStar: false };
const T = id => S.tasks.find(t => t.id === id);
const L = id => S.lists.find(l => l.id === id);

/* ===== adjuntos (IndexedDB) ===== */
const idb = new Promise((res, rej) => { const r = indexedDB.open('todo-files', 1); r.onupgradeneeded = () => r.result.createObjectStore('f'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const idbOp = async (mode, fn) => { const db = await idb; return new Promise((res, rej) => { const tx = db.transaction('f', mode), rq = fn(tx.objectStore('f')); tx.oncomplete = () => res(rq.result); tx.onerror = () => rej(tx.error); }); };
const filePut = (id, blob) => idbOp('readwrite', s => s.put(blob, id));
const fileGet = id => idbOp('readonly', s => s.get(id));
const fileDel = id => idbOp('readwrite', s => s.delete(id));
const fileSave = (t, id, blob) => cloud.on ? cloud.upload(t, id, blob) : filePut(id, blob).then(() => '');
const fileLoad = a => cloud.on ? cloud.download(a) : fileGet(a.id);
const fileRemove = (t, a) => cloud.on ? cloud.remove(t, a) : fileDel(a.id);

/* ===== vistas ===== */
const svg = p => `<svg class="si" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const CAL = '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>';
const IC = {
  myday: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
  important: svg('<path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2-5.5-2.9-5.5 2.9 1-6.2L3 9.6l6.2-.9z"/>'),
  planned: svg(CAL),
  week: svg(CAL + '<path d="M7 15h4"/>'),
  waiting: svg('<circle cx="12" cy="12" r="9"/><path d="M10 9v6M14 9v6"/>'),
  all: svg('<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>'),
  mine: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>'),
  dash: svg('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'),
  cal: svg(CAL + '<path d="M8 14h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01"/>'),
  fases: svg('<rect x="3" y="4" width="5" height="16" rx="1"/><rect x="10" y="4" width="5" height="10" rx="1"/><rect x="17" y="4" width="4" height="13" rx="1"/>'),
  suples: svg('<path d="M3 17l6-6 4 4 8-8M15 7h6v6"/>'),
  tpl: svg('<path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>'),
  set: svg('<path d="M4 6h10M18 6h2M4 12h2M10 12h10M4 18h12"/><circle cx="16" cy="6" r="2"/><circle cx="8" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>'),
  tag: svg('<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1"/>'),
  moon: svg('<path d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z"/>'),
  search: svg('<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>'),
};
const SMART0 = [['myday', IC.myday, 'Mi día'], ['important', IC.important, 'Importante'], ['planned', IC.planned, 'Planificado'], ['week', IC.week, 'Esta semana'], ['waiting', IC.waiting, 'En espera'], ['all', IC.all, 'Todas']];
const SMART = { map: f => (cloud.on ? [...SMART0, ['mine', IC.mine, 'Asignadas a mí']] : SMART0).map(f), find: f => [...SMART0, ['mine', IC.mine, 'Asignadas a mí'], ['dash', IC.dash, 'Panel e informes'], ['cal', IC.cal, 'Calendario']].find(f) };
function viewTasks(v) {
  const ts = S.tasks;
  if (v === 'myday') return ts.filter(t => t.myDay === today());
  if (v === 'important') return ts.filter(t => t.important);
  if (v === 'planned') return ts.filter(t => t.due);
  if (v === 'week') return ts.filter(t => t.due && dayDiff(t.due, today()) <= 6);
  if (v === 'all') return ts;
  if (v === 'waiting') return ts.filter(t => t.wait && !t.done);
  if (v === 'mine') return ts.filter(t => t.assignees.some(a => a.email === cloud.me));
  if (v.startsWith('tag:')) return ts.filter(t => t.tags.includes(v.slice(4)));
  if (v.startsWith('list:')) return ts.filter(t => t.listId === v.slice(5));
  if (v.startsWith('q:')) { const q = v.slice(2).toLowerCase(); return ts.filter(t => (t.title + ' ' + (t.note || '') + ' ' + t.steps.map(s => s.t).join(' ') + ' ' + t.tags.join(' ')).toLowerCase().includes(q)); }
  return [];
}
function viewTitle(v) {
  const s = SMART.find(x => x[0] === v); if (s) return s[2];
  if (v.startsWith('list:')) return L(v.slice(5))?.name || 'Lista';
  if (v.startsWith('tag:')) return '🏷️ ' + v.slice(4);
  return 'Búsqueda: ' + v.slice(2);
}
const SORTS = [['manual', 'Manual (arrastrar)'], ['important', 'Importancia'], ['due', 'Fecha de vencimiento'], ['alpha', 'Alfabéticamente'], ['created', 'Fecha de creación']];
function sorted(arr, key) {
  const a = [...arr], cmp = {
    manual: (x, y) => (x.order ?? 0) - (y.order ?? 0),
    important: (x, y) => (y.important ? 1 : 0) - (x.important ? 1 : 0) || (x.order ?? 0) - (y.order ?? 0),
    due: (x, y) => (x.due || '9999') .localeCompare(y.due || '9999') || (x.time || '').localeCompare(y.time || ''),
    alpha: (x, y) => x.title.localeCompare(y.title, 'es'),
    created: (x, y) => y.created - x.created,
  }[key] || ((x, y) => (x.order ?? 0) - (y.order ?? 0));
  return a.sort(cmp);
}

/* ===== operaciones ===== */
function minOrder() { return S.tasks.reduce((m, t) => Math.min(m, t.order ?? 0), 0) - 1; }
const baseTask = o => normTask({ id: uid(), listId: inboxId(), createdBy: cloud.me || '', title: '', done: false, important: false, myDay: null, due: null, time: '', reminder: '', repeat: null, steps: [], note: '', attachments: [], gcalId: '', created: Date.now(), order: minOrder(), ...o });
function addTask(title) {
  const v = ui.view, t = baseTask({ title: title.trim(), important: ui.newStar, due: ui.newDue || null });
  if (v.startsWith('list:')) t.listId = v.slice(5);
  if (v === 'myday') t.myDay = today();
  if (v === 'important') t.important = true;
  if ((v === 'planned' || v === 'week') && !t.due) t.due = today();
  if (!t.title) return;
  S.tasks.push(t); ui.newDue = ''; ui.newStar = false; save(); render(); queueSync(t.id);
}
function toggleDone(t) {
  if (!canManage(t)) { toast(`Solo ${nameOf(t.coordinator)} (coordinación) puede cerrar esta tarea`); return; }
  t.done = !t.done; if (t.done) { cloud.notify?.('done', t); } t.completedAt = t.done ? Date.now() : null;
  if (t.done && t.repeat) {
    let base = t.due || today(), nx = nextDate(base, t.repeat);
    while (nx <= today()) nx = nextDate(nx, t.repeat);
    const delta = t.due ? dayDiff(nx, t.due) : dayDiff(nx, today());
    const c = { ...t, id: uid(), done: false, completedAt: null, due: nx, myDay: null, gcalId: '', created: Date.now(), order: t.order, steps: t.steps.map(s => ({ ...s, id: uid(), done: false })), assignees: t.assignees.map(a => ({ ...a, done: false })), timeLog: [], timer: null, attachments: [] };
    if (t.reminder) { const r = new Date(t.reminder); r.setDate(r.getDate() + delta); c.reminder = localDT(r); }
    delete c.reminded; S.tasks.push(c); queueSync(c.id); toast(`Siguiente repetición: ${fmtDate(nx)}`);
  }
  save(); render(); queueSync(t.id);
}
function delTask(t) {
  if (t.gcalId) gDeleteEvent(t.gcalId);
  t.attachments.forEach(a => fileRemove(t, a));
  S.tasks = S.tasks.filter(x => x !== t); if (ui.sel === t.id) ui.sel = null; save(); render();
}

/* ===== render ===== */
function applyTheme() {
  document.documentElement.dataset.theme = S.settings.theme;
  document.documentElement.style.setProperty('--accent-base', S.settings.accent);
}
function count(v) { return viewTasks(v).filter(t => !t.done).length; }
function renderSide() {
  const nav = (v, ic, nm) => `<button class="nav ${ui.view === v ? 'on' : ''}" data-act="view" data-v="${esc(v)}" ${v.startsWith('list:') ? `data-drop="${esc(v.slice(5))}" draggable="true"` : ''}><span class="ic">${ic}</span><span class="nm">${esc(nm)}</span><span class="ct">${count(v) || ''}</span></button>`;
  const cb = cloud.on && cloud.me ? `<div class="cloudBadge">☁️ ${esc(cloud.me)}<br><span>${esc(cloud.status || '')}</span> <button data-act="notifs" title="Avisos">🔔${cloud.unread ? ` <b>${cloud.unread}</b>` : ''}</button> <button data-act="logout">Salir</button></div>` : '';
  const dark = S.settings.theme === 'dark' || (S.settings.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  $('#side').innerHTML = `<div class="sideTop"><button class="nav sideHide" data-act="sideHide" title="Para volver a verlo, pulsa ☰ arriba a la izquierda"><span class="ic">«</span><span class="nm">Ocultar menú</span></button><button class="themeBtn" data-act="theme" title="${dark ? 'Cambiar a claro' : 'Cambiar a oscuro'}" aria-label="${dark ? 'Cambiar a claro' : 'Cambiar a oscuro'}">${dark ? IC.myday : IC.moon}</button></div>` + cb + `<div class="nav ${ui.view === 'dash' ? 'on' : ''}" role="button" data-act="view" data-v="dash"><span class="ic">${IC.dash}</span><span class="nm">Panel e informes</span></div><div class="nav ${ui.view === 'cal' ? 'on' : ''}" role="button" data-act="view" data-v="cal"><span class="ic">${IC.cal}</span><span class="nm">Calendario</span></div><div class="nav ${ui.view === 'fases' ? 'on' : ''}" role="button" data-act="view" data-v="fases"><span class="ic">${IC.fases}</span><span class="nm">Fases de supletorias</span></div><div class="sep"></div><div class="search"><input id="q" placeholder="Buscar" value="${esc(ui.q)}"><span class="sIc">${IC.search}</span></div>` +
    SMART.map(s => nav(s[0], s[1], s[2])).join('') + `<div class="nav ${ui.view === 'suples' ? 'on' : ''}" role="button" data-act="view" data-v="suples"><span class="ic">${IC.suples}</span><span class="nm">Suples</span></div>` + '<div class="sep"></div>' +
    listsSide(nav) +
    (allTags().length ? '<div class="sep"></div><div class="secS">Temáticas</div>' + allTags().map(g => nav('tag:' + g, IC.tag, g)).join('') : '') +
    `<button class="nav newList" data-act="newList"><span class="ic">＋</span><span class="nm">Nueva lista</span></button><button class="nav newList" data-act="grpNew"><span class="ic">▤</span><span class="nm">Nuevo grupo</span></button>
     <div class="sideFoot"><button class="nav" data-act="templates"><span class="ic">${IC.tpl}</span><span class="nm">Plantillas</span><span class="ct">${S.templates.length || ''}</span></button><button class="nav" data-act="settings"><span class="ic">${IC.set}</span><span class="nm">Ajustes y Google Calendar</span></button></div>`;
}
// Grupos de listas (como en To Do): son personales, se guardan en los ajustes de cada persona.
const groups = () => (S.settings.groups ||= []), lgOf = id => (S.settings.listGroup ||= {})[id];
function listsSide(nav) {
  const lone = S.lists.filter(l => !groups().some(g => g.id === lgOf(l.id)));
  return lone.map(l => nav('list:' + l.id, l.emoji || '☰', l.name)).join('') + groups().map(g => {
    const ls = S.lists.filter(l => lgOf(l.id) === g.id), n = ls.reduce((a, l) => a + count('list:' + l.id), 0);
    return `<div class="grp ${g.open ? 'open' : ''}" data-g="${g.id}"><div class="nav gh" role="button" data-act="grpToggle"><span class="ic">${g.open ? '▾' : '▸'}</span><span class="nm">${esc(g.name)} (${ls.length})</span><span class="ct">${n || ''}</span><button class="x" data-act="grpRen" title="Cambiar nombre">✎</button><button class="x" data-act="grpDel" title="Quitar grupo (las listas se quedan)">✕</button></div>${g.open ? `<div class="gl">${ls.map(l => nav('list:' + l.id, l.emoji || '☰', l.name)).join('') || '<div class="hint gEmpty">Vacío: edita una lista y elige este grupo</div>'}</div>` : ''}</div>`;
  }).join('');
}
// Filtros dentro de una vista o lista (no se guardan: son de esta sesión).
const fltOf = v => (ui.flt ||= {})[v] || {};
const fltN = v => Object.values(fltOf(v)).filter(Boolean).length;
function listFlt(ts, v) {
  const f = fltOf(v), q = (f.q || '').toLowerCase(), t0 = today();
  return ts.filter(t => (!q || (t.title + ' ' + t.note + ' ' + t.steps.map(s => s.t).join(' ')).toLowerCase().includes(q))
    && (!f.st || (f.st === 'pend' ? !t.done : statusOf(t) === f.st))
    && (!f.tag || t.tags.includes(f.tag))
    && (!f.who || t.assignees.some(a => a.email === f.who))
    && (!f.imp || t.important)
    && (!f.date || (f.date === 'none' ? !t.due : t.due && (f.date === 'late' ? t.due < t0 && !t.done : f.date === 'today' ? t.due === t0 : f.date === 'week' ? t.due >= t0 && t.due <= addDays(t0, 7) : t.due >= t0 && t.due <= addDays(t0, 31)))));
}
function fltBar(v) {
  if (!ui.fltOpen && !fltN(v)) return '';
  const f = fltOf(v), o = (k, opts) => `<select data-lf="${k}">${opts.map(([val, txt]) => `<option value="${val}" ${(f[k] || '') === val ? 'selected' : ''}>${esc(txt)}</option>`).join('')}</select>`;
  const ppl = [...new Set(viewTasks(v).flatMap(t => t.assignees.map(a => a.email)))];
  return `<div class="dfbar lflt"><label>Buscar en la lista<input id="lfQ" data-lf="q" value="${esc(f.q || '')}" placeholder="texto, paso, nota…"></label>
    <label>Estado${o('st', [['', 'Todas'], ['pend', 'Pendientes'], ['doing', 'En curso'], ['wait', 'En espera'], ['todo', 'Sin empezar'], ['late', 'Atrasadas'], ['done', 'Completadas']])}</label>
    <label>Vencimiento${o('date', [['', 'Cualquiera'], ['late', 'Atrasadas'], ['today', 'Hoy'], ['week', 'Próximos 7 días'], ['month', 'Próximos 31 días'], ['none', 'Sin fecha']])}</label>
    ${allTags().length ? `<label>Temática${o('tag', [['', 'Todas'], ...allTags().map(g => [g, g])])}</label>` : ''}
    ${ppl.length ? `<label>Persona${o('who', [['', 'Todas'], ...ppl.map(e => [e, nameOf(e)])])}</label>` : ''}
    <label class="chkl"><input type="checkbox" data-lf="imp" ${f.imp ? 'checked' : ''}> ⭐ Importantes</label>
    ${fltN(v) ? '<button class="pill" data-act="fltClr">✕ Quitar filtros</button>' : ''}</div>`;
}
document.addEventListener('input', e => {
  const k = e.target.dataset?.lf; if (!k) return; const v = ui.view, f = ((ui.flt ||= {})[v] ||= {});
  f[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
  const pos = e.target.selectionStart; renderMain();
  if (k === 'q') { const i = $('#lfQ'); i?.focus(); i?.setSelectionRange(pos, pos); }
});
function metaOf(t, showList) {
  const m = [], over = t.due && !t.done && (t.due < today());
  if (showList) m.push(`${esc(L(t.listId)?.emoji || '')} ${esc(L(t.listId)?.name || '')}`);
  if (t.myDay === today() && ui.view !== 'myday') m.push('☀️ Mi día');
  if (t.steps.length) m.push(`${t.steps.filter(s => s.done).length} de ${t.steps.length}`);
  t.tags.forEach(g => m.push(`<span class="tg" style="--tc:${tagColor(g)}">${esc(g)}</span>`));
  if (t.wait && !t.done) m.push(`<span class="waitc">⏸ Espera: ${esc(t.wait)}${t.waitSince ? ` · ${dayDiff(today(), t.waitSince)} d` : ''}</span>`);
  if (t.start && !t.due) m.push(`▶ desde ${fmtDate(t.start)}`);
  if (t.due) m.push(`<span class="${over ? 'over' : ''}">📅 ${days(t) ? fmtDate(t.start) + ' → ' : ''}${fmtDate(t.due)}${t.time ? ' ' + t.time : ''}${days(t) ? ` (${days(t)} d)` : ''}</span>`);
  if (t.reminder) m.push('🔔');
  if (t.repeat) m.push('🔁');
  if (t.attachments.length) m.push('📎');
  if (t.note) m.push('📝');
  if (t.gcalId) m.push('🗓️');
  return m.join('<span>·</span>');
}
function row(t, drag) {
  const showList = !ui.view.startsWith('list:');
  return `<div class="task ${t.done ? 'done' : ''} ${ui.sel === t.id ? 'sel' : ''}" data-id="${t.id}" ${drag ? 'draggable="true"' : 'draggable="true"'}>
    <button class="chk" data-act="toggle" aria-label="Completar">✓</button>
    <div class="tmain" data-act="open"><div class="ttitle">${esc(t.title)}</div><div class="tmeta">${metaOf(t, showList)}</div>${!t.done ? `<div class="tprog">${bar(prog(t).pct)}<span>${prog(t).pct}%</span></div>` : ''}</div>
    ${t.assignees.length ? `<span class="avs">${t.assignees.slice(0, 3).map(a => avatar(a.email, a.done ? 'ok' : '') ).join('')}${t.assignees.length > 3 ? `<span class="av more">+${t.assignees.length - 3}</span>` : ''}</span>` : ''}
    <button class="star ${t.important ? 'on' : ''}" data-act="star" aria-label="Importante">${t.important ? '★' : '☆'}</button></div>`;
}
function renderMain() {
  const v = ui.view, list = v.startsWith('list:') ? L(v.slice(5)) : null, m = $('#main');
  applyBg(m, list?.bg && list.bg !== 'none' ? list.bg : S.settings.appBg);
  if (v === 'dash') return renderDash(m);
  if (v === 'cal') return renderCal(m);
  if (v === 'fases') return renderFases(m);
  if (v === 'suples') return renderSuples(m);
  const sortKey = S.settings.sort[v] || (v === 'planned' || v === 'week' ? 'due' : 'manual');
  const raw = viewTasks(v), all = listFlt(raw, v), active = sorted(all.filter(t => !t.done), sortKey), done = sorted(all.filter(t => t.done), 'created').sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));
  if (ui.noPh === undefined) ui.noPh = localStorage.getItem('todo.noph') === '1';
  const phOk = !!(list && typeof faseInfo === 'function' && faseInfo(list)), ph = phOk && !ui.noPh ? window.phaseView(list, all) : null;
  if (ui.noSec === undefined) ui.noSec = localStorage.getItem('todo.nosec') === '1';
  const secOk = !!(list && !ph && S.tasks.some(t => t.listId === list.id && !t.done && t.sec));
  let sub = v === 'myday' ? `<span class="sub">${new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })}</span>` : '';
  if (list || v.startsWith('tag:')) { const rd = raw.filter(t => t.done).length, pc = Math.round(rd / Math.max(1, raw.length) * 100); sub = `<span class="sub">${rd} de ${raw.length} completadas · ${pc}%${list && cloud.on && list.members?.length > 1 ? ' · 👥 ' + list.members.length : ''}</span>${bar(pc, 'big')}`; }
  const menus = {
    sort: SORTS.map(s => `<button class="${sortKey === s[0] ? 'on' : ''}" data-act="sort" data-k="${s[0]}">${sortKey === s[0] ? '✓ ' : ''}${s[1]}</button>`).join(''),
    list: `${cloud.on ? '<button data-act="share">👥 Compartir lista</button>' : ''}<button data-act="editList">✎ Editar lista y tema</button><button data-act="dupList">⧉ Duplicar lista</button><button data-act="clearDone">🧹 Quitar tareas completadas</button>${list && !list.inbox ? `<button class="danger" data-act="delList">${cloud.on && list.owner !== cloud.meId ? '🚪 Salir de la lista' : '🗑 Eliminar lista'}</button>` : ''}`,
  };
  const tools = `<div class="tools">${v === 'myday' ? `<button data-act="sugg">💡 Sugerencias</button>` : ''}${secOk ? `<button data-act="secView">${ui.noSec ? '▤ Por secciones' : '☰ Todas'}</button>` : ''}${phOk ? `<button data-act="phToggle">${ui.noPh ? '▤ Por fases' : '☰ Lista plana'}</button>` : ''}<button data-act="fltToggle" class="${fltN(v) ? 'on' : ''}">⚲ Filtrar${fltN(v) ? ` (${fltN(v)})` : ''}</button><button data-act="menu" data-m="sort">⇅ Ordenar</button>${list ? '<button data-act="menu" data-m="list">⋯</button>' : ''}${ui.menu ? `<div class="menu">${menus[ui.menu]}</div>` : ''}</div>`;
  let body = '';
  if (v === 'planned') {
    const g = { 'Atrasadas': [], 'Hoy': [], 'Mañana': [], 'Esta semana': [], 'Más adelante': [] }, t0 = today();
    active.forEach(t => { const n = dayDiff(t.due, t0); (n < 0 ? g['Atrasadas'] : n === 0 ? g['Hoy'] : n === 1 ? g['Mañana'] : n <= 7 ? g['Esta semana'] : g['Más adelante']).push(t); });
    body = Object.entries(g).filter(([, a]) => a.length).map(([k, a]) => `<div class="secH">${k} <span class="ct">${a.length}</span></div>` + a.map(t => row(t)).join('')).join('');
  } else if (v === 'week') {
    const g = {}, t0 = today(), dn = d => new Date(d + 'T00:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
    active.forEach(t => { const n = dayDiff(t.due, t0), k = n < 0 ? 'Atrasadas' : n === 0 ? 'Hoy' : n === 1 ? 'Mañana' : dn(t.due); (g[k] ||= []).push(t); });
    body = Object.entries(g).map(([k, a]) => `<div class="secH">${k} <span class="ct">${a.length}</span></div>` + a.map(t => row(t)).join('')).join('');
  } else if (ph) body = ph.html;
  else if (list && secOk && !ui.noSec) {
    ui.secOff ||= new Set(JSON.parse(localStorage.getItem('todo.secoff') || '[]'));
    const g = new Map([['', []]]); active.forEach(t => { if (!g.has(t.sec || '')) g.set(t.sec || '', []); g.get(t.sec || '').push(t); });
    body = [...g].filter(([k, a]) => a.length || k).map(([k, a]) => { const key = list.id + '|' + k, off = ui.secOff.has(key); return (k ? `<div class="secH secG" data-act="secToggle" data-k="${esc(key)}" data-sec="${esc(k)}" style="cursor:pointer">${off ? '▸' : '▾'} ${esc(k)} <span class="ct">${a.length}</span></div>` : (g.size > 1 ? `<div class="secH secG" data-sec="" style="opacity:.7">Sin sección <span class="ct">${a.length}</span></div>` : '')) + (off ? '' : a.map(t => row(t)).join('')); }).join('');
  } else body = active.map(t => row(t)).join('');
  if (!active.length && !done.length) body = `<div class="empty">${v.startsWith('q:') ? 'Sin resultados' : 'Nada por aquí. Añade una tarea arriba.'}</div>`;
  let sugg = '';
  if (v === 'myday' && ui.sugg) {
    const sg = S.tasks.filter(t => !t.done && t.myDay !== today() && (t.important || (t.due && t.due <= addDays(today(), 1)))).slice(0, 8);
    sugg = `<div class="sugg"><h4>Sugerencias (vencen pronto o importantes)</h4>${sg.length ? sg.map(t => `<div class="task" data-id="${t.id}"><div class="tmain"><div class="ttitle">${esc(t.title)}</div><div class="tmeta">${metaOf(t, true)}</div></div><button class="star on" data-act="addDay" style="font-size:20px;color:var(--accent)">＋</button></div>`).join('') : '<div class="tmeta">Nada que sugerir.</div>'}</div>`;
  }
  const dn = ui.showDone[v];
  const dl = ph ? ph.otherDone : done, doneSec = dl.length ? `<div class="secH" data-act="toggleDone" style="cursor:pointer">${dn ? '▾' : '▸'} Completadas <span class="ct">${dl.length}</span></div>${dn ? dl.map(t => row(t)).join('') : ''}` : '';
  const canAdd = !v.startsWith('q:');
  m.innerHTML = `<div class="mhead"><button class="burger" data-act="burger">☰</button><h1>${list ? esc((list.emoji || '') + ' ' + list.name) : esc(viewTitle(v))}${sub}</h1>${tools}</div>
    ${fltBar(v)}
    ${canAdd ? `<div class="addbox"><span class="plus">＋</span><input type="text" id="addIn" placeholder="Añadir una tarea" autocomplete="off"><input type="date" id="addDue" value="${ui.newDue}" title="Fecha de vencimiento"><button class="sb" data-act="templates" title="Usar plantilla">📄</button><button class="sb" data-act="mailImport" title="Importar correo (.eml / .msg) o archivos">✉️</button><button class="sb ${ui.newStar ? 'on' : ''}" data-act="newStar" title="Importante">${ui.newStar ? '★' : '☆'}</button></div>` : ''}
    <div class="scroll" id="scroll">${sugg}${body}${doneSec}</div>`;
}
function progBlock(t) {
  const p = prog(t); if (!p.total) return '';
  const sd = t.steps.filter(x => x.done).length, pd = t.assignees.filter(x => x.done).length;
  return `<div class="progBlock">${t.steps.length ? `<div class="pl">Pasos ${sd}/${t.steps.length}</div>${bar(Math.round(sd / t.steps.length * 100))}` : ''}${t.assignees.length ? `<div class="pl">Personas ${pd}/${t.assignees.length}</div>${bar(Math.round(pd / t.assignees.length * 100), 'ppl')}` : ''}<div class="pl"><b>Progreso total ${p.pct}%</b></div>${bar(p.pct, 'big')}${t.assignees.length && pd === t.assignees.length && !t.done ? '<div class="ready">✅ Todas las partes están listas. Coordinación: puede completar la tarea.</div>' : ''}</div>`;
}
function tagsBlock(t) {
  return `<div class="dsec"><div class="drow"><span class="ic">🏷️</span><div class="grow">${t.tags.map(g => `<span class="tg" style="--tc:${tagColor(g)}">${esc(g)} <button class="x" data-act="tagDel" data-tag="${esc(g)}">✕</button></span>`).join('')}<input id="tagIn" list="tagList" placeholder="Añadir temática" autocomplete="off" style="border:0;background:none;outline:0;min-width:110px"></div></div><datalist id="tagList">${allTags().map(g => `<option value="${esc(g)}">`).join('')}</datalist></div>`;
}
function peopleBlock(t) {
  if (!cloud.on) return '';
  const l = L(t.listId), members = (l?.members || []).map(m => m.email), can = canManage(t);
  const rows = t.assignees.map(a => `<div class="prow" data-e="${esc(a.email)}">${avatar(a.email)}<span class="pn">${esc(nameOf(a.email))}${t.coordinator === a.email ? ' <span class="coord">★ Coordinación</span>' : ''}</span><label class="pdone"><input type="checkbox" data-act="assignDone" ${a.done ? 'checked' : ''} ${a.email === cloud.me || can ? '' : 'disabled'}> Hecho</label>${can && t.coordinator !== a.email ? '<button class="x" data-act="coordSet" title="Hacer coordinación">★</button>' : ''}${can ? '<button class="x" data-act="assignDel">✕</button>' : ''}</div>`).join('');
  const free = members.filter(e => !t.assignees.some(a => a.email === e));
  return `<div class="dsec"><div class="drow"><span class="ic">👥</span><b>Personas</b>${t.coordinator ? '' : '<span class="tmeta">Sin asignar</span>'}</div>${rows}${can && free.length ? `<div class="drow"><select id="assignSel">${free.map(e => `<option value="${esc(e)}">${esc(nameOf(e))} (${esc(e)})</option>`).join('')}</select><button class="pill" data-act="assignAdd">Asignar</button></div>` : ''}${members.length < 2 ? '<div class="gcal">Comparte la lista (⋯ → Compartir) para asignar a más personas.</div>' : ''}</div>`;
}
// Recordatorio por correo: abre tu programa de correo con el mensaje ya escrito (a las personas asignadas, si las hay).
function mailRem(t, s) {
  const to = t.assignees.map(a => a.email).filter(e => e !== cloud.me).join(',');
  const fin = t.due ? `Fecha límite: ${fmtDate(t.due)}${t.time ? ' ' + t.time : ''}` : '';
  const ln = L(t.listId)?.name || '';
  const body = [`Lista: ${ln}`, `Tarea: ${t.title}`, s ? `Paso pendiente: ${s.t}` : '', t.start ? `Inicio: ${fmtDate(t.start)}` : '', fin, t.wait ? `En espera de: ${t.wait}` : '', `Progreso: ${prog(t).pct}%`, t.steps.length ? '\nPasos:\n' + t.steps.slice(0, 30).map(x => `${x.done ? '[x]' : '[ ]'} ${x.t}${s && x.id === s.id ? '   <-- este' : ''}`).join('\n') : '', t.note ? `\nNotas: ${t.note}` : '', `\nVer en Mis Tareas: ${location.origin + location.pathname}`].filter(Boolean).join('\n');
  location.href = `mailto:${encodeURIComponent(to).replace(/%2C/g, ',')}?subject=${encodeURIComponent(`Recordatorio: ${s ? s.t + ' · ' : ''}${t.title}${ln ? ' (' + ln + ')' : ''}`)}&body=${encodeURIComponent(body)}`;
}
function datesBlock(t) {
  const n = days(t), d = dayNow(t), p = prog(t);
  const plazo = n ? `<div class="pl">${d === 0 ? `Empieza ${fmtDate(t.start)}` : `Día ${d} de ${n}`}${!t.done && p.pct < Math.round(d / n * 100) ? ' <span class="over">· va por detrás del plazo</span>' : ''}</div>${bar(Math.round(d / n * 100), 'plazo')}` : '';
  const manual = p.total ? '' : `<div class="drow"><span class="ic">📈</span><div class="grow">Progreso <input type="range" min="0" max="100" step="10" data-f="pct" value="${t.pct || 0}" ${t.done ? 'disabled' : ''}> <b>${p.pct}%</b></div></div>`;
  return `<div class="dsec"><div class="drow ${t.start ? 'on' : ''}"><span class="ic">▶</span><div class="grow">Inicio <input type="date" data-f="start" value="${esc(t.start || '')}" ${t.due ? `max="${t.due}"` : ''}>${n ? ` <span class="tmeta">${n} ${n === 1 ? 'día' : 'días'} hasta el fin (📅)</span>` : ''}</div>${t.start ? '<button class="x" data-act="startClr" title="Quitar inicio">✕</button>' : ''}</div>${plazo ? `<div class="progBlock">${plazo}</div>` : ''}${manual}<div class="drow ${t.sec ? 'on' : ''}"><span class="ic">🗂</span><div class="grow">Sección <input type="text" data-f="sec" list="secDl" value="${esc(t.sec || '')}" placeholder="p. ej. Pendientes de la directora…"><datalist id="secDl">${[...new Set(S.tasks.filter(x => x.listId === t.listId && x.sec).map(x => x.sec))].map(x => `<option value="${esc(x)}">`).join('')}</datalist></div></div><div class="drow ${t.wait ? 'on' : ''}"><span class="ic">⏸️</span><div class="grow">En espera de <input type="text" data-f="wait" value="${esc(t.wait)}" placeholder="p. ej. la directora, otro servicio…" style="min-width:180px">${t.waitSince ? ` <span class="tmeta">desde ${fmtDate(t.waitSince)}</span>` : ''}</div>${t.wait ? '<button class="pill" data-act="waitClr" title="Ya no depende de otros">✓ Ya está</button>' : ''}</div><div class="drow"><span class="ic">✉️</span><button class="pill" data-act="mailTask">Enviar recordatorio por correo</button></div></div>`;
}
function stepRow(s) { return `<div class="step ${s.done ? 'done' : ''}" data-sid="${s.id}"><button class="chk" data-act="stepToggle">✓</button><input type="text" data-f="step" value="${esc(s.t)}"><button class="x" data-act="mailStep" title="Enviar recordatorio de este paso por correo">✉️</button><button class="x" data-act="stepDel">✕</button></div>`; }
function renderDetail() {
  const d = $('#detail'), t = T(ui.sel);
  $('#app').classList.toggle('det', !!t);
  if (!t) { d.innerHTML = ''; return; }
  const prog = !gcid() ? 'Configura Google Calendar en Ajustes' : t.gcalId ? 'En Google Calendar ✓' : t.due ? 'Pendiente de sincronizar' : 'Pon una fecha para enviarla a Calendar';
  const rv = t.repeat ? (t.repeat.unit === 'weekdays' ? 'weekdays' : t.repeat.n === 1 ? t.repeat.unit : 'custom') : '';
  d.innerHTML = `<button class="dclose" data-act="closeDet">✕</button><div style="clear:both"></div>
  <div class="dsec"><div class="dtitle"><button class="chk" data-act="toggleSel" style="${t.done ? 'background:var(--accent);border-color:var(--accent);color:#fff' : ''}">✓</button><textarea rows="1" data-f="title">${esc(t.title)}</textarea><button class="star ${t.important ? 'on' : ''}" data-act="starSel">${t.important ? '★' : '☆'}</button></div>
    <div id="steps">${t.steps.map(stepRow).join('')}</div>
    <div class="addstep"><input type="text" id="stepIn" placeholder="＋ Añadir paso" autocomplete="off"></div></div>${progBlock(t)}
  <div class="dsec"><div class="drow ${t.myDay === today() ? 'on' : ''}"><span class="ic">☀️</span><button class="grow" data-act="myDaySel" style="text-align:left">${t.myDay === today() ? 'Añadida a Mi día' : 'Añadir a Mi día'}</button>${t.myDay === today() ? '<button class="x" data-act="myDaySel">✕</button>' : ''}</div></div>
  <div class="dsec">
    <div class="drow ${t.reminder ? 'on' : ''}"><span class="ic">🔔</span><div class="grow"><input type="datetime-local" data-f="reminder" value="${esc(t.reminder)}">${t.reminder ? '' : '<span class="tmeta">Recordarme</span>'}</div>${t.reminder ? '<button class="x" data-act="clr" data-k="reminder">✕</button>' : ''}</div>
    <div class="drow ${t.due ? 'on' : ''}"><span class="ic">📅</span><div class="grow"><input type="date" data-f="due" value="${esc(t.due || '')}"><input type="time" data-f="time" value="${esc(t.time || '')}" ${t.due ? '' : 'disabled'} title="Hora (opcional)"></div>${t.due ? '<button class="x" data-act="clr" data-k="due">✕</button>' : ''}</div>
    ${t.due ? `<div class="gcal">🗓️ ${esc(prog)}${t.gcalId ? ` · <a href="#" data-act="resync">Reenviar</a>` : gcid() ? ` · <a href="#" data-act="resync">Enviar ahora</a>` : ''}</div>` : ''}
    <div class="drow ${t.repeat ? 'on' : ''}"><span class="ic">🔁</span><div class="grow"><select data-f="repeat"><option value="">No se repite</option>
      ${[['day', 'Diariamente'], ['weekdays', 'Entre semana'], ['week', 'Semanalmente'], ['month', 'Mensualmente'], ['year', 'Anualmente'], ['custom', 'Personalizado…']].map(o => `<option value="${o[0]}" ${rv === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select>
      ${rv === 'custom' ? `Cada <input type="number" min="1" max="999" style="width:60px" data-f="repN" value="${t.repeat.n}"> <select data-f="repU">${[['day', 'días'], ['week', 'semanas'], ['month', 'meses'], ['year', 'años']].map(o => `<option value="${o[0]}" ${t.repeat.unit === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select>` : ''}</div></div>
    <div class="drow"><span class="ic">☰</span><div class="grow"><select data-f="listId">${S.lists.map(l => `<option value="${l.id}" ${l.id === t.listId ? 'selected' : ''}>${esc((l.emoji || '') + ' ' + l.name)}</option>`).join('')}</select></div></div>
  </div>
  ${tagsBlock(t)}${peopleBlock(t)}${datesBlock(t)}
  <div class="dsec">${t.attachments.map(a => `<div class="att" data-aid="${a.id}"><span>📎</span><a data-act="openAtt">${esc(a.name)}</a><span class="tmeta">${Math.max(1, Math.round(a.size / 1024))} KB</span><button class="x" data-act="delAtt">✕</button></div>`).join('')}
    <div class="drow"><span class="ic">📎</span><button class="grow" data-act="addAtt" style="text-align:left">Añadir archivo</button></div><input type="file" id="attIn" multiple hidden></div>
  <div class="dsec note"><textarea data-f="note" placeholder="Añadir nota">${esc(t.note)}</textarea></div>
  <div class="dfoot"><span>Creada ${new Date(t.created).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })}${t.completedAt ? ' · Completada ' + new Date(t.completedAt).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }) : ''}</span><button data-act="saveTpl">📄 Guardar como plantilla</button><button class="del" data-act="delSel" title="Eliminar tarea">🗑</button></div>`;
  const g = () => autoGrow($('textarea[data-f=title]', d)); requestAnimationFrame(g); setTimeout(g, 220);
}
function renderShare() {
  const l = L(ui.view.slice(5)); if (!l) return; const own = l.owner === cloud.meId;
  $('#shareBody').innerHTML = `<h3>Compartir «${esc(l.name)}»</h3>` + (l.members || []).map(m => `<div class="mem" data-e="${esc(m.email)}">${avatar(m.email)}<span class="pn">${esc(nameOf(m.email))}<br><small>${esc(m.email)}</small></span><span class="role">${m.role === 'owner' ? 'Propietario' : 'Miembro'}</span>${own && m.role !== 'owner' ? '<button class="x" data-act="memberDel">✕</button>' : ''}</div>`).join('') +
    (own ? '<div class="invite"><input type="email" id="invEmail" placeholder="correo@ejemplo.com" autocomplete="off"><button class="primary" data-act="inviteAdd">Invitar</button></div><p class="hint">La persona debe entrar a la app con ese mismo correo de Google. Tras invitar, avísala por correo.</p><div id="invMail"></div>' : '<p class="hint">Solo el propietario puede invitar. Para dejar la lista usa ⋯ → Salir de la lista.</p>');
}
function renderNotifs() {
  const n = cloud.notifs || [];
  $('#notifList').innerHTML = n.length ? n.map(x => `<div class="nt ${x.read ? '' : 'new'}" data-act="notifOpen" data-tid="${esc(x.task_id || '')}"><span>${{ done: '✅', assign: '👤', change: '✏️', del: '🗑️' }[x.type] || '☑️'}</span><div><div>${esc(x.text)}</div><small>${new Date(x.created_at).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</small></div></div>`).join('') : '<p class="hint">Sin avisos.</p>';
}
const shiftMonth = (ym, n) => { const [y, m] = ym.split('-').map(Number), d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
const shouldSync = t => !cloud.on || (t.assignees.length ? t.assignees.some(a => a.email === cloud.me) : (!t.createdBy || t.createdBy === cloud.me));
const autoGrow = el => { if (el) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; } };
function render() { applyTheme(); renderSide(); renderMain(); renderDetail(); }

/* ===== eventos ===== */
let drag = null;
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-act]'); const act = b?.dataset.act;
  if (ui.menu && act !== 'menu' && !e.target.closest('.menu')) { ui.menu = null; renderMain(); }
  if (!act) return;
  const rowEl = e.target.closest('.task'), t = rowEl ? T(rowEl.dataset.id) : null, sel = T(ui.sel);
  switch (act) {
    case 'theme': { const dk = S.settings.theme === 'dark' || (S.settings.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches); S.settings.theme = dk ? 'light' : 'dark'; save(); applyTheme(); renderSide(); break; }
    case 'phToggle': ui.noPh = !ui.noPh; localStorage.setItem('todo.noph', ui.noPh ? '1' : '0'); renderMain(); break;
    case 'phOpen': { const lid = ui.view.slice(5), k = lid + ':' + b.dataset.i, cur = (ui.phOpen ||= {})[k] ?? (+b.dataset.i === faseInfo(L(lid)).fase); ui.phOpen[k] = !cur; renderMain(); break; }
    case 'phGo': { (ui.phOpen ||= {})[ui.view.slice(5) + ':' + b.dataset.i] = true; renderMain(); document.getElementById('ph' + b.dataset.i)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); break; }
    case 'view': ui.view = b.dataset.v; ui.menu = null; ui.sugg = false; ui.q = ''; document.body.classList.remove('side'); render(); break;
    case 'burger': if (innerWidth > 860) { document.body.classList.remove('noside'); localStorage.removeItem('todo.noside'); } else document.body.classList.add('side'); break;
    case 'sideHide': document.body.classList.add('noside'); localStorage.setItem('todo.noside', '1'); break;
    case 'toggle': e.stopPropagation(); toggleDone(t); break;
    case 'star': e.stopPropagation(); t.important = !t.important; save(); render(); break;
    case 'open': ui.sel = t.id; render(); break;
    case 'closeDet': ui.sel = null; render(); break;
    case 'newStar': ui.newStar = !ui.newStar; b.classList.toggle('on', ui.newStar); b.textContent = ui.newStar ? '★' : '☆'; break;
    case 'secView': ui.noSec = !ui.noSec; localStorage.setItem('todo.nosec', ui.noSec ? '1' : '0'); renderMain(); break;
    case 'secToggle': { ui.secOff ||= new Set(); const k = b.dataset.k; ui.secOff.has(k) ? ui.secOff.delete(k) : ui.secOff.add(k); localStorage.setItem('todo.secoff', JSON.stringify([...ui.secOff])); renderMain(); break; }
    case 'toggleDone': ui.showDone[ui.view] = !ui.showDone[ui.view]; renderMain(); break;
    case 'sugg': ui.sugg = !ui.sugg; renderMain(); break;
    case 'addDay': e.stopPropagation(); t.myDay = today(); save(); render(); break;
    case 'menu': ui.menu = ui.menu === b.dataset.m ? null : b.dataset.m; renderMain(); e.stopPropagation(); break;
    case 'fltToggle': ui.fltOpen = !ui.fltOpen; renderMain(); break;
    case 'fltClr': delete (ui.flt ||= {})[ui.view]; renderMain(); break;
    case 'sort': S.settings.sort[ui.view] = b.dataset.k; ui.menu = null; save(); renderMain(); break;
    case 'newList': openListDlg(); break;
    case 'grpNew': { const n = (prompt('Nombre del grupo') || '').trim(); if (n) { groups().push({ id: uid(), name: n, open: true }); save(); renderSide(); } break; }
    case 'grpToggle': { const g = groups().find(x => x.id === b.closest('.grp').dataset.g); g.open = !g.open; save(); renderSide(); break; }
    case 'grpRen': { e.stopPropagation(); const g = groups().find(x => x.id === b.closest('.grp').dataset.g), n = (prompt('Nombre del grupo', g.name) || '').trim(); if (n) { g.name = n; save(); renderSide(); } break; }
    case 'grpDel': { e.stopPropagation(); const id = b.closest('.grp').dataset.g; if (confirm('¿Quitar el grupo? Las listas no se borran.')) { S.settings.groups = groups().filter(x => x.id !== id); Object.keys(S.settings.listGroup || {}).forEach(k => { if (S.settings.listGroup[k] === id) delete S.settings.listGroup[k]; }); save(); renderSide(); } break; }
    case 'editList': ui.menu = null; openListDlg(L(ui.view.slice(5))); break;
    case 'dupList': { const l = L(ui.view.slice(5)), n = { ...l, id: uid(), name: l.name + ' (copia)' }; S.lists.push(n);
      S.tasks.filter(x => x.listId === l.id).forEach(x => S.tasks.push({ ...x, id: uid(), listId: n.id, done: false, gcalId: '', attachments: [], steps: x.steps.map(s => ({ ...s, id: uid(), done: false })), created: Date.now() }));
      ui.view = 'list:' + n.id; ui.menu = null; save(); render(); break; }
    case 'clearDone': S.tasks.filter(x => x.done && viewTasks(ui.view).includes(x)).forEach(x => delTask(x)); ui.menu = null; render(); break;
    case 'delList': { const l = L(ui.view.slice(5)), leave = cloud.on && l.owner !== cloud.meId; if (confirm(leave ? `¿Salir de la lista "${l.name}"?` : `¿Eliminar la lista "${l.name}" y todas sus tareas?`)) { if (leave) S.tasks = S.tasks.filter(x => x.listId !== l.id); else S.tasks.filter(x => x.listId === l.id).forEach(delTask); S.lists = S.lists.filter(x => x !== l); ui.view = 'myday'; ui.menu = null; save(); render(); } break; }
    case 'closeDlg': e.target.closest('dialog').close(); break;
    case 'settings': openSettings(); break;
    case 'templates': renderTpl(); $('#tplDlg').showModal(); break;
    case 'tplUse': useTpl(S.templates.find(p => p.id === b.closest('.tpl').dataset.tid)); break;
    case 'tplDel': S.templates = S.templates.filter(p => p.id !== b.closest('.tpl').dataset.tid); save(); renderTpl(); renderSide(); break;
    case 'saveTpl': saveTpl(sel); renderSide(); break;
    case 'mailImport': $('#mailIn').click(); break;
    // detalle
    case 'toggleSel': toggleDone(sel); break;
    case 'waitClr': sel.wait = ''; sel.waitSince = ''; save(); render(); break;
    case 'startClr': sel.start = ''; save(); render(); queueSync(sel.id); break;
    case 'tagDel': sel.tags = sel.tags.filter(x => x !== b.dataset.tag); save(); render(); break;
    case 'assignAdd': { const em = $('#assignSel')?.value; if (em && canManage(sel) && !sel.assignees.some(a => a.email === em)) { sel.assignees.push({ email: em, done: false }); if (!sel.coordinator) sel.coordinator = em; save(); render(); queueSync(sel.id); cloud.notify?.('assign', sel, [em]); } break; }
    case 'assignDel': { const em = b.closest('.prow').dataset.e; sel.assignees = sel.assignees.filter(a => a.email !== em); if (sel.coordinator === em) sel.coordinator = sel.assignees[0]?.email || ''; save(); render(); queueSync(sel.id); break; }
    case 'assignDone': { const a = sel.assignees.find(x => x.email === b.closest('.prow').dataset.e); a.done = !a.done; save(); render(); if (a.done) cloud.notify?.('part', sel, [a.email]); break; }
    case 'coordSet': sel.coordinator = b.closest('.prow').dataset.e; save(); render(); break;
    case 'share': ui.menu = null; renderMain(); renderShare(); $('#shareDlg').showModal(); break;
    case 'inviteAdd': { const l = L(ui.view.slice(5)), em = $('#invEmail').value.trim().toLowerCase(); if (!/^\S+@\S+\.\S+$/.test(em)) return toast('Correo no válido'); if (l.members.some(m => m.email === em)) return toast('Ya es miembro'); l.members.push({ email: em, role: 'member' }); save(); renderShare(); renderSide();
      $('#invMail').innerHTML = `<a class="pill" href="mailto:${encodeURIComponent(em)}?subject=${encodeURIComponent('Te he compartido la lista «' + l.name + '»')}&body=${encodeURIComponent('Entra con tu cuenta de Google (' + em + ') aquí: ' + location.origin + location.pathname)}">✉️ Avisar a ${esc(em)} por correo</a>`; break; }
    case 'memberDel': { const l = L(ui.view.slice(5)); l.members = l.members.filter(m => m.email !== b.closest('.mem').dataset.e); save(); renderShare(); break; }
    case 'notifs': renderNotifs(); $('#notifDlg').showModal(); cloud.markRead?.(); break;
    case 'notifOpen': { const nt = T(b.dataset.tid); $('#notifDlg').close(); if (nt) { ui.view = 'list:' + nt.listId; ui.sel = nt.id; render(); } break; }
    case 'logout': cloud.logout(); break;
    case 'calPrev': case 'calNext': { const k = act === 'calPrev' ? -1 : 1, v = ui.calView || 'month'; ui.calSel = v === 'month' ? shiftMonth(ui.calSel.slice(0, 7), k) + '-01' : addDays(ui.calSel, k * (v === 'week' ? 7 : 1)); ui.newDue = ui.calSel; renderMain(); break; }
    case 'calView': ui.calView = b.dataset.v; localStorage.setItem('todo.calView', ui.calView); renderMain(); break;
    case 'calOpenDay': e.stopPropagation(); ui.calSel = b.dataset.day; ui.newDue = ui.calSel; ui.calView = 'day'; localStorage.setItem('todo.calView', 'day'); renderMain(); break;
    case 'calToday': ui.calSel = today(); ui.newDue = today(); renderMain(); break;
    case 'calDay': ui.calSel = b.dataset.day; ui.newDue = b.dataset.day; renderMain(); break;
    case 'calDone': ui.calDone = !ui.calDone; renderMain(); break;
    case 'gevLoad': gevLoad(ui.calMonth, true); break;
    case 'dash': dashAction(b); break;
    case 'starSel': sel.important = !sel.important; save(); render(); break;
    case 'myDaySel': sel.myDay = sel.myDay === today() ? null : today(); save(); render(); break;
    case 'clr': sel[b.dataset.k] = ''; if (b.dataset.k === 'due') { sel.time = ''; } save(); render(); queueSync(sel.id); break;
    case 'delSel': if (confirm('¿Eliminar esta tarea?')) delTask(sel); break;
    case 'stepToggle': { const s = sel.steps.find(x => x.id === b.closest('.step').dataset.sid); s.done = !s.done; save(); render(); break; }
    case 'mailTask': mailRem(sel); break;
    case 'mailStep': mailRem(sel, sel.steps.find(x => x.id === b.closest('.step').dataset.sid)); break;
    case 'stepDel': sel.steps = sel.steps.filter(x => x.id !== b.closest('.step').dataset.sid); save(); render(); break;
    case 'addAtt': $('#attIn').click(); break;
    case 'openAtt': { const a = sel.attachments.find(x => x.id === b.closest('.att').dataset.aid), blob = await fileLoad(a); if (blob) { const u = URL.createObjectURL(blob), l = document.createElement('a'); l.href = u; l.download = a.name; l.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); } break; }
    case 'delAtt': { const id = b.closest('.att').dataset.aid; fileRemove(sel, sel.attachments.find(x => x.id === id)); sel.attachments = sel.attachments.filter(x => x.id !== id); save(); render(); break; }
    case 'resync': e.preventDefault(); gSyncTask(sel, true); break;
  }
});
document.addEventListener('keydown', e => {
  if (!e.ctrlKey && !e.metaKey && !e.altKey && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && !e.target.isContentEditable && !document.querySelector('dialog[open]')) {
    if (e.key === 'n' || e.key === 'N') { e.preventDefault(); if (!$('#addIn')) { ui.view = 'myday'; ui.sel = null; render(); } $('#addIn')?.focus(); return; }
    if (e.key === '/') { e.preventDefault(); document.body.classList.remove('noside'); $('#q')?.focus(); return; }
  }
  if (e.key === 'Enter' && e.target.id === 'addIn') { addTask(e.target.value); const i = $('#addIn'); i && i.focus(); }
  else if (e.key === 'Enter' && e.target.id === 'stepIn' && e.target.value.trim()) { const t = T(ui.sel); t.steps.push({ id: uid(), t: e.target.value.trim(), done: false }); save(); renderDetail(); renderMain(); $('#stepIn').focus(); }
  else if (e.key === 'Enter' && e.target.id === 'tagIn' && e.target.value.trim()) { const t = T(ui.sel), v = e.target.value.trim(); if (!t.tags.some(x => x.toLowerCase() === v.toLowerCase())) t.tags.push(allTags().find(x => x.toLowerCase() === v.toLowerCase()) || v); save(); render(); $('#tagIn')?.focus(); }
  else if (e.key === 'Enter' && e.target.dataset.f === 'step') e.target.blur();
  else if (e.key === 'Enter' && e.target.dataset.f === 'title') { e.preventDefault(); e.target.blur(); }
  else if (e.key === 'Escape' && ui.sel && !document.querySelector('dialog[open]')) { ui.sel = null; render(); }
});
document.addEventListener('input', e => {
  const f = e.target.dataset.f, t = T(ui.sel);
  if (e.target.id === 'q') { ui.q = e.target.value; const q = ui.q.trim(); ui.view = q ? 'q:' + q : 'myday'; renderMain(); renderDetail(); return; }
  if (f === 'title') { t.title = e.target.value; autoGrow(e.target); save(); renderMain(); }
  else if (f === 'note') { t.note = e.target.value; save(); }
  else if (f === 'step') { t.steps.find(s => s.id === e.target.closest('.step').dataset.sid).t = e.target.value; save(); }
});
document.addEventListener('change', async e => {
  const f = e.target.dataset.f, t = T(ui.sel);
  if (e.target.id === 'addDue') { ui.newDue = e.target.value; return; }
  if (e.target.id === 'attIn') { for (const file of e.target.files) await attachFile(t, file); save(); render(); return; }
  if (!f || !t) return;
  const v = e.target.value;
  if (f === 'pct') { t.pct = Math.min(100, Math.max(0, +v || 0)); save(); render(); return; }
  if (f === 'sec') { t.sec = v.trim(); save(); renderMain(); queueSync(t.id); return; }
  if (f === 'wait') { t.wait = v.trim(); t.waitSince = t.wait ? (t.waitSince || today()) : ''; save(); renderMain(); return; }
  if (f === 'start') { t.start = v; save(); render(); queueSync(t.id); return; }
  if (f === 'title') { if (!v.trim()) { e.target.value = t.title; return; } queueSync(t.id); return; }
  else if (f === 'note' || f === 'step') { queueSync(t.id); return; }
  else if (f === 'due') { t.due = v; if (!v) t.time = ''; save(); render(); queueSync(t.id); return; }
  else if (f === 'time') { t.time = v; queueSync(t.id); }
  else if (f === 'reminder') { t.reminder = v; delete t.reminded; if (v && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission(); }
  else if (f === 'listId') t.listId = v;
  else if (f === 'repeat') { t.repeat = !v ? null : v === 'custom' ? { n: 2, unit: 'day' } : { n: 1, unit: v }; }
  else if (f === 'repN') t.repeat.n = Math.max(1, +v || 1);
  else if (f === 'repU') t.repeat.unit = v;
  save(); render();
});
/* arrastrar: reordenar y mover entre listas */
// Arrastrar listas del menú: soltar en un grupo la mete en él; soltar sobre otra lista la coloca delante (y en su mismo grupo).
let dragL = null, grpTimer = null;
document.addEventListener('dragstart', e => { const nv = e.target.closest?.('.nav[data-drop]'); if (nv) { dragL = nv.dataset.drop; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', dragL); } });
document.addEventListener('dragover', e => {
  const gh = e.target.closest('.grp .gh');
  if (gh && (drag || dragL)) { e.preventDefault(); const g = groups().find(x => x.id === gh.closest('.grp').dataset.g); if (drag && g && !g.open && !grpTimer) grpTimer = setTimeout(() => { g.open = true; grpTimer = null; renderSide(); }, 600); }
  if (!dragL) return; const n = gh || e.target.closest('.nav[data-drop]'); document.querySelectorAll('.drop').forEach(x => x.classList.remove('drop')); if (n && n.dataset.drop !== dragL) { e.preventDefault(); n.classList.add('drop'); }
});
document.addEventListener('drop', e => {
  if (!dragL) return; e.preventDefault(); const id = dragL; dragL = null; lgOf('x');
  const gh = e.target.closest('.grp .gh'), n = e.target.closest('.nav[data-drop]');
  if (gh) { const g = gh.closest('.grp').dataset.g; S.settings.listGroup[id] = g; toast('Lista añadida al grupo'); }
  else if (n && n.dataset.drop !== id) { const to = n.dataset.drop, g = lgOf(to); if (g) S.settings.listGroup[id] = g; else delete S.settings.listGroup[id]; const l = L(id); S.lists.splice(S.lists.indexOf(l), 1); S.lists.splice(S.lists.indexOf(L(to)), 0, l); }
  else return; save(); render();
});
document.addEventListener('dragend', () => { dragL = null; clearTimeout(grpTimer); grpTimer = null; });
document.addEventListener('dragstart', e => { const r = e.target.closest?.('.task,.cchip,.tgev'); if (r?.dataset.id) { drag = r.dataset.id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', drag); } });
document.addEventListener('dragend', () => { drag = null; document.querySelectorAll('.dragOver,.drop').forEach(x => x.classList.remove('dragOver', 'drop')); });
document.addEventListener('dragover', e => {
  if (!drag) return; if (e.target.closest('[data-day]')) { e.preventDefault(); return; } const r = e.target.closest('.task'), n = e.target.closest('[data-drop]');
  if (n || (r && r.dataset.id !== drag && !ui.view.startsWith('q:') && ui.view !== 'planned')) { e.preventDefault(); document.querySelectorAll('.dragOver,.drop').forEach(x => x.classList.remove('dragOver', 'drop')); (n || r).classList.add(n ? 'drop' : 'dragOver'); }
});
document.addEventListener('drop', e => {
  if (!drag) return; const t = T(drag), n = e.target.closest('[data-drop]'), r = e.target.closest('.task'), dd = e.target.closest('[data-day]');
  if (dd) { e.preventDefault(); t.due = dd.dataset.day; if (dd.classList.contains('tg-col')) { const bx = dd.getBoundingClientRect(), mn = Math.max(0, Math.min(1425, Math.round((e.clientY - bx.top) / 48 * 4) * 15)); t.time = String(Math.floor(mn / 60)).padStart(2, '0') + ':' + String(mn % 60).padStart(2, '0'); } else if (dd.classList.contains('tg-ad')) t.time = ''; save(); render(); queueSync(t.id); return; }
  if (n) { e.preventDefault(); t.listId = n.dataset.drop; save(); render(); toast('Movida a ' + L(t.listId).name); }
  else if (r && r.dataset.id !== drag) {
    e.preventDefault();
    if ((S.settings.sort[ui.view] || 'manual') !== 'manual') { const cur = sorted(viewTasks(ui.view).filter(x => !x.done), S.settings.sort[ui.view]); cur.forEach((x, i) => x.order = i); S.settings.sort[ui.view] = 'manual'; toast('Orden cambiado a manual'); }
    const ids = sorted(viewTasks(ui.view).filter(x => !x.done), 'manual').map(x => x.id).filter(i => i !== drag); ids.splice(ids.indexOf(r.dataset.id), 0, drag);
    ids.forEach((id, i) => T(id).order = i); save(); renderMain();
  }
});
$('#scrim').onclick = () => document.body.classList.remove('side');

/* ===== diálogo de lista ===== */
let editingList = null, lf = { color: COLORS[0], bg: 'none' };
function swatches(el, items, cur, cls) { el.innerHTML = items.map(([val, label, col]) => `<button type="button" class="sw ${cls} ${cur === val ? 'on' : ''}" data-val="${val}" title="${label}" style="background:${col}"></button>`).join(''); }
function openListDlg(l) {
  editingList = l || null; lf = { color: l?.color || COLORS[0], bg: l?.bg || 'none' };
  $('#listDlgTitle').textContent = l ? 'Editar lista' : 'Nueva lista'; $('#lfName').value = l?.name || ''; $('#lfEmoji').value = l?.emoji || '';
  const draw = () => { swatches($('#lfColors'), COLORS.map(c => [c, c, c]), lf.color, ''); swatches($('#lfBgs'), BGS, lf.bg, 'bg'); }; draw();
  $('#lfColors').onclick = e => { const b = e.target.closest('.sw'); if (b) { lf.color = b.dataset.val; draw(); } };
  $('#lfBgs').onclick = e => { const b = e.target.closest('.sw'); if (b) { lf.bg = b.dataset.val; draw(); } };
  $('#lfBgC').value = /^#/.test(lf.bg) ? lf.bg : '#dcebfa'; $('#lfBgC').oninput = e => { lf.bg = e.target.value; draw(); };
  $('#lfGroup').innerHTML = '<option value="">Sin grupo</option>' + groups().map(g => `<option value="${g.id}" ${l && lgOf(l.id) === g.id ? 'selected' : ''}>${esc(g.name)}</option>`).join('');
  $('#listDlg').showModal(); $('#lfName').focus();
}
$('#listForm').addEventListener('submit', () => {
  const name = $('#lfName').value.trim(); if (!name) return;
  const data = { name, emoji: $('#lfEmoji').value.trim(), color: lf.color, bg: lf.bg };
  if (editingList) Object.assign(editingList, data); else { const l = { id: uid(), ...data }; S.lists.push(l); ui.view = 'list:' + l.id; }
  { const lid = editingList ? editingList.id : ui.view.slice(5), g = $('#lfGroup').value; S.settings.listGroup ||= {}; if (g) S.settings.listGroup[lid] = g; else delete S.settings.listGroup[lid]; }
  save(); render();
});

/* ===== ajustes ===== */
function openSettings() {
  const s = S.settings; $('#sTheme').value = s.theme; $('#sClient').value = gcid(); $('#sCal').value = s.calId; $('#sSync').checked = s.autoSync;
  const draw = () => swatches($('#sAccents'), COLORS.map(c => [c, c, c]), s.accent, ''); draw();
  $('#sAccents').onclick = e => { const b = e.target.closest('.sw'); if (b) { s.accent = b.dataset.val; save(); applyTheme(); draw(); } };
  const drawBg = () => swatches($('#sBgs'), BGS, s.appBg || 'none', 'bg'); drawBg();
  $('#sBgs').onclick = e => { const b = e.target.closest('.sw'); if (b) { s.appBg = b.dataset.val; save(); renderMain(); drawBg(); } };
  $('#sBgC').value = /^#/.test(s.appBg || '') ? s.appBg : '#dcebfa'; $('#sBgC').oninput = e => { s.appBg = e.target.value; save(); renderMain(); drawBg(); };
  gStatus(); $('#setDlg').showModal();
}
$('#sTheme').onchange = e => { S.settings.theme = e.target.value; save(); applyTheme(); };
$('#sClient').onchange = e => { S.settings.clientId = e.target.value.trim(); S.settings.gConnected = false; gTokenClient = null; save(); gStatus(); };
$('#sCal').onchange = e => { S.settings.calId = e.target.value.trim() || 'primary'; save(); };
$('#sSync').onchange = e => { S.settings.autoSync = e.target.checked; save(); };
$('#nPerm').onclick = async () => { if (!('Notification' in window)) return toast('Este navegador no admite notificaciones'); const r = await Notification.requestPermission(); toast(r === 'granted' ? 'Notificaciones activadas' : 'Notificaciones bloqueadas'); };
$('#bExport').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' })); a.download = `tareas-${today()}.json`; a.click(); };
$('#bImport').onclick = () => $('#bFile').click();
$('#bFile').onchange = async e => { try { const d = JSON.parse(await e.target.files[0].text()); if (!d.lists || !d.tasks) throw 0; if (!confirm('Esto reemplaza todos tus datos actuales. ¿Continuar?')) return; S = d; S.settings = Object.assign(fresh().settings, S.settings); S.templates ||= []; save(); ui.view = 'myday'; ui.sel = null; render(); toast('Importado'); } catch { toast('Archivo no válido'); } e.target.value = ''; };
function gStatus() { const s = S.settings; $('#gStatus').textContent = !gcid() ? 'Falta el ID de cliente.' : s.gConnected ? 'Conectado a Google Calendar.' : 'Sin conectar.'; }

/* ===== Google Calendar ===== */
const SCOPE = 'https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.calendarlist.readonly';
let gTokenClient = null, gToken = null, gExp = 0;
function loadGIS() {
  return new Promise((res, rej) => {
    if (window.google?.accounts?.oauth2) return res();
    const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.onload = res; s.onerror = () => rej(new Error('No se pudo cargar Google (¿sin conexión?)')); document.head.appendChild(s);
  });
}
async function gGetToken(interactive) {
  if (gToken && Date.now() < gExp - 60000) return gToken;
  if (!gcid()) throw new Error('Falta el ID de cliente de Google (Ajustes)');
  await loadGIS();
  if (!gTokenClient) gTokenClient = google.accounts.oauth2.initTokenClient({ client_id: gcid(), scope: SCOPE, callback: () => { } });
  return new Promise((res, rej) => {
    gTokenClient.callback = r => { if (r.error) return rej(new Error(r.error_description || r.error)); gToken = r.access_token; gExp = Date.now() + r.expires_in * 1000; S.settings.gConnected = true; save(); res(gToken); };
    gTokenClient.error_callback = er => rej(new Error(er.type || 'popup'));
    gTokenClient.requestAccessToken({ prompt: interactive ? 'select_account' : '' });
  });
}
async function gApi(method, path, body, retry = true) {
  const tok = await gGetToken(false).catch(() => gGetToken(true));
  const r = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(S.settings.calId || 'primary')}/events${path}`, { method, headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  if (r.status === 401 && retry) { gToken = null; return gApi(method, path, body, false); }
  if (r.status === 204) return {};
  const j = await r.json().catch(() => ({})); if (!r.ok) { const er = new Error(j.error?.message || r.status); er.status = r.status; throw er; } return j;
}
function eventBody(t) {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const desc = [t.note, t.steps.length ? t.steps.map(s => (s.done ? '☑ ' : '☐ ') + s.t).join('\n') : '', t.assignees.length ? 'Personas: ' + t.assignees.map(a => nameOf(a.email)).join(', ') : '', `Lista: ${L(t.listId)?.name || ''}`].filter(Boolean).join('\n\n');
  const ev = { summary: (t.done ? '✓ ' : '') + t.title, description: desc, extendedProperties: { private: { todoId: t.id } } };
  if (t.time) { const s = new Date(`${t.due}T${t.time}:00`), e = new Date(s.getTime() + 30 * 60000); ev.start = { dateTime: `${t.due}T${t.time}:00`, timeZone: tz }; ev.end = { dateTime: localDT(e) + ':00', timeZone: tz }; }
  else { ev.start = { date: days(t) ? t.start : t.due }; ev.end = { date: addDays(t.due, 1) }; }
  return ev;
}
async function gSyncTask(t, manual) {
  try {
    if (!gcid()) { if (manual) toast('Configura Google Calendar en Ajustes'); return; }
    if (!t.due || !shouldSync(t)) { if (t.gcalId) { await gDeleteEvent(t.gcalId); t.gcalId = ''; save(); renderDetail(); renderMain(); } return; }
    let r;
    if (t.gcalId) { try { r = await gApi('PUT', '/' + t.gcalId, eventBody(t)); } catch (e) { if (e.status === 404 || e.status === 410) r = await gApi('POST', '', eventBody(t)); else throw e; } }
    else r = await gApi('POST', '', eventBody(t));
    t.gcalId = r.id; save(); renderMain(); if (T(ui.sel) === t) renderDetail(); if (manual) toast('Enviada a Google Calendar');
  } catch (e) { if (manual || !gWarned) toast('Google Calendar: ' + e.message); gWarned = true; }
}
let gWarned = false;
async function gDeleteEvent(id) { try { await gApi('DELETE', '/' + id); } catch (e) { if (e.status !== 404 && e.status !== 410) toast('No se pudo borrar el evento: ' + e.message); } }
const pending = new Set(); let syncTimer;
function queueSync(id) {
  if (!S.settings.autoSync || !S.settings.gConnected) return;
  pending.add(id); clearTimeout(syncTimer);
  syncTimer = setTimeout(async () => { const ids = [...pending]; pending.clear(); for (const i of ids) { const t = T(i); if (t) await gSyncTask(t); } }, 900);
}
$('#gConnect').onclick = async () => { try { await gGetToken(true); gStatus(); toast('Conectado a Google Calendar'); } catch (e) { toast('No se pudo conectar: ' + e.message); } };
$('#gDisconnect').onclick = () => { if (gToken && window.google) google.accounts.oauth2.revoke(gToken, () => { }); gToken = null; S.settings.gConnected = false; save(); gStatus(); };
$('#gSyncAll').onclick = async () => { let n = 0; for (const t of S.tasks.filter(x => x.due)) { await gSyncTask(t); n++; } toast(`Sincronizadas ${n} tareas`); };

/* ===== recordatorios ===== */
function checkReminders() {
  const now = new Date();
  S.tasks.forEach(t => {
    if (t.reminder && !t.done && !t.reminded && new Date(t.reminder) <= now) {
      t.reminded = true; save();
      const body = t.due ? `Vence: ${fmtDate(t.due)}${t.time ? ' ' + t.time : ''}` : '';
      if ('Notification' in window && Notification.permission === 'granted') new Notification(t.title, { body, icon: 'icon.svg', tag: t.id });
      toast('🔔 ' + t.title); renderMain();
    }
  });
}
setInterval(checkReminders, 15000);

/* ===== correo (.eml / .msg) y archivos ===== */
const b2s = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192)); return s; };
const s2b = s => Uint8Array.from(s, c => c.charCodeAt(0) & 255);
const dec = (u8, cs) => { try { return new TextDecoder((cs || 'utf-8').toLowerCase()).decode(u8); } catch { return new TextDecoder().decode(u8); } };
const b64 = s => s2b(atob(s.replace(/[^A-Za-z0-9+/=]/g, '')));
const qpBytes = s => { s = s.replace(/=\r?\n/g, ''); const o = []; for (let i = 0; i < s.length; i++) { if (s[i] === '=' && /^[0-9A-Fa-f]{2}$/.test(s.substr(i + 1, 2))) { o.push(parseInt(s.substr(i + 1, 2), 16)); i += 2; } else o.push(s.charCodeAt(i) & 255); } return Uint8Array.from(o); };
function decodeWords(s) {
  return (s || '').replace(/(\?=)\s+(=\?)/g, '$1$2').replace(/=\?([^?]+)\?([bBqQ])\?([^?]*)\?=/g, (m, cs, enc, txt) => {
    try { return dec(enc.toLowerCase() === 'b' ? b64(txt) : qpBytes(txt.replace(/_/g, ' ')), cs); } catch { return txt; }
  });
}
function hParam(hdr, n) {
  const x = hdr.match(new RegExp(';\\s*' + n + "\\*=([^']*)'[^']*'([^;]+)", 'i'));
  if (x) { try { return decodeURIComponent(x[2]); } catch { /* sigue */ } }
  const y = hdr.match(new RegExp(';\\s*' + n + '=\\s*(?:"([^"]*)"|([^;\\s]*))', 'i'));
  return y ? decodeWords(y[1] ?? y[2]) : '';
}
function parseMime(raw) {
  const m = raw.match(/\r?\n\r?\n/), hEnd = m ? m.index : raw.length;
  const head = raw.slice(0, hEnd).replace(/\r?\n[ \t]+/g, ' '), body = m ? raw.slice(hEnd + m[0].length) : '';
  const h = {}; head.split(/\r?\n/).forEach(l => { const i = l.indexOf(':'); if (i > 0) { const k = l.slice(0, i).toLowerCase(); if (!(k in h)) h[k] = l.slice(i + 1).trim(); } });
  const ct = h['content-type'] || 'text/plain', type = ct.split(';')[0].trim().toLowerCase();
  if (type.startsWith('multipart/')) {
    const bd = hParam(ct, 'boundary');
    const parts = bd ? body.split('--' + bd).slice(1).filter(p => !p.startsWith('--')).map(p => parseMime(p.replace(/^\r?\n/, '').replace(/\r?\n$/, ''))) : [];
    return { h, type, parts };
  }
  const cte = (h['content-transfer-encoding'] || '').toLowerCase();
  let bytes;
  try { bytes = cte === 'base64' ? b64(body) : cte === 'quoted-printable' ? qpBytes(body) : s2b(body); } catch { bytes = s2b(body); }
  const cd = h['content-disposition'] || '';
  return { h, type, bytes, charset: hParam(ct, 'charset'), filename: hParam(cd, 'filename') || hParam(ct, 'name'), disp: cd.split(';')[0].trim().toLowerCase() };
}
function htmlText(h) {
  h = h.replace(/<(style|script)[\s\S]*?<\/\1>/gi, '').replace(/<br\s*\/?>|<\/(p|div|tr|li|h\d)>/gi, '\n');
  return (new DOMParser().parseFromString(h, 'text/html').body.textContent || '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}
function parseEml(buf) {
  const root = parseMime(b2s(new Uint8Array(buf))), out = { text: '', html: '', atts: [] };
  (function walk(p) {
    if (p.parts) return p.parts.forEach(walk);
    if (p.filename || p.disp === 'attachment' || (!p.type.startsWith('text/') && p.type !== 'message/rfc822')) out.atts.push({ name: p.filename || p.type.replace('/', '.'), type: p.type, bytes: p.bytes });
    else if (p.type === 'message/rfc822') out.atts.push({ name: 'mensaje.eml', type: p.type, bytes: p.bytes });
    else if (p.type === 'text/plain') out.text ||= dec(p.bytes, p.charset);
    else if (p.type === 'text/html') out.html ||= dec(p.bytes, p.charset);
  })(root);
  return { subject: decodeWords(root.h.subject), from: decodeWords(root.h.from), date: root.h.date || '', body: (out.text || htmlText(out.html)).trim(), atts: out.atts };
}
function parseMsg(buf) {
  const u8 = new Uint8Array(buf), dv = new DataView(buf);
  if (![0xD0, 0xCF, 0x11, 0xE0].every((v, i) => u8[i] === v)) throw new Error('No es un .msg válido');
  const ssz = 1 << dv.getUint16(0x1E, true), msz = 1 << dv.getUint16(0x20, true);
  const dirStart = dv.getUint32(0x30, true), cutoff = dv.getUint32(0x38, true), mfStart = dv.getUint32(0x3C, true), difStart = dv.getUint32(0x44, true), nDif = dv.getUint32(0x48, true);
  const NO = 0xFFFFFFFA, secOff = id => (id + 1) * ssz, difat = [];
  for (let i = 0; i < 109; i++) { const v = dv.getUint32(0x4C + i * 4, true); if (v < NO) difat.push(v); }
  for (let i = 0, d = difStart; i < nDif && d < NO; i++) { const o = secOff(d); for (let k = 0; k < ssz / 4 - 1; k++) { const v = dv.getUint32(o + k * 4, true); if (v < NO) difat.push(v); } d = dv.getUint32(o + ssz - 4, true); }
  const fat = []; difat.forEach(s => { const o = secOff(s); for (let k = 0; k < ssz / 4; k++) fat.push(dv.getUint32(o + k * 4, true)); });
  const chain = (s, tbl) => { const r = []; let n = 0; while (s < NO && n++ < 1e6) { r.push(s); s = tbl[s]; } return r; };
  const readFat = (s, size) => { const ch = chain(s, fat), out = new Uint8Array(ch.length * ssz); ch.forEach((c, i) => out.set(u8.subarray(secOff(c), secOff(c) + ssz), i * ssz)); return size == null ? out : out.subarray(0, size); };
  const db = readFat(dirStart), ddv = new DataView(db.buffer, db.byteOffset, db.byteLength), ents = [];
  for (let i = 0; i * 128 < db.length; i++) {
    const o = i * 128, nl = ddv.getUint16(o + 0x40, true); let name = ''; for (let k = 0; k < Math.max(0, nl / 2 - 1); k++) name += String.fromCharCode(ddv.getUint16(o + k * 2, true));
    ents.push({ name, type: db[o + 0x42], left: ddv.getUint32(o + 0x44, true), right: ddv.getUint32(o + 0x48, true), child: ddv.getUint32(o + 0x4C, true), start: ddv.getUint32(o + 0x74, true), size: ddv.getUint32(o + 0x78, true) });
  }
  const root = ents[0], mfb = mfStart < NO ? readFat(mfStart) : new Uint8Array(0);
  const mfat = new Uint32Array(mfb.buffer.slice(mfb.byteOffset, mfb.byteOffset + mfb.byteLength)), mini = readFat(root.start, root.size);
  const readEnt = e => { if (e.size < cutoff) { const ch = chain(e.start, mfat), out = new Uint8Array(ch.length * msz); ch.forEach((c, i) => out.set(mini.subarray(c * msz, c * msz + msz), i * msz)); return out.subarray(0, e.size); } return readFat(e.start, e.size); };
  const kids = e => { const r = [], seen = new Set(); const walk = i => { if (i >= NO || seen.has(i) || !ents[i]) return; seen.add(i); walk(ents[i].left); r.push(ents[i]); walk(ents[i].right); }; walk(e.child); return r; };
  const find = (l, n) => l.find(x => x.name.toLowerCase() === '__substg1.0_' + n);
  const prop = (l, id) => { const u = find(l, id + '001f'); if (u) return new TextDecoder('utf-16le').decode(readEnt(u)); const a = find(l, id + '001e'); return a ? new TextDecoder('windows-1252').decode(readEnt(a)) : ''; };
  const top = kids(root);
  const out = { subject: prop(top, '0037'), from: [prop(top, '0c1a'), prop(top, '5d01') || prop(top, '0c1f')].filter(Boolean).join(' '), date: '', body: prop(top, '1000'), atts: [] };
  if (!out.body) { const h = find(top, '10130102'); if (h) out.body = htmlText(dec(readEnt(h), 'utf-8')); }
  top.filter(e => e.type === 1 && /^__attach_version1\.0_/i.test(e.name)).forEach(a => { const k = kids(a), d = find(k, '37010102'); if (d) out.atts.push({ name: prop(k, '3707') || prop(k, '3704') || 'adjunto', type: '', bytes: readEnt(d) }); });
  out.body = out.body.replace(/\r\n/g, '\n').trim(); return out;
}
async function attachFile(t, file, name) {
  const id = uid(), path = await fileSave(t, id, file); t.attachments.push({ id, name: name || file.name, size: file.size, type: file.type, path });
}
async function taskFromMail(file) {
  const buf = await file.arrayBuffer(), m = /\.msg$/i.test(file.name) ? parseMsg(buf) : parseEml(buf);
  let listId = ui.view.startsWith('list:') ? ui.view.slice(5) : inboxId();
  if (/gobiernodecanarias\.org|gobcan\.es/i.test(m.from)) {
    let l = S.lists.find(x => x.name === 'Gobierno de Canarias');
    if (!l) { l = { id: uid(), name: 'Gobierno de Canarias', emoji: '🏛️', color: COLORS[4], bg: 'none' }; S.lists.push(l); }
    listId = l.id;
  }
  const head = [m.from && 'De: ' + m.from, m.date && 'Fecha: ' + m.date].filter(Boolean).join('\n');
  const t = baseTask({ title: (m.subject || file.name.replace(/\.\w+$/, '')).trim(), listId, note: (head + '\n\n' + m.body).trim().slice(0, 10000) });
  await attachFile(t, file, 'Correo original - ' + file.name);
  for (const a of m.atts) await attachFile(t, new Blob([a.bytes], { type: a.type }), a.name);
  S.tasks.push(t); return t;
}
async function handleFiles(files, target) {
  let last = null, n = 0;
  try {
    for (const f of files) {
      if (/\.(eml|msg)$/i.test(f.name) && !target) { last = await taskFromMail(f); n++; }
      else if (target) { await attachFile(target, f); last = target; n++; }
      else { const t = baseTask({ title: f.name.replace(/\.\w+$/, ''), listId: ui.view.startsWith('list:') ? ui.view.slice(5) : inboxId() }); await attachFile(t, f); S.tasks.push(t); last = t; n++; }
    }
  } catch (e) { toast('Error al importar: ' + e.message); }
  if (last) { ui.sel = last.id; save(); render(); toast(target ? `${n} archivo(s) adjuntado(s)` : `${n} tarea(s) creada(s)`); }
}
document.addEventListener('dragover', e => { if (e.dataTransfer?.types?.includes('Files')) e.preventDefault(); });
document.addEventListener('drop', e => { if (!e.dataTransfer?.files?.length) return; e.preventDefault(); handleFiles([...e.dataTransfer.files], e.target.closest('#detail') ? T(ui.sel) : null); });
document.addEventListener('paste', e => { const fs = [...(e.clipboardData?.files || [])]; if (fs.length && ui.sel) { e.preventDefault(); handleFiles(fs, T(ui.sel)); } });
$('#mailIn').onchange = e => { handleFiles([...e.target.files], null); e.target.value = ''; };

/* ===== plantillas ===== */
function renderTpl() {
  $('#tplList').innerHTML = S.templates.length ? S.templates.map(p => `<div class="tpl" data-tid="${p.id}"><div class="tplm"><b>${esc(p.name)}</b><div class="tmeta">${p.steps.length} pasos${p.repeat ? ' · 🔁 ' + repLabel(p.repeat) : ''}${p.dueOffset != null ? ' · vence en ' + p.dueOffset + ' d' : ''}</div></div><button class="primary" data-act="tplUse">Usar</button><button data-act="tplDel">🗑</button></div>`).join('') : '<p class="hint">Aún no hay plantillas. Abre una tarea y pulsa «Guardar como plantilla».</p>';
}
function saveTpl(t) {
  const name = prompt('Nombre de la plantilla', t.title); if (!name) return;
  S.templates.push({ id: uid(), name: name.trim(), title: t.title, steps: t.steps.map(s => s.t), note: t.note, important: t.important, repeat: t.repeat ? { ...t.repeat } : null, dueOffset: t.due ? Math.max(0, dayDiff(t.due, today())) : null, time: t.time || '', reminderTime: t.due && t.reminder ? t.reminder.slice(11) : '', listId: t.listId, tags: [...t.tags], estimate: t.estimate });
  save(); toast('Plantilla guardada');
}
function useTpl(p) {
  const due = p.dueOffset != null ? addDays(today(), p.dueOffset) : null;
  const t = baseTask({ title: p.title, listId: L(p.listId) ? p.listId : (ui.view.startsWith('list:') ? ui.view.slice(5) : inboxId()), steps: p.steps.map(x => ({ id: uid(), t: x, done: false })), note: p.note, important: p.important, repeat: p.repeat ? { ...p.repeat } : null, tags: [...(p.tags || [])], estimate: p.estimate || 0, due, time: p.time, myDay: ui.view === 'myday' ? today() : null, reminder: due && p.reminderTime ? `${due}T${p.reminderTime}` : '' });
  S.tasks.push(t); ui.sel = t.id; $('#tplDlg').close(); save(); render(); queueSync(t.id);
}

/* ===== arranque ===== */
render(); checkReminders();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => { });
if (localStorage.getItem('todo.noside')) document.body.classList.add('noside');
// Menús redimensionables: arrastrar el borde cambia el ancho (se recuerda en este equipo);
// si se suelta casi pegado a su lado, el menú se oculta (izquierda) o se cierra el detalle (derecha).
(() => {
  const R = document.documentElement.style, sw = localStorage.getItem('todo.sw'), dw = localStorage.getItem('todo.dw');
  if (sw) R.setProperty('--sw', sw + 'px'); if (dw) R.setProperty('--dw', dw + 'px');
  const mk = id => { const d = document.createElement('div'); d.id = id; d.title = 'Arrastra para cambiar el ancho; llévalo contra el borde para ocultarlo'; document.body.appendChild(d); return d; };
  const drag = (el, side) => el.addEventListener('pointerdown', e => {
    e.preventDefault(); el.setPointerCapture(e.pointerId); document.body.classList.add('rz');
    const [min, max, off] = side === 'L' ? [180, 520, 120] : [280, 760, 200]; let w = 0, hide = false;
    const mv = ev => {
      w = side === 'L' ? ev.clientX : innerWidth - ev.clientX; hide = w < off; document.body.classList.toggle('rzOff', hide);
      R.setProperty(side === 'L' ? '--sw' : '--dw', Math.round(Math.min(max, Math.max(hide ? 0 : min, w))) + 'px');
    };
    const up = () => {
      el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); document.body.classList.remove('rz', 'rzOff');
      const key = side === 'L' ? 'sw' : 'dw', last = +(localStorage.getItem('todo.' + key) || (side === 'L' ? 264 : 360));
      if (hide) { R.setProperty('--' + key, last + 'px'); if (side === 'L') { document.body.classList.add('noside'); localStorage.setItem('todo.noside', '1'); } else { ui.sel = null; render(); } return; }
      if (w) { const v = Math.round(Math.min(max, Math.max(min, w))); localStorage.setItem('todo.' + key, v); R.setProperty('--' + key, v + 'px'); }
    };
    el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up);
  });
  drag(mk('rzL'), 'L'); drag(mk('rzR'), 'R');
})();

/* ===== aviso al abrir: tareas atrasadas y de hoy ===== */
(() => {
  if (sessionStorage.getItem('todo.alerted')) return;
  let tries = 0;
  const iv = setInterval(() => {
    if (++tries > 12) return clearInterval(iv);
    const pend = S.tasks.filter(t => !t.done && t.due); if (!pend.length) return;
    clearInterval(iv); sessionStorage.setItem('todo.alerted', '1');
    const t0 = today(), late = pend.filter(t => t.due < t0).length, now = pend.filter(t => t.due === t0).length;
    if (!late && !now) return;
    const el = document.createElement('div'); el.className = 'alertBar';
    el.innerHTML = `<span>${late ? `<b>${late}</b> atrasada${late > 1 ? 's' : ''}` : ''}${late && now ? ' · ' : ''}${now ? `<b>${now}</b> para hoy` : ''}</span><button data-go>Ver</button><button data-x aria-label="Cerrar">✕</button>`;
    el.onclick = e => { if (e.target.dataset.go !== undefined) { ui.view = 'week'; ui.sel = null; render(); } if (e.target.dataset.go !== undefined || e.target.dataset.x !== undefined) el.remove(); };
    document.body.appendChild(el);
  }, 1000);
})();
