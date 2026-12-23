/* Extras: eventos de Google Calendar en el calendario, envío a Recordatorios del iPhone
   (con un atajo de la app Atajos) e importación desde Microsoft To Do. */

/* ===== eventos de Google en el calendario ===== */
const gev = { month: '', by: {}, loading: false, err: '' };
async function gFetch(url) {
  const tok = await gGetToken(false);
  const r = await fetch('https://www.googleapis.com/calendar/v3' + url, { headers: { Authorization: 'Bearer ' + tok } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { if (r.status === 401) gToken = null; throw new Error(j.error?.message || r.status); }
  return j;
}
// eventos del mes visible (más una semana a cada lado) de los calendarios elegidos
async function gevLoad(ym, interactive) {
  const cals = S.settings.gcals || [];
  if (!cals.length || gev.loading) return;
  if (!interactive && !(gToken && Date.now() < gExp - 60000)) return;
  gev.loading = true; gev.err = '';
  try {
    if (interactive) await gGetToken(true);
    const [y, m] = ym.split('-').map(Number), from = new Date(y, m - 1, -6), to = new Date(y, m, 8), by = {};
    for (const c of cals) {
      let page = '';
      do {
        const q = new URLSearchParams({ timeMin: from.toISOString(), timeMax: to.toISOString(), singleEvents: 'true', orderBy: 'startTime', maxResults: '250' });
        if (page) q.set('pageToken', page);
        const j = await gFetch(`/calendars/${encodeURIComponent(c.id)}/events?${q}`);
        (j.items || []).forEach(e => {
          if (e.status === 'cancelled' || e.extendedProperties?.private?.todoId) return; // las tareas ya salen como tareas
          const allDay = !!e.start?.date, s = allDay ? e.start.date : ymd(new Date(e.start.dateTime));
          const end = allDay ? addDays(e.end.date, -1) : ymd(new Date(e.end.dateTime));
          const time = allDay ? '' : new Date(e.start.dateTime).toTimeString().slice(0, 5), et = allDay ? '' : new Date(e.end.dateTime).toTimeString().slice(0, 5);
          for (let d = s; d <= end; d = addDays(d, 1)) (by[d] ||= []).push({ title: e.summary || '(sin título)', time: d === s ? time : '', allDay, t0: allDay ? '' : d === s ? time : '00:00', t1: allDay ? '' : d === end ? (et === '00:00' ? '' : et) : '24:00', color: c.color, link: e.htmlLink, cal: c.name });
        });
        page = j.nextPageToken;
      } while (page);
    }
    Object.values(by).forEach(a => a.sort((p, q) => (p.time || '').localeCompare(q.time || '')));
    gev.month = ym; gev.by = by;
  } catch (e) { gev.err = e.message; if (interactive) toast('Google Calendar: ' + e.message); }
  gev.loading = false;
  if (ui.view === 'calendar') renderMain();
}
window.gevFor = ds => (S.settings.gcals?.length && gev.month === ui.calMonth ? gev.by[ds] || [] : []);
window.gevEnsure = ym => { if (S.settings.gcals?.length && gev.month !== ym) gevLoad(ym, false); };
window.gevLoaded = () => gev.month === ui.calMonth;

// elegir qué calendarios de Google se ven
$('#gCalsBtn').onclick = async () => {
  const box = $('#gCals'); box.innerHTML = '<p class="hint">Cargando calendarios…</p>';
  try {
    await gGetToken(true);
    const j = await gFetch('/users/me/calendarList?minAccessRole=reader');
    const on = new Set((S.settings.gcals || []).map(c => c.id));
    box.innerHTML = (j.items || []).map(c => `<label class="row"><input type="checkbox" data-gcal="${esc(c.id)}" data-name="${esc(c.summaryOverride || c.summary)}" data-color="${esc(c.backgroundColor || '#4285f4')}" ${on.has(c.id) ? 'checked' : ''}> <span class="gdot" style="background:${esc(c.backgroundColor || '#4285f4')}"></span> ${esc(c.summaryOverride || c.summary)}</label>`).join('') || '<p class="hint">No hay calendarios.</p>';
    gStatus();
  } catch (e) { box.innerHTML = `<p class="hint">No se pudieron cargar: ${esc(e.message)}</p>`; }
};
$('#gCals').onchange = () => {
  S.settings.gcals = [...$('#gCals').querySelectorAll('input:checked')].map(i => ({ id: i.dataset.gcal, name: i.dataset.name, color: i.dataset.color }));
  gev.month = ''; save(); toast(S.settings.gcals.length ? `Se verán ${S.settings.gcals.length} calendarios en el Calendario` : 'Sin calendarios de Google en el Calendario');
};

/* ===== iPhone: enviar a Recordatorios con un atajo ===== */
const IOS_SHORTCUT = 'Mis Tareas';
function iosLine(t) {
  const when = t.reminder ? t.reminder.replace('T', ' ') : t.due ? `${t.due} ${t.time || '09:00'}` : '';
  return `${t.title.replace(/[|\r\n]+/g, ' / ')}|${when}`;
}
function iosSend(all) {
  const ts = S.tasks.filter(t => !t.done && (t.due || t.reminder) && (all || !t.iosSent));
  if (!ts.length) return toast('No hay tareas nuevas con fecha que enviar');
  const url = `shortcuts://run-shortcut?name=${encodeURIComponent(IOS_SHORTCUT)}&input=text&text=${encodeURIComponent(ts.map(iosLine).join('\n'))}`;
  const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (!isIOS) {
    return toast('Esto funciona en el iPhone: abre Mis Tareas allí y pulsa este botón');
  }
  ts.forEach(t => { t.iosSent = true; }); save();
  location.href = url;
}
$('#iosSend').onclick = () => iosSend(false);
$('#iosAll').onclick = () => iosSend(true);
$('#iosHelp').onclick = () => $('#iosDlg').showModal();

/* ===== importar desde Microsoft To Do (Microsoft Graph) ===== */
const b64url = u8 => btoa(String.fromCharCode(...u8)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function msLogin() {
  const cid = window.TODO_CONFIG?.msClientId;
  if (!cid) throw new Error('falta el ID de la app de Microsoft (config.js)');
  const ver = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const chal = b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ver))));
  const state = uid(), redirect = location.origin + '/ms.html';
  localStorage.removeItem('ms.result');
  const u = 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize?' + new URLSearchParams({ client_id: cid, response_type: 'code', redirect_uri: redirect, scope: 'Tasks.Read User.Read', state, prompt: 'select_account', code_challenge: chal, code_challenge_method: 'S256' });
  const w = window.open(u, 'msLogin', 'width=520,height=720');
  if (!w) throw new Error('el navegador bloqueó la ventana de Microsoft');
  const res = await new Promise((ok, ko) => {
    const done = r => { clearInterval(iv); removeEventListener('message', onMsg); removeEventListener('storage', onSt); r.state === state ? ok(r) : ko(new Error('respuesta no válida')); };
    const onMsg = e => { if (e.origin === location.origin && e.data?.ms) done(e.data.ms); };
    const onSt = e => { if (e.key === 'ms.result' && e.newValue) done(JSON.parse(e.newValue)); };
    addEventListener('message', onMsg); addEventListener('storage', onSt);
    const t0 = Date.now(), iv = setInterval(() => { const v = localStorage.getItem('ms.result'); if (v) done(JSON.parse(v)); else if (Date.now() - t0 > 300000) { clearInterval(iv); ko(new Error('tiempo agotado')); } }, 800);
  });
  localStorage.removeItem('ms.result');
  if (res.error) throw new Error(res.error_description || res.error);
  const r = await fetch('https://login.microsoftonline.com/common/oauth2/v2.0/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: cid, grant_type: 'authorization_code', code: res.code, redirect_uri: redirect, code_verifier: ver, scope: 'Tasks.Read User.Read' }) });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error_description || j.error || r.status);
  return j.access_token;
}
function msTask(x, listId) {
  const p = x.recurrence?.pattern, unit = p && ({ daily: 'day', weekly: 'week', absoluteMonthly: 'month', relativeMonthly: 'month', absoluteYearly: 'year', relativeYearly: 'year' })[p.type];
  const wk = p?.type === 'weekly' && p.interval === 1 && (p.daysOfWeek || []).sort().join() === 'friday,monday,thursday,tuesday,wednesday';
  let note = x.body?.content || '';
  if (x.body?.contentType === 'html') { const d = document.createElement('div'); d.innerHTML = note; note = d.innerText; }
  const done = x.status === 'completed';
  return baseTask({
    title: x.title || '(sin título)', listId, done, important: x.importance === 'high',
    due: x.dueDateTime?.dateTime?.slice(0, 10) || null,
    start: x.startDateTime?.dateTime?.slice(0, 10) || '',
    reminder: x.isReminderOn && x.reminderDateTime ? x.reminderDateTime.dateTime.slice(0, 16) : '',
    repeat: wk ? { n: 1, unit: 'weekdays' } : unit ? { n: p.interval || 1, unit } : null,
    steps: (x.checklistItems || []).map(c => ({ id: uid(), t: c.displayName, done: !!c.isChecked })),
    note: note.trim(), created: Date.parse(x.createdDateTime) || Date.now(),
    completedAt: done ? Date.parse(x.completedDateTime?.dateTime || x.lastModifiedDateTime) || Date.now() : null,
    msId: x.id
  });
}
// importa un archivo creado con tools/exportar_todo.py ({kind:'mstodo', account, lists:[{list, tasks}]})
function msImportData(d) {
  const st = $('#msStatus'), have = new Set(S.tasks.map(t => t.msId).filter(Boolean));
  let nl = 0, nt = 0, rep = 0;
  for (const { list: ml, tasks } of d.lists) {
    let lid;
    if (ml.wellknownListName === 'defaultList') lid = inboxId();
    else {
      const name = ml.wellknownListName === 'flaggedEmails' ? 'Correo marcado' : ml.displayName;
      let l = S.lists.find(x => x.name === name);
      if (!l) { l = { id: uid(), name, emoji: '', color: COLORS[S.lists.length % COLORS.length], bg: 'none' }; S.lists.push(l); nl++; }
      lid = l.id;
    }
    for (const x of tasks) { if (have.has(x.id)) { rep++; continue; } S.tasks.push(msTask(x, lid)); have.add(x.id); nt++; }
  }
  save(); render();
  st.textContent = `Listo: ${nt} tareas y ${nl} listas nuevas de ${d.account}${rep ? ` (${rep} ya estaban)` : ''}.`;
  toast(`Importadas ${nt} tareas de To Do`);
}
$('#msFile').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try { const d = JSON.parse(await f.text()); if (d.kind !== 'mstodo') throw new Error('no es un archivo de To Do'); msImportData(d); }
  catch (er) { $('#msStatus').textContent = 'No se pudo importar: ' + er.message; }
};
async function msImport() {
  if (!window.TODO_CONFIG?.msClientId) return $('#msFile').click();
  const st = $('#msStatus'); st.textContent = 'Abriendo Microsoft…';
  try {
    const tok = await msLogin(), tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const g = async url => {
      const r = await fetch(url.startsWith('http') ? url : 'https://graph.microsoft.com/v1.0' + url, { headers: { Authorization: 'Bearer ' + tok, Prefer: `outlook.timezone="${tz}"` } });
      const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error?.message || r.status); return j;
    };
    const all = async url => { let out = []; while (url) { const j = await g(url); out = out.concat(j.value || []); url = j['@odata.nextLink']; } return out; };
    const me = await g('/me?$select=mail,userPrincipalName');
    st.textContent = `Leyendo las listas de ${me.mail || me.userPrincipalName}…`;
    const lists = await all('/me/todo/lists'), have = new Set(S.tasks.map(t => t.msId).filter(Boolean));
    let nl = 0, nt = 0, rep = 0;
    for (const ml of lists) {
      let lid;
      if (ml.wellknownListName === 'defaultList') lid = inboxId();
      else {
        const name = ml.wellknownListName === 'flaggedEmails' ? 'Correo marcado' : ml.displayName;
        let l = S.lists.find(x => x.name === name);
        if (!l) { l = { id: uid(), name, emoji: '', color: COLORS[(S.lists.length) % COLORS.length], bg: 'none' }; S.lists.push(l); nl++; }
        lid = l.id;
      }
      st.textContent = `Leyendo «${ml.displayName}»…`;
      for (const x of await all(`/me/todo/lists/${ml.id}/tasks?$expand=checklistItems&$top=100`)) {
        if (have.has(x.id)) { rep++; continue; }
        S.tasks.push(msTask(x, lid)); have.add(x.id); nt++;
      }
    }
    save(); render();
    st.textContent = `Listo: ${nt} tareas y ${nl} listas nuevas de ${me.mail || me.userPrincipalName}${rep ? ` (${rep} ya estaban)` : ''}.`;
    toast(`Importadas ${nt} tareas de To Do`);
  } catch (e) { st.textContent = 'No se pudo importar: ' + e.message; }
}
$('#msImport').onclick = msImport;
