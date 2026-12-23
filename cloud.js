/* Capa de nube (Supabase): cuentas, sincronización, listas compartidas, avisos.
   Si config.js está vacío, window.cloud.on = false y la app funciona en local. */
(function () {
  'use strict';
  const C = window.TODO_CONFIG || {};
  const hasLib = !!(window.supabase || window.__sbMock);
  const cloud = window.cloud = { on: !!(C.supabaseUrl && C.supabaseKey && hasLib), me: '', meId: '', status: '', unread: 0, notifs: [] };
  if (!cloud.on) return;
  document.documentElement.classList.add('needauth');
  const sb = cloud.sb = window.__sbMock || window.supabase.createClient(C.supabaseUrl, C.supabaseKey);
  const PERSONAL = ['important', 'myDay', 'reminder', 'reminded', 'gcalId', 'iosSent'];
  const STATE_SET = ['theme', 'accent', 'clientId', 'calId', 'autoSync', 'sort', 'tagColors', 'dash', 'gcals', 'groups', 'listGroup', 'appBg'];
  const canon = v => JSON.stringify(v, (k, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a < b ? -1 : 1)) : x);
  const pretty = e => (e || '').split('@')[0].replace(/[._-]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  const emptySnap = () => ({ lists: {}, members: {}, tasks: {}, state: '' });
  let snap = emptySnap(), started = false, starting = false, pushing = false, again = false, timer = null, retry = null, pullT = null;

  const listData = l => ({ name: l.name, emoji: l.emoji || '', color: l.color, bg: l.bg || 'none', inbox: !!l.inbox, ...(Number.isInteger(l.phase) ? { phase: l.phase } : {}), ...(l.dir ? { dir: l.dir } : {}), ...(l.gp ? { gp: l.gp } : {}) });
  const memberEmails = l => (l.members || []).filter(m => m.role !== 'owner').map(m => m.email).sort();
  const sharedTask = t => { const d = { ...t }; PERSONAL.concat(['id', 'listId']).forEach(k => delete d[k]); return d; };
  const personal = t => { const p = {}; PERSONAL.forEach(k => { if (t[k]) p[k] = t[k]; }); return p; };
  const taskJson = t => canon([t.listId, sharedTask(t)]);
  const stateObj = () => ({
    prefs: Object.fromEntries(S.tasks.map(t => [t.id, personal(t)]).filter(([, p]) => Object.keys(p).length)),
    templates: S.templates, settings: Object.fromEntries(STATE_SET.map(k => [k, S.settings[k]])),
  });
  const blank = () => ({ lists: [], tasks: [], templates: [], settings: fresh().settings });
  const persistLocal = () => { localStorage.setItem(KEY, JSON.stringify(S)); localStorage.setItem(KEY + '.snap', JSON.stringify(snap)); };
  function setStatus(s) { cloud.status = s; if (typeof renderSide === 'function') renderSide(); }
  function refresh() {
    const ai = $('#addIn'), v = ai?.value, had = document.activeElement === ai, inDet = document.activeElement?.closest?.('#detail');
    renderSide(); renderMain(); if (!inDet) renderDetail();
    if (v) { const n = $('#addIn'); if (n) { n.value = v; if (had) n.focus(); } }
  }
  function rebuildSnap() {
    snap = emptySnap();
    S.lists.forEach(l => { snap.lists[l.id] = { j: canon(listData(l)), owner: l.owner }; snap.members[l.id] = memberEmails(l); });
    S.tasks.forEach(t => { snap.tasks[t.id] = { j: taskJson(t), list: t.listId }; });
    snap.state = canon(stateObj());
  }
  function pending() {
    const ids = new Set(S.tasks.map(t => t.id));
    return S.tasks.some(t => snap.tasks[t.id]?.j !== taskJson(t)) || Object.keys(snap.tasks).some(id => !ids.has(id)) ||
      S.lists.some(l => snap.lists[l.id]?.j !== canon(listData(l)) || canon(snap.members[l.id] || []) !== canon(memberEmails(l))) ||
      Object.keys(snap.lists).some(id => !S.lists.some(l => l.id === id)) || (!!snap.state && snap.state !== canon(stateObj()));
  }

  /* ---------- subida ---------- */
  async function push() {
    if (!started) return;
    if (pushing) { again = true; return; }
    pushing = true; clearTimeout(timer); timer = null; clearTimeout(retry);
    try {
      S.lists.forEach(l => { if (!l.owner) Object.assign(l, { owner: cloud.meId, ownerEmail: cloud.me, members: l.members?.length ? l.members : [{ email: cloud.me, role: 'owner' }] }); });
      const mine = S.lists.filter(l => l.owner === cloud.meId);
      const lrows = mine.filter(l => snap.lists[l.id]?.j !== canon(listData(l))).map(l => ({ id: l.id, owner: cloud.meId, owner_email: cloud.me, data: listData(l) }));
      if (lrows.length) { const { error } = await sb.from('lists').upsert(lrows); if (error) throw error; lrows.forEach(r => { snap.lists[r.id] = { j: canon(r.data), owner: cloud.meId }; }); }
      for (const l of mine) {
        const want = memberEmails(l), have = snap.members[l.id] || [], add = want.filter(e => !have.includes(e)), del = have.filter(e => !want.includes(e));
        if (add.length) { const { error } = await sb.from('list_members').upsert(add.map(email => ({ list_id: l.id, email, role: 'member' }))); if (error) throw error; }
        if (del.length) { const { error } = await sb.from('list_members').delete().eq('list_id', l.id).in('email', del); if (error) throw error; }
        snap.members[l.id] = want;
      }
      const ch = S.tasks.filter(t => snap.tasks[t.id]?.j !== taskJson(t));
      const notes = ch.map(t => changeNote(t, snap.tasks[t.id])).filter(Boolean);
      for (let i = 0; i < ch.length; i += 100) {
        const part = ch.slice(i, i + 100);
        const { error } = await sb.from('tasks').upsert(part.map(t => ({ id: t.id, list_id: t.listId, data: sharedTask(t), updated_at: new Date().toISOString() })));
        if (error) throw error; part.forEach(t => { snap.tasks[t.id] = { j: taskJson(t), list: t.listId }; });
      }
      const ids = new Set(S.tasks.map(t => t.id)), gone = Object.keys(snap.tasks).filter(id => !ids.has(id)), del = gone.filter(id => S.lists.some(l => l.id === snap.tasks[id].list));
      del.forEach(id => { const o = JSON.parse(snap.tasks[id].j); notes.push({ t: { id, listId: o[0] }, text: `borró: ${o[1].title}`, type: 'del' }); });
      if (del.length) { const { error } = await sb.from('tasks').delete().in('id', del); if (error) throw error; }
      sendChanges(notes);
      gone.forEach(id => delete snap.tasks[id]);
      for (const id of Object.keys(snap.lists).filter(id => !S.lists.some(l => l.id === id))) {
        const q = snap.lists[id].owner === cloud.meId ? sb.from('lists').delete().eq('id', id) : sb.from('list_members').delete().eq('list_id', id).eq('email', cloud.me);
        const { error } = await q; if (error) throw error; delete snap.lists[id]; delete snap.members[id];
      }
      const st = canon(stateObj());
      if (snap.state && st !== snap.state) { const { error } = await sb.from('user_state').upsert({ user_id: cloud.meId, data: stateObj(), updated_at: new Date().toISOString() }); if (error) throw error; snap.state = st; }
      persistLocal(); setStatus('Sincronizado');
    } catch (e) { console.warn('push', e); setStatus('Sin conexión · se reintentará'); retry = setTimeout(push, 15000); }
    finally { pushing = false; if (again) { again = false; schedulePush(); } }
  }
  const schedulePush = () => { if (!started) return; clearTimeout(timer); timer = setTimeout(push, 700); };
  cloud.onSave = schedulePush;

  /* ---------- bajada ---------- */
  async function fetchAll(table) {
    let out = [], from = 0;
    for (;;) { const { data, error } = await sb.from(table).select('*').range(from, from + 999); if (error) throw error; out = out.concat(data); if (data.length < 1000) break; from += 1000; }
    return out;
  }
  async function pull() {
    const [Ls, Ms, Ts, U] = await Promise.all([fetchAll('lists'), fetchAll('list_members'), fetchAll('tasks'), sb.from('user_state').select('data').eq('user_id', cloud.meId).maybeSingle()]);
    if (U.error) throw U.error;
    const st = U.data?.data || {}, prefs = st.prefs || {};
    Ls.sort((a, b) => (b.data.inbox ? 1 : 0) - (a.data.inbox ? 1 : 0) || (a.created_at || '').localeCompare(b.created_at || ''));
    S.lists = Ls.map(r => ({ ...r.data, id: r.id, owner: r.owner, ownerEmail: r.owner_email, members: [{ email: r.owner_email, role: 'owner' }, ...Ms.filter(m => m.list_id === r.id).map(m => ({ email: m.email, role: 'member' }))] }));
    S.tasks = Ts.map(r => normTask({ ...r.data, id: r.id, listId: r.list_id, ...(prefs[r.id] || {}) }));
    if (st.templates) S.templates = st.templates;
    if (st.settings) Object.keys(st.settings).forEach(k => { if (st.settings[k] !== undefined && st.settings[k] !== null) S.settings[k] = st.settings[k]; });
    rebuildSnap(); persistLocal();
  }
  function pullSoon() {
    clearTimeout(pullT);
    pullT = setTimeout(async () => {
      if (pushing || timer || pending()) return pullSoon();
      try { await pull(); refresh(); } catch (e) { console.warn('pull', e); }
    }, 900);
  }

  /* ---------- primer uso e importación ---------- */
  async function firstRun() {
    let old = null; try { old = JSON.parse(localStorage.getItem('todo.v1')); } catch { /* sin datos */ }
    const has = old && !localStorage.getItem('todo.v1.migrated') && ((old.tasks || []).length || (old.lists || []).length > 1);
    if (has && confirm('Hay datos guardados en este navegador. ¿Subirlos a tu cuenta?')) { await importLocal(old); localStorage.setItem('todo.v1.migrated', '1'); }
    else S.lists.push(newList({ name: 'Tareas', emoji: '🏠', inbox: true }));
    save(); await push();
  }
  const newList = o => ({ id: uid(), color: COLORS[0], bg: 'none', ...o, owner: cloud.meId, ownerEmail: cloud.me, members: [{ email: cloud.me, role: 'owner' }] });
  async function importLocal(d) {
    const map = {};
    (d.lists || []).forEach(l => { const nl = newList({ name: l.name, emoji: l.emoji, color: l.color, bg: l.bg, inbox: !!l.inbox || l.id === 'inbox' }); map[l.id] = nl.id; S.lists.push(nl); });
    if (!S.lists.length) S.lists.push(newList({ name: 'Tareas', emoji: '🏠', inbox: true }));
    if (!S.lists.some(l => l.inbox)) S.lists[0].inbox = true;
    for (const t of d.tasks || []) {
      const nt = normTask({ ...t, id: uid(), listId: map[t.listId] || inboxId(), createdBy: cloud.me, attachments: [] });
      for (const a of t.attachments || []) { try { const blob = await fileGet(a.id); if (blob) nt.attachments.push({ ...a, path: await cloud.upload(nt, a.id, blob) }); } catch (e) { console.warn('adjunto', e); } }
      S.tasks.push(nt);
    }
    S.templates = d.templates || []; if (d.settings) STATE_SET.forEach(k => { if (d.settings[k] !== undefined) S.settings[k] = d.settings[k]; });
  }

  /* ---------- tiempo real ---------- */
  function onTask(p) {
    if (p.eventType === 'DELETE') {
      const id = p.old.id, i = S.tasks.findIndex(t => t.id === id);
      if (i >= 0) { S.tasks.splice(i, 1); if (ui.sel === id) ui.sel = null; } delete snap.tasks[id]; persistLocal(); refresh(); return;
    }
    const r = p.new, old = S.tasks.find(t => t.id === r.id), nt = normTask({ ...r.data, id: r.id, listId: r.list_id });
    if (!S.lists.some(l => l.id === r.list_id)) return pullSoon();
    if (old) PERSONAL.forEach(k => { if (old[k] !== undefined) nt[k] = old[k]; });
    if (old && taskJson(old) === taskJson(nt)) return;
    if (old) S.tasks[S.tasks.indexOf(old)] = nt; else S.tasks.push(nt);
    snap.tasks[nt.id] = { j: taskJson(nt), list: nt.listId }; persistLocal(); refresh();
    if (S.settings.gConnected && typeof queueSync === 'function') queueSync(nt.id);
  }
  function onList(p) {
    if (p.eventType === 'DELETE') {
      const id = p.old.id; S.lists = S.lists.filter(l => l.id !== id); S.tasks = S.tasks.filter(t => t.listId !== id);
      delete snap.lists[id]; if (ui.view === 'list:' + id) ui.view = 'myday'; persistLocal(); refresh(); return;
    }
    pullSoon();
  }
  function onNotif(p) {
    const n = p.new; if ((n.to_email || '').toLowerCase() !== cloud.me) return;
    cloud.notifs.unshift(n); cloud.unread++; renderSide(); toast('🔔 ' + n.text);
    if ('Notification' in window && Notification.permission === 'granted') new Notification('Mis Tareas', { body: n.text, icon: 'icon-192.png', tag: n.id });
  }
  function subscribe() {
    sb.channel('db')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks' }, onTask)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'lists' }, onList)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'list_members' }, pullSoon)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications' }, onNotif)
      .subscribe();
    document.addEventListener('visibilitychange', () => { if (!document.hidden) pullSoon(); });
    window.addEventListener('online', () => { push(); pullSoon(); });
  }

  /* ---------- avisos ---------- */
  async function loadNotifs() {
    const { data, error } = await sb.from('notifications').select('*').order('created_at', { ascending: false }).limit(50);
    if (error) return console.warn('notifs', error);
    cloud.notifs = data || []; cloud.unread = cloud.notifs.filter(n => !n.read).length; renderSide();
  }
  cloud.markRead = async () => {
    const ids = cloud.notifs.filter(n => !n.read).map(n => n.id); if (!ids.length) return;
    cloud.notifs.forEach(n => { n.read = true; }); cloud.unread = 0; renderSide();
    const { error } = await sb.from('notifications').update({ read: true }).in('id', ids); if (error) console.warn(error);
  };
  /* Aviso a las demás personas de la lista de cualquier cambio que hago en una tarea compartida.
     Como mucho un aviso por tarea cada 2 minutos, para no llenar la campana mientras se escribe. */
  const lastNote = {};
  function changeNote(t, old) {
    const l = L(t.listId); if (!l || (l.members || []).length < 2) return null;
    if (Date.now() - (lastNote[t.id] || 0) < 120000) return null;
    let text;
    if (!old) { if (t.createdBy !== cloud.me || Date.now() - t.created > 600000) return null; text = `creó: ${t.title}`; }
    else {
      const [ol, o] = JSON.parse(old.j), w = [];
      if (o.done && !t.done) w.push('la reabrió');
      if ((o.wait || '') !== t.wait) w.push(t.wait ? `la dejó en espera de ${t.wait}` : 'la sacó de espera');
      if (o.title !== t.title) w.push('cambió el título');
      if (ol !== t.listId) w.push(`la movió a ${l.name}`);
      if (o.start !== t.start || o.due !== t.due || o.time !== t.time) w.push('cambió las fechas');
      const sd = x => (x.steps || []).filter(s => s.done).length;
      if (sd(o) !== sd(t) || (o.pct || 0) !== (t.pct || 0) || canon(o.assignees) !== canon(t.assignees)) w.push(`avanzó (${prog(t).pct}%)`);
      if ((o.steps || []).length !== t.steps.length) w.push('cambió los pasos');
      if (o.note !== t.note) w.push('editó las notas');
      if ((o.attachments || []).length !== t.attachments.length) w.push('cambió los adjuntos');
      if (!w.length) return null;
      text = `${w.join(', ')}: ${t.title}`;
    }
    lastNote[t.id] = Date.now();
    return { t, text, type: 'change' };
  }
  async function sendChanges(notes) {
    const rows = [];
    notes.forEach(n => (L(n.t.listId)?.members || []).map(m => m.email.toLowerCase()).filter(e => e !== cloud.me)
      .forEach(e => rows.push({ to_email: e, from_email: cloud.me, type: n.type, task_id: n.type === 'del' ? null : n.t.id, text: `${pretty(cloud.me)} ${n.text}` })));
    if (!rows.length) return;
    const { error } = await sb.from('notifications').insert(rows); if (error) console.warn('avisos', error);
  }
  cloud.notify = async (type, t, extra) => {
    const me = cloud.me, l = L(t.listId), members = (l?.members || []).map(m => m.email);
    let to, text;
    if (type === 'assign') { to = extra; text = `${pretty(me)} te asignó: ${t.title}`; }
    else if (type === 'done') { to = [t.createdBy, t.coordinator, l?.ownerEmail, ...t.assignees.map(a => a.email)]; text = `${pretty(me)} completó: ${t.title}`; }
    else { to = [t.coordinator, t.createdBy]; text = `${pretty(me)} terminó su parte de: ${t.title}`; }
    to = [...new Set(to.filter(Boolean).map(e => e.toLowerCase()))].filter(e => e !== me && members.includes(e));
    if (!to.length) return;
    const { error } = await sb.from('notifications').insert(to.map(e => ({ to_email: e, from_email: me, type, task_id: t.id, text })));
    if (error) console.warn('notify', error);
  };

  /* ---------- archivos ---------- */
  cloud.upload = async (t, id, blob) => {
    const path = `${t.listId}/${t.id}/${id}`;
    const { error } = await sb.storage.from('attachments').upload(path, blob, { upsert: true, contentType: blob.type || 'application/octet-stream' });
    if (error) throw error; return path;
  };
  cloud.download = async a => { const { data, error } = await sb.storage.from('attachments').download(a.path); if (error) throw error; return data; };
  cloud.remove = (t, a) => a.path ? sb.storage.from('attachments').remove([a.path]) : null;

  /* ---------- sesión ---------- */
  cloud.logout = async () => { await sb.auth.signOut(); location.reload(); };
  async function start(session) {
    if (started || starting) return; starting = true;
    cloud.me = session.user.email.toLowerCase(); cloud.meId = session.user.id; KEY = 'todo.cloud.' + cloud.meId;
    try { S = JSON.parse(localStorage.getItem(KEY)) || blank(); } catch { S = blank(); }
    S.settings = Object.assign(fresh().settings, S.settings); S.templates ||= []; (S.tasks ||= []).forEach(normTask); S.lists ||= [];
    try { snap = JSON.parse(localStorage.getItem(KEY + '.snap')) || emptySnap(); } catch { snap = emptySnap(); }
    started = true; document.documentElement.classList.remove('needauth'); setStatus('Sincronizando…'); render();
    try { await push(); await pull(); if (!S.lists.length) await firstRun(); setStatus('Sincronizado'); }
    catch (e) { console.warn('start', e); setStatus('Sin conexión'); }
    subscribe(); loadNotifs(); render();
  }
  window.addEventListener('DOMContentLoaded', async () => {
    $('#authGoogle').onclick = () => sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } });
    $('#authMail').onclick = async () => {
      const email = $('#authEmail').value.trim(); if (!email) return;
      const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname } });
      $('#authMsg').textContent = error ? 'Error: ' + error.message : 'Revisa tu correo y abre el enlace.';
    };
    sb.auth.onAuthStateChange((ev, sess) => { if (sess && !started) start(sess); });
    const { data } = await sb.auth.getSession(); if (data?.session) start(data.session);
  });
  cloud._test = { push, pull, pending, get snap() { return snap; }, start };
})();
