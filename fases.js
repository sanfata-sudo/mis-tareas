/* Tablero «Fases de supletorias».
   Cada lista con tareas codificadas (A.1.-, C.-, K.6.-…) cae en la fase de su primera tarea pendiente.
   Arrastrar una tarjeta a otra columna la fija a mano (se guarda en la lista y se comparte); ↺ vuelve a automático. */
// [nombre, qué tareas A…K pertenecen a la fase, color]. Pendientes: tonos cálidos. Publicadas/resueltas: tonos fríos y verde al final.
const FASES = [
  ['Pendiente de convocar', c => c.L <= 'B', '#f2b01e'],
  ['Convocatorias publicadas', c => c.L === 'C', '#22b8cf'],
  ['Pendiente de resolución de Adm. y Excl. Prov.', c => c.L === 'D' && c.n <= 5, '#f08a24'],
  ['Resolución de Adm. y Excl. Prov. publicada', c => (c.L === 'D' && c.n >= 6) || c.L === 'E', '#3b82f6'],
  ['Pendiente de resolución de Adm. y Excl. Def. y Suple Prov.', c => 'FG'.includes(c.L) || (c.L === 'H' && c.n <= 5), '#e4572e'],
  ['Resolución de Adm. y Excl. Def. y Suple Prov. publicada', c => (c.L === 'H' && c.n >= 6) || c.L === 'I', '#7c6cf0'],
  ['Pendiente de resolución de Suple Def.', c => 'JK'.includes(c.L), '#b8431b'],
  ['Resolución de Suple Def. publicada', () => false, '#16a34a'],
];
FASES.forEach(f => { const n = parseInt(f[2].slice(1), 16); f[3] = ((n >> 16) * .299 + ((n >> 8) & 255) * .587 + (n & 255) * .114) > 150 ? '#1b1b1f' : '#fff'; });
const codeOf = t => { const m = t.title.match(/^\s*([A-K])\s*\.\s*(\d+)?\s*\.?\s*-/); return m ? { L: m[1], n: +(m[2] || 0) } : null; };
function faseInfo(l) {
  const ts = S.tasks.filter(t => t.listId === l.id).map(t => ({ t, c: codeOf(t) })).filter(x => x.c)
    .sort((a, b) => a.c.L.localeCompare(b.c.L) || a.c.n - b.c.n);
  if (ts.length < 5) return null;
  const next = ts.find(x => !x.t.done), done = ts.filter(x => x.t.done);
  const auto = next ? FASES.findIndex(f => f[1](next.c)) : FASES.length - 1, manual = Number.isInteger(l.phase);
  return { auto, fase: manual ? l.phase : auto, manual, next: next?.t, done: done.length, total: ts.length,
    pct: Math.round(done.length / ts.length * 100), last: Math.max(0, ...done.map(x => x.t.completedAt || 0)) };
}
function renderFases(m) {
  m.dataset.bg = 'none'; m.style.background = '';
  const items = S.lists.map(l => ({ l, f: faseInfo(l) })).filter(x => x.f);
  const card = ({ l, f }) => {
    const d = f.last ? dayDiff(today(), ymd(new Date(f.last))) : null;
    return `<div class="fcard" draggable="true" data-fl="${l.id}" data-act="faseOpen">
      <div class="fn">${esc(l.emoji || '')} ${esc(l.name)}</div>
      <div class="fx" title="${esc(f.next?.title || '')}">${f.next ? '▸ ' + esc(f.next.title) : '✓ Todo hecho'}</div>
      ${f.next?.wait ? `<div class="waitc">⏸ Espera: ${esc(f.next.wait)}</div>` : ''}
      <div class="tprog">${bar(f.pct)}<span>${f.done}/${f.total}</span></div>
      <div class="fm">${d !== null ? `último paso hace ${d} d` : 'sin empezar'}${f.manual ? ` · 📌 a mano <button class="x" data-act="faseAuto" title="Volver a automático (según las tareas)">↺</button>` : ''}${f.manual && f.auto !== f.fase ? ` <span class="over" title="Según las tareas iría en: ${esc(FASES[f.auto][0])}">≠ tareas</span>` : ''}</div></div>`;
  };
  m.innerHTML = `<div class="mhead"><button class="burger" data-act="burger">☰</button><h1>🧭 Fases de supletorias<span class="sub">${items.length} listas · la fase sale de la primera tarea pendiente (A…K) · arrastra una tarjeta para cambiarla de fase: se marcan las tareas anteriores como hechas (te pide confirmación)</span></h1></div>
    <div class="scroll fboard" id="scroll">${FASES.map((f, i) => { const cs = items.filter(x => x.f.fase === i); return `<section class="fcol" data-fase="${i}" style="--fc:${f[2]};--ft:${f[3]}"><h3><b>${i + 1}</b><span>${esc(f[0])}</span><em>${cs.length}</em></h3>${cs.map(card).join('') || '<div class="hint fempty">—</div>'}</section>`; }).join('')}</div>`;
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act="faseAuto"],[data-act="faseOpen"]'); if (!b) return;
  const l = L(b.closest('[data-fl]').dataset.fl); if (!l) return;
  if (b.dataset.act === 'faseAuto') { e.stopPropagation(); delete l.phase; save(); renderMain(); }
  else { ui.view = 'list:' + l.id; ui.sel = null; render(); }
});
let fdrag = null;
document.addEventListener('dragstart', e => { const c = e.target.closest?.('.fcard'); if (c) { fdrag = c.dataset.fl; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', fdrag); } });
document.addEventListener('dragover', e => { if (!fdrag) return; const col = e.target.closest('.fcol'); document.querySelectorAll('.fcol.drop').forEach(x => x.classList.remove('drop')); if (col) { e.preventDefault(); col.classList.add('drop'); } });
document.addEventListener('drop', e => {
  if (!fdrag) return; const col = e.target.closest('.fcol'), l = L(fdrag); fdrag = null; if (!col || !l) return; e.preventDefault();
  faseMove(l, +col.dataset.fase);
});
// Mover una lista a la fase i: marca como hechas las tareas de las fases anteriores y reabre las de la fase i en adelante (con confirmación y deshacer).
function faseMove(l, i) {
  const f = faseInfo(l); if (!f || i === f.fase) return;
  const cs = S.tasks.filter(t => t.listId === l.id).map(t => { const c = codeOf(t); return c ? { t, k: FASES.findIndex(x => x[1](c)) } : null; }).filter(x => x && x.k >= 0);
  const hacer = cs.filter(x => x.k < i && !x.t.done && canManage(x.t)).map(x => x.t), reabrir = cs.filter(x => x.k >= i && x.t.done && canManage(x.t)).map(x => x.t);
  if ((hacer.length || reabrir.length) && !confirm(`Mover «${l.name.trim()}» a la fase ${i + 1}: ${FASES[i][0]}\n\n• Se marcarán como HECHAS ${hacer.length} tareas (fases anteriores).\n• Se volverán a ABRIR ${reabrir.length} tareas (esta fase en adelante).\n\n¿Continuar?`)) return renderMain();
  const prev = { phase: l.phase, tasks: [...hacer, ...reabrir].map(t => ({ t, done: t.done, at: t.completedAt })) };
  hacer.forEach(t => { t.done = true; t.completedAt = Date.now(); }); reabrir.forEach(t => { t.done = false; t.completedAt = null; });
  if (faseInfo(l).auto === i) delete l.phase; else l.phase = i;
  prev.tasks.forEach(x => queueSync(x.t.id)); save(); renderMain();
  document.querySelector('.alertBar.fm')?.remove();
  const bar = document.createElement('div'); bar.className = 'alertBar fm';
  bar.innerHTML = `<span><b>${esc(l.name.trim())}</b> → fase ${i + 1}${prev.tasks.length ? ` · ${prev.tasks.length} tareas cambiadas` : ''}</span><button data-u>Deshacer</button><button data-x aria-label="Cerrar">✕</button>`;
  bar.onclick = e => {
    if (e.target.dataset.u !== undefined) { prev.tasks.forEach(x => { x.t.done = x.done; x.t.completedAt = x.at; queueSync(x.t.id); }); if (prev.phase === undefined) delete l.phase; else l.phase = prev.phase; save(); render(); toast('Cambio deshecho'); }
    if (e.target.dataset.u !== undefined || e.target.dataset.x !== undefined) bar.remove();
  };
  document.body.appendChild(bar); setTimeout(() => bar.remove(), 20000);
}
document.addEventListener('dragend', () => { fdrag = null; document.querySelectorAll('.fcol.drop').forEach(x => x.classList.remove('drop')); });

/* Vista «Suples»: gráficas y tabla de las supletorias (las mismas listas del tablero de fases). */
const PARADA = 30; // días sin completar ningún paso para considerarla parada
function renderSuples(m) {
  m.dataset.bg = 'none'; m.style.background = '';
  const g = ui.supGrp || '', all = S.lists.map(l => ({ l, f: faseInfo(l) })).filter(x => x.f);
  const items = all.filter(x => !g || (g === 'none' ? !groups().some(z => z.id === lgOf(x.l.id)) : lgOf(x.l.id) === g));
  const days = x => x.f.last ? dayDiff(today(), ymd(new Date(x.f.last))) : null;
  const fin = items.filter(x => x.f.fase === FASES.length - 1).length, curso = items.length - fin;
  const paradas = items.filter(x => x.f.fase < FASES.length - 1 && (days(x) ?? 999) > PARADA);
  const espera = items.filter(x => x.f.next?.wait).length;
  const media = items.length ? Math.round(items.reduce((a, x) => a + x.f.pct, 0) / items.length) : 0;
  const k = (v, l, cls = '') => `<div class="kpi ${cls}"><b>${v}</b><span>${l}</span></div>`;
  const hbar = (name, v, max, label, color = 'var(--viz-s1)', id = '') => `<div class="hb" ${id ? `data-act="faseOpen" data-fl="${id}" style="cursor:pointer"` : ''}><div class="hl" title="${esc(name)}">${esc(name)}</div><div class="ht one"><i style="flex:none;width:${max ? v / max * 100 : 0}%;background:${color}" title="${esc(name)}: ${esc(label)}"></i></div><div class="hv wide">${esc(label)}</div></div>`;
  const porFase = FASES.map((f, i) => items.filter(x => x.f.fase === i).length), mxF = Math.max(1, ...porFase);
  const prog = [...items].sort((a, b) => b.f.pct - a.f.pct);
  const stalled = items.filter(x => x.f.fase < FASES.length - 1).sort((a, b) => (days(b) ?? 999) - (days(a) ?? 999)).slice(0, 15), mxD = Math.max(1, ...stalled.map(x => days(x) ?? 0));
  const grs = [...groups().map(z => [z.id, z.name]), ['none', '(sin grupo)']].map(([id, name]) => { const a = all.filter(x => id === 'none' ? !groups().some(z => z.id === lgOf(x.l.id)) : lgOf(x.l.id) === id); return { name, n: a.length, pct: a.length ? Math.round(a.reduce((s, x) => s + x.f.pct, 0) / a.length) : 0 }; }).filter(r => r.n);
  const sel = `<select id="supGrp"><option value="">Todos</option>${groups().map(z => `<option value="${z.id}" ${g === z.id ? 'selected' : ''}>${esc(z.name)}</option>`).join('')}<option value="none" ${g === 'none' ? 'selected' : ''}>(sin grupo)</option></select>`;
  const vals = k => [...new Set(all.map(x => (x.l[k] || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const optsOf = k => `<option value="">Todos</option>${vals(k).map(v => `<option value="${esc(v)}">${esc(v)}</option>`).join('')}<option value="__none">(sin asignar)</option>`;
  const sit = x => { const d = days(x); return x.f.fase === FASES.length - 1 ? 'fin' : x.f.next?.wait ? 'wait' : (d ?? 999) > PARADA ? 'stop' : 'go'; };
  const row = x => { const d = days(x); return `<tr data-act="faseOpen" data-fl="${x.l.id}" data-fase="${x.f.fase}" data-sit="${sit(x)}" data-dir="${esc(x.l.dir || '')}" data-gp="${esc(x.l.gp || '')}" data-txt="${esc((x.l.name + ' ' + (x.l.dir || '') + ' ' + (x.l.gp || '') + ' ' + (groups().find(z => z.id === lgOf(x.l.id))?.name || '') + ' ' + (x.f.next?.title || '')).toLowerCase())}" style="cursor:pointer"><td>${esc((x.l.emoji || '') + ' ' + x.l.name)}</td><td>${esc(groups().find(z => z.id === lgOf(x.l.id))?.name || '–')}</td><td><input class="sfe" list="dlDir" data-k="dir" data-l="${x.l.id}" value="${esc(x.l.dir || '')}" placeholder="—"></td><td><input class="sfe" list="dlGp" data-k="gp" data-l="${x.l.id}" value="${esc(x.l.gp || '')}" placeholder="—"></td><td><i class="pdot" style="background:${FASES[x.f.fase][2]}"></i>${x.f.fase + 1}. ${esc(FASES[x.f.fase][0])}${x.f.manual ? ' 📌' : ''}</td><td>${esc(x.f.next?.title || '✓ Todo hecho')}${x.f.next?.wait ? ` <span class="waitc">⏸ ${esc(x.f.next.wait)}</span>` : ''}</td><td class="pc">${bar(x.f.pct)}<span>${x.f.pct}%</span></td><td class="${d !== null && d > PARADA && x.f.fase < FASES.length - 1 ? 'over' : ''}">${d === null ? '–' : d + ' d'}</td></tr>`; };
  m.innerHTML = `<div class="mhead"><button class="burger" data-act="burger">☰</button><h1>📈 Suples<span class="sub">${items.length} supletorias · datos sacados de sus tareas A…K</span></h1><div class="tools"><label class="hint">Grupo ${sel}</label><button data-act="view" data-v="fases">🧭 Ver tablero</button></div></div>
  <div class="scroll dash" id="scroll"><div class="dgrid">
    <section class="dcard wide"><div class="kpis">${k(items.length, 'Supletorias')}${k(curso, 'En curso')}${k(fin, 'Finalizadas', 'ok')}${k(paradas.length, `Paradas (+${PARADA} d)`, paradas.length ? 'bad' : '')}${k(espera, 'En espera')}${k(media + '%', 'Progreso medio')}</div><div class="gp"><span>Progreso medio</span><b>${media}%</b></div>${bar(media, 'big')}</section>
    ${card('Supletorias por fase', FASES.map((f, i) => hbar(`${i + 1}. ${f[0]}`, porFase[i], mxF, String(porFase[i]), f[2])).join(''))}
    ${card('Progreso por grupo', grs.map(r => hbar(`${r.name} (${r.n})`, r.pct, 100, r.pct + '%')).join('') || '<p class="hint">Sin datos.</p>')}
    ${card('Progreso por supletoria', prog.map(x => hbar(x.l.name, x.f.pct, 100, `${x.f.done}/${x.f.total}`, 'var(--viz-s1)', x.l.id)).join(''), 'wide')}
    ${card(`Días sin avanzar (las 15 más paradas)`, `<p class="hint">Días desde el último paso completado. En rojo, más de ${PARADA} días.</p>` + stalled.map(x => { const d = days(x); return hbar(x.l.name, d ?? mxD, mxD, d === null ? 'sin empezar' : (d > PARADA ? '! ' : '') + d + ' d', d === null || d > PARADA ? 'var(--viz-late)' : 'var(--viz-todo)', x.l.id); }).join(''), 'wide')}
    ${card('Detalle', `<div class="dfbar sflt"><label>Buscar<input id="sfQ" placeholder="supletoria, grupo o paso…"></label><label>Dirección<select id="sfD">${optsOf('dir')}</select></label><label>Grupo profesional<select id="sfG">${optsOf('gp')}</select></label><label>Fase<select id="sfF"><option value="">Todas</option>${FASES.map((f, i) => `<option value="${i}">${i + 1}. ${esc(f[0])}</option>`).join('')}</select></label><label>Situación<select id="sfS"><option value="">Todas</option><option value="go">En marcha</option><option value="stop">Paradas (+${PARADA} d)</option><option value="wait">En espera</option><option value="fin">Finalizadas</option></select></label><span class="hint" id="sfN"></span></div><datalist id="dlDir">${vals('dir').map(v => `<option value="${esc(v)}">`).join('')}</datalist><datalist id="dlGp">${[...new Set(['A1', 'A2', 'C1', 'C2', 'AP', ...vals('gp')])].map(v => `<option value="${esc(v)}">`).join('')}</datalist><p class="hint">Escribe la Dirección y el Grupo profesional de cada supletoria en la propia tabla; luego podrás filtrar por ellos.</p><div class="tw"><table class="tt"><thead><tr><th>Supletoria</th><th>Grupo</th><th>Dirección</th><th>Grupo profesional</th><th>Fase</th><th>Siguiente paso</th><th>Progreso</th><th>Sin avanzar</th></tr></thead><tbody>${[...items].sort((a, b) => a.f.fase - b.f.fase || a.l.name.localeCompare(b.l.name)).map(row).join('')}</tbody></table></div>`, 'wide')}
  </div></div>`;
  $('#supGrp').onchange = e => { ui.supGrp = e.target.value; renderMain(); };
  // Filtro de la tabla Detalle: oculta filas sin volver a pintar la vista (así no se pierde lo que escribes).
  const sf = ui.supF ||= { q: '', f: '', s: '', d: '', g: '' }; sf.d ??= ''; sf.g ??= ''; $('#sfQ').value = sf.q; $('#sfF').value = sf.f; $('#sfS').value = sf.s; $('#sfD').value = sf.d; $('#sfG').value = sf.g;
  const apply = () => { let n = 0; m.querySelectorAll('tr[data-sit]').forEach(tr => { const ok = (!sf.q || tr.dataset.txt.includes(sf.q.toLowerCase())) && (sf.f === '' || tr.dataset.fase === sf.f) && (!sf.s || tr.dataset.sit === sf.s) && (!sf.d || (sf.d === '__none' ? !tr.dataset.dir : tr.dataset.dir === sf.d)) && (!sf.g || (sf.g === '__none' ? !tr.dataset.gp : tr.dataset.gp === sf.g)); tr.style.display = ok ? '' : 'none'; n += ok; }); $('#sfN').textContent = `${n} de ${items.length}`; };
  $('#sfQ').oninput = e => { sf.q = e.target.value; apply(); }; $('#sfF').onchange = e => { sf.f = e.target.value; apply(); }; $('#sfS').onchange = e => { sf.s = e.target.value; apply(); }; $('#sfD').onchange = e => { sf.d = e.target.value; apply(); }; $('#sfG').onchange = e => { sf.g = e.target.value; apply(); }; apply();
  m.querySelectorAll('input.sfe').forEach(i => {
    i.onclick = e => e.stopPropagation(); i.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') i.blur(); };
    i.onchange = () => { const l = L(i.dataset.l); if (!l) return; l[i.dataset.k] = i.value.trim(); save(); renderMain(); };
  });
}

/* Dentro de una lista de supletoria: menú por fases con las tareas de cada una. Devuelve null si la lista no es una supletoria. */
window.phaseView = (list, all) => {
  const f = faseInfo(list); if (!f) return null;
  const open = i => (ui.phOpen ||= {})[list.id + ':' + i] ?? (i === f.fase);
  const g = FASES.map(() => []), other = [], otherDone = [];
  all.forEach(t => { const c = codeOf(t), i = c ? FASES.findIndex(x => x[1](c)) : -1; if (i >= 0) g[i].push({ t, c }); else (t.done ? otherDone : other).push(t); });
  g.forEach(a => a.sort((p, q) => p.c.L.localeCompare(q.c.L) || p.c.n - q.c.n));
  const vis = i => g[i].length || i === f.fase, st = i => `--fc:${FASES[i][2]};--ft:${FASES[i][3]}`;
  const chips = FASES.map((x, i) => { if (!vis(i)) return ''; const p = g[i].filter(z => !z.t.done).length; return `<button class="phchip ${i === f.fase ? 'cur' : ''}" style="${st(i)}" data-act="phGo" data-i="${i}" title="${esc(x[0])}"><i></i>${i + 1}<small>${p ? p + ' pend.' : g[i].length ? '✓' : ''}</small></button>`; }).join('');
  const secs = FASES.map((x, i) => {
    if (!vis(i)) return ''; const a = g[i], d = a.filter(z => z.t.done).length, o = open(i);
    return `<section class="phs ${i === f.fase ? 'cur' : ''}" id="ph${i}" style="${st(i)}"><div class="phh" data-act="phOpen" data-i="${i}"><span class="car">${o ? '▾' : '▸'}</span><b>${i + 1}</b><span class="phn">${esc(x[0])}</span>${i === f.fase ? '<em>fase actual</em>' : ''}<span class="phc">${a.length ? d + '/' + a.length : ''}</span></div>${o ? (a.map(z => row(z.t)).join('') || `<div class="hint phe">${i === FASES.length - 1 ? '✓ Proceso terminado.' : 'Sin tareas en esta fase.'}</div>`) : ''}</section>`;
  }).join('');
  const oth = other.length ? `<div class="secH">Otras tareas <span class="ct">${other.length}</span></div>` + other.map(t => row(t)).join('') : '';
  return { html: `<div class="phbar">${chips}</div>${secs}${oth}`, otherDone };
};
