import { newCard, outcomes, fmtDelta } from './fsrs.js';

export function start(P) {
const MAXT = 5, PROMOTE_DAYS = 14, MONTHLY = 30, H = 36e5, DAY = 864e5;
const DEF_CATS = ['Emozioni', 'Filosofia', 'Politica', 'Folklore'];
const FILE = 'lessico.json', BAK = 'lessico.bak.json', ICON = 'ic_stat_lessico', ICOL = '#C3112E';
const $ = (s, r = document) => r.querySelector(s);
const TYPES = { short: 'testo breve', long: 'testo lungo', list: 'elenco' };
{ const st = document.createElement('style'); st.textContent = `
.ctxc{border:1.5px solid var(--line);border-radius:12px;padding:10px;margin-bottom:10px;display:grid;gap:8px}
.ctxh{display:flex;gap:6px}.ctxc textarea.field{min-height:60px}
.xf{margin-top:14px;padding-top:10px;border-top:1px dashed var(--line)}.xf p{margin:4px 0}
.fieldrow{flex-wrap:wrap}.fieldrow>span{flex:1 1 100%}.catrow small{color:var(--mute);font-weight:500}
.toggle.sm{font-weight:500;font-size:15px;min-height:40px;margin-right:auto}
.dbox select{width:100%;margin-bottom:14px}`; document.head.appendChild(st); }
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const dstr = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const today = () => dstr(new Date());
const endOfToday = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime(); };
const fmtDate = s => { if (!s) return ''; const p = s.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }); };
const fmtWhen = t => { if (t <= Date.now()) return 'ora'; if (t < endOfToday()) return 'oggi alle ' + new Date(t).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
  if (t < endOfToday() + DAY) return 'domani'; return new Date(t).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }); };
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const norm = s => String(s || '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const coll = new Intl.Collator('it', { sensitivity: 'base' });
const clean = o => JSON.parse(JSON.stringify(o));
const FS = P.Filesystem, DATA = P.Directory.Data, CACHE = P.Directory.Cache, UTF8 = P.Encoding.UTF8;

let words = new Map(), meta = defMeta(), base = '', loaded = false;
const ui = { tab: 'oggi', scope: 'raccolta', cat: '', q: '', mode: 'parole', rev: new Set(), open: null, openName: '', extra: new Set(), review: null };
function defMeta() { return { cats: [...DEF_CATS], days: [], notif: { on: true, h: 19, m: 0 }, ret: 0.9, bak: '', fields: [{ id: 'etym', name: 'Etimologia', type: 'long', back: true }], ctxBack: true }; }
const validField = f => f && typeof f.id === 'string' && /^[\w-]{1,40}$/.test(f.id) && typeof f.name === 'string' && ['short', 'long', 'list'].includes(f.type);

/* ---------- helpers ---------- */
const all = () => [...words.values()];
const by = s => all().filter(w => w.status === s).sort((a, b) => coll.compare(a.w || '', b.w || ''));
const active = w => (w.status === 'allenamento' || w.status === 'allenata') && w.fs;
const ready = w => !!((w.def || '').trim() && (w.ex || []).some(e => (e || '').trim()));
const dueList = () => all().filter(w => active(w) && w.fs.due <= Date.now());
const laterToday = () => all().filter(w => active(w) && w.fs.due > Date.now() && w.fs.due < endOfToday()).sort((a, b) => a.fs.due - b.fs.due);
const cfList = v => Array.isArray(v) ? v.map(String) : (v ? [String(v)] : []);
const cfText = v => Array.isArray(v) ? v.join('\n') : (typeof v === 'string' ? v : '');
function cfHas(w, f) { if (ui.extra.has('cf:' + f.id)) return true; return cfList((w.cf || {})[f.id]).some(x => x.trim()); }
const extraText = w => [...Object.values(w.cf || {}).flatMap(cfList), ...(w.ctx || []).flatMap(c => [c.a, c.s, c.f])].filter(Boolean).join(' ');
const usedToday = w => (w.uses || []).some(u => u.d === today());
function maskRe(word) {
  const parts = String(word || '').trim().split(/\s+/).filter(Boolean).map(p => {
    const s = p.length > 5 ? p.slice(0, -2) : p.length > 3 ? p.slice(0, -1) : p;
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\p{L}*'; });
  if (!parts.length) return null;
  try { return new RegExp('(?<!\\p{L})' + parts.join('\\s+'), 'giu'); } catch (e) { return null; }
}
function maskHTML(text, word) {
  const re = maskRe(word), t = String(text || '');
  if (!re) return esc(t);
  let out = '', last = 0;
  t.replace(re, (m, off) => { out += esc(t.slice(last, off)) + '<span class="mask">…</span>'; last = off + m.length; return m; });
  return out + esc(t.slice(last));
}
function imgSrc(img) {
  if (!img) return '';
  if (img.file && base) return P.Capacitor.convertFileSrc(base.replace(/\/$/, '') + '/' + img.file);
  if (typeof img.data === 'string' && img.data.startsWith('data:image/')) return img.data;
  return '';
}
function streak() {
  const s = new Set(meta.days || []); let n = 0; const d = new Date();
  if (!s.has(dstr(d))) d.setDate(d.getDate() - 1);
  while (s.has(dstr(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
function wordOfDay(list) {
  if (!list.length) return null;
  const ids = list.map(w => w.id).sort(); let h = 0;
  for (const c of today()) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return words.get(ids[h % ids.length]);
}
let tt; function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 2600); }
function setNote(m) { $('#note').textContent = m; }

/* ---------- archivio sul telefono ---------- */
let saveT = null, saving = false, again = false;
function setSaving(on) { $('#savest').textContent = on ? 'Salvo…' : (loaded ? 'Salvato' : ''); }
function save() { if (!loaded) return; setSaving(true); clearTimeout(saveT); saveT = setTimeout(flush, 500); schedNotif(); }
const snapshot = () => JSON.stringify({ app: 'lessico-vivo', v: 2, meta, words: all() });
async function flush() {
  clearTimeout(saveT);
  if (saving) { again = true; return; }
  saving = true;
  try { await FS.writeFile({ path: FILE, directory: DATA, encoding: UTF8, data: snapshot() }); }
  catch (e) { toast('Salvataggio non riuscito'); }
  saving = false;
  if (again) { again = false; return flush(); }
  setSaving(false);
}
function migrate(w) {
  if (!w || typeof w.id !== 'string' || typeof w.w !== 'string') return null;
  if (!['raccolta', 'allenamento', 'allenata'].includes(w.status)) w.status = 'raccolta';
  if ((w.status === 'allenamento' || w.status === 'allenata') && (!w.fs || typeof w.fs.due !== 'number')) w.fs = newCard(Date.now());
  delete w.step; delete w.due;
  w.ex = Array.isArray(w.ex) ? w.ex : []; w.cats = Array.isArray(w.cats) ? w.cats : [];
  w.cf = (w.cf && typeof w.cf === 'object' && !Array.isArray(w.cf)) ? w.cf : {};
  w.ctx = Array.isArray(w.ctx) ? w.ctx.filter(c => c && typeof c === 'object') : [];
  return w;
}
function applyData(d) {
  words = new Map();
  for (const x of (d.words || [])) { const w = migrate(x); if (w) words.set(w.id, w); }
  const m = d.meta || {};
  meta = { ...defMeta(), ...m, notif: { ...defMeta().notif, ...(m.notif || {}) } };
  if (!Array.isArray(meta.cats)) meta.cats = [...DEF_CATS];
  if (!Array.isArray(meta.days)) meta.days = [];
  meta.fields = Array.isArray(meta.fields) ? meta.fields.filter(validField) : defMeta().fields;
  if (typeof meta.ctxBack !== 'boolean') meta.ctxBack = true;
}
async function load() {
  try { base = (await FS.getUri({ path: '', directory: DATA })).uri; } catch (e) { base = ''; }
  for (const path of [FILE, BAK]) {
    try { const r = await FS.readFile({ path, directory: DATA, encoding: UTF8 }); applyData(JSON.parse(r.data)); return true; }
    catch (e) { /* prova il prossimo */ }
  }
  return false;
}
async function dailyBackup() {
  if (meta.bak === today() || !words.size) return;
  try { await FS.writeFile({ path: BAK, directory: DATA, encoding: UTF8, data: snapshot() }); meta.bak = today(); save(); } catch (e) {}
}

/* ---------- notifiche ---------- */
let nT; function schedNotif() { clearTimeout(nT); nT = setTimeout(reschedule, 1500); }
const notifPerm = async () => { try { return (await P.LocalNotifications.checkPermissions()).display; } catch (e) { return 'denied'; } };
async function reschedule() {
  const LN = P.LocalNotifications; if (!LN) return;
  try {
    const pend = await LN.getPending();
    if (pend.notifications.length) await LN.cancel({ notifications: pend.notifications.map(n => ({ id: n.id })) });
    if (!meta.notif.on || await notifPerm() !== 'granted') return;
    const now = Date.now(), act = all().filter(active), out = [];
    const soon = act.filter(w => w.fs.due > now + 60e3 && w.fs.due - now < DAY && w.fs.ivl === 0).sort((a, b) => a.fs.due - b.fs.due);
    const groups = [];
    for (const w of soon) { const g = groups[groups.length - 1]; if (g && w.fs.due - g.t < 15 * 60e3) g.ws.push(w); else groups.push({ t: w.fs.due, ws: [w] }); }
    groups.slice(0, 20).forEach((g, i) => out.push({ id: 1000 + i, title: 'È ora di ripassare',
      body: g.ws.map(w => w.w).join(', '), schedule: { at: new Date(g.t + 60e3), allowWhileIdle: true }, smallIcon: ICON, iconColor: ICOL }));
    const tr = act.filter(w => w.status === 'allenamento');
    for (let d = 0; d < 30; d++) {
      const dt = new Date(); dt.setDate(dt.getDate() + d); dt.setHours(meta.notif.h, meta.notif.m, 0, 0);
      const t = dt.getTime(); if (t <= now + 60e3) continue;
      const n = act.filter(w => w.fs.due <= t).length;
      let body;
      if (n) body = n + (n === 1 ? ' parola da ripassare' : ' parole da ripassare') + '. Poi usane una in una frase.';
      else if (tr.length) body = 'Usa «' + tr[d % tr.length].w + '» in una frase, oggi.';
      else body = 'Scegli qualche parola da allenare: bastano dieci minuti.';
      out.push({ id: 2000 + d, title: 'Lessico vivo', body, schedule: { at: dt, allowWhileIdle: true }, smallIcon: ICON, iconColor: ICOL });
    }
    if (out.length) await LN.schedule({ notifications: out });
  } catch (e) { console.warn('notifiche', e); }
}
async function askNotif() {
  try {
    const p = await notifPerm();
    if (p === 'prompt' || p === 'prompt-with-rationale') await P.LocalNotifications.requestPermissions();
  } catch (e) {}
  schedNotif();
}

/* ---------- logica di studio ---------- */
const capFor = w => w.status === 'allenata' ? MONTHLY : 36500;
function startTraining(w, force) {
  if (!ready(w)) { toast('Prima aggiungi una definizione e almeno un esempio.'); return false; }
  if (!force && by('allenamento').length >= MAXT) { toast('Hai già 5 parole in allenamento: liberane un posto.'); return false; }
  w.status = 'allenamento'; w.fs = newCard(Date.now()); w.started = today();
  save(); toast('«' + w.w + '» è in allenamento'); return true;
}
function checkPromote(w) {
  if (w.status === 'allenamento' && w.fs && w.fs.ivl >= PROMOTE_DAYS && (w.uses || []).length >= 3) {
    w.status = 'allenata'; w.since = today();
    if (w.fs.ivl > MONTHLY) { w.fs.ivl = MONTHLY; const d = new Date(); w.fs.due = new Date(d.getFullYear(), d.getMonth(), d.getDate() + MONTHLY).getTime(); }
    toast('«' + w.w + '» ora è tua: passa in Allenate');
  }
}
function rate(w, g) {
  const now = Date.now();
  w.fs = outcomes(w.fs, now, meta.ret, capFor(w))[g - 1];
  if (w.status === 'allenata' && g === 1) { w.status = 'allenamento'; toast('«' + w.w + '» torna in allenamento'); }
  checkPromote(w);
  w.last = today();
  if (!(meta.days || []).includes(today())) meta.days = [...(meta.days || []), today()].slice(-400);
  save();
}
async function markUsed(w) {
  const n = await dialog({ title: 'Hai usato «' + w.w + '»', text: 'Dove o come? (facoltativo)', input: '', ok: 'Salva' });
  if (n === null) return;
  w.uses = [...(w.uses || []), { d: today(), n: String(n).trim() }];
  checkPromote(w); save();
  if (w.status !== 'allenata') toast('Usi: ' + w.uses.length + ' su 3');
  render(); if (ui.open === w.id) renderSheet();
}

/* ---------- viste ---------- */
function render() {
  $('#today').textContent = new Date().toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
  const due = dueList().length; $('#dueb').innerHTML = due ? '<span class="badge">' + due + '</span>' : '';
  document.querySelectorAll('nav.tabs button').forEach(b => { if (b.dataset.tab === ui.tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  if (!loaded) { $('#view').innerHTML = ''; return; }
  const v = $('#view'), a = document.activeElement, fid = a && a.id, pos = a && a.selectionStart;
  v.innerHTML = ui.tab === 'oggi' ? vOggi() : ui.tab === 'raccolta' ? vRaccolta() : ui.tab === 'allenamento' ? vAllenamento() : vAllenate();
  if (fid && $('#' + fid)) { const el = $('#' + fid); el.focus(); try { el.setSelectionRange(pos, pos); } catch (e) {} }
}
function vOggi() {
  const due = dueList(), tr = by('allenamento'), ok = by('allenata'), rac = by('raccolta'), later = laterToday();
  const dm = due.filter(w => w.status === 'allenata').length, dt = due.length - dm;
  const next = all().filter(active).map(w => w.fs.due).filter(t => t > Date.now()).sort((a, b) => a - b)[0];
  const wod = wordOfDay(tr), readyN = rac.filter(ready).length;
  let sub;
  if (due.length) sub = [dt ? dt + ' in allenamento' : '', dm ? dm + ' di revisione mensile' : ''].filter(Boolean).join(' · ');
  else if (next) sub = 'Per ora hai finito. Prossimo ripasso: ' + fmtWhen(next) + '.';
  else sub = 'Metti qualche parola in allenamento per cominciare.';
  if (due.length && later.length) sub += ' Più tardi: ' + later.length + '.';
  return `<div class="icard hero"><p class="k">Da ripassare ora</p><p class="big">${due.length}</p><p class="sub">${esc(sub)}</p>
  ${due.length ? '<button class="btn primary" data-act="start">Inizia il ripasso</button>' : (tr.length < MAXT ? '<button class="btn" data-tab="allenamento">Scegli le parole da allenare</button>' : '')}</div>
  ${wod ? `<div class="use"><p class="k">Da usare oggi, a voce o per iscritto</p>
    <button class="w" data-act="open" data-id="${esc(wod.id)}">${esc(wod.w)}</button>
    <p>${esc(wod.when || wod.def || '')}</p>
    ${usedToday(wod) ? '<p class="done">Usata oggi. Ottimo.</p>' : `<button class="btn" data-act="used" data-id="${esc(wod.id)}">L'ho usata</button>`}</div>` : ''}
  ${tr.length < MAXT && readyN ? `<p class="lede" style="margin-top:20px">Hai ${MAXT - tr.length} ${MAXT - tr.length === 1 ? 'posto libero' : 'posti liberi'} in allenamento e ${readyN} ${readyN === 1 ? 'parola pronta' : 'parole pronte'} in raccolta.</p>` : ''}
  <div class="stats"><span><b>${rac.length}</b>in raccolta</span><span><b>${tr.length}/${MAXT}</b>in allenamento</span><span><b>${ok.length}</b>allenate</span><span><b>${streak()}</b>${streak() === 1 ? 'giorno' : 'giorni'} di fila</span></div>`;
}
function filtered() {
  const q = norm(ui.q);
  return all().filter(w => (ui.scope === 'tutte' || w.status === 'raccolta') && (!ui.cat || (w.cats || []).includes(ui.cat))
    && (!q || norm(w.w).includes(q) || norm(w.def).includes(q) || norm(extraText(w)).includes(q))).sort((a, b) => coll.compare(a.w || '', b.w || ''));
}
const tagName = { raccolta: 'Raccolta', allenamento: 'In allenamento', allenata: 'Allenata' };
const initial = w => (norm(w.w)[0] || '#').toUpperCase().replace(/[^A-Z]/, '#');
function listHTML() {
  let ws = filtered();
  if (ui.mode === 'definizioni') {
    const without = ws.filter(w => !(w.def || '').trim()).length; ws = ws.filter(w => (w.def || '').trim());
    if (!ws.length) return `<p class="empty">Nessuna parola con definizione${ui.cat || ui.q ? ' in questo filtro' : ''}.</p>`;
    return `<p class="count">${ws.length} ${ws.length === 1 ? 'definizione' : 'definizioni'} · tocca per scoprire la parola</p>
    <ul class="list">${ws.map(w => { const on = ui.rev.has(w.id); return `<li class="di${on ? ' on' : ''}"><button class="wi" data-act="reveal" data-id="${esc(w.id)}" aria-expanded="${on}">${maskHTML(w.def, w.w)}<span class="ans">${esc(w.w)}</span></button>${on ? `<button class="link" data-act="open" data-id="${esc(w.id)}">Apri la scheda</button>` : ''}</li>`; }).join('')}</ul>
    ${without ? `<p class="legend">${without} senza definizione non ${without === 1 ? 'compare' : 'compaiono'}.</p>` : ''}`;
  }
  if (!ws.length) return words.size ? '<p class="empty">Nessuna parola qui.</p>' : '<p class="empty">Scrivi la prima parola qui sopra,<br>oppure importa il tuo elenco da <button class="link" data-act="more">Altro</button>.</p>';
  let html = `<p class="count">${ws.length} ${ws.length === 1 ? 'parola' : 'parole'}</p><ul class="list">`, cur = '';
  for (const w of ws) {
    const L = initial(w); if (L !== cur) { cur = L; html += `<li class="lh" aria-hidden="true">${esc(L)}</li>`; }
    html += `<li><button class="wi" data-act="open" data-id="${esc(w.id)}"><span class="wt">${esc(w.w)}</span>${w.status === 'raccolta' && ready(w) ? '<span class="dot" title="Pronta per l\'allenamento"></span>' : ''}${ui.scope === 'tutte' && w.status !== 'raccolta' ? `<span class="tag">${tagName[w.status] || ''}</span>` : ''}</button></li>`;
  }
  return html + '</ul>' + (ws.some(w => w.status === 'raccolta' && ready(w)) ? '<p class="legend"><span class="dot"></span> pronta per l\'allenamento</p>' : '');
}
function vRaccolta() {
  const b = all().filter(w => ui.scope === 'tutte' || w.status === 'raccolta');
  const cnt = c => b.filter(w => (w.cats || []).includes(c)).length;
  return `<form class="add" id="addf"><input id="addi" placeholder="Nuova parola" autocomplete="off" autocapitalize="none" spellcheck="false" enterkeyhint="done" aria-label="Nuova parola"><button class="btn primary">Aggiungi</button></form>
  <div class="filters">
    <input type="search" id="q" placeholder="Cerca parole, definizioni, campi" value="${esc(ui.q)}" aria-label="Cerca">
    <div class="segrow">
      <div class="seg" role="group" aria-label="Quali parole"><button data-act="scope" data-v="raccolta" aria-pressed="${ui.scope === 'raccolta'}">Raccolta</button><button data-act="scope" data-v="tutte" aria-pressed="${ui.scope === 'tutte'}">Tutte</button></div>
      <div class="seg" role="group" aria-label="Vista"><button data-act="mode" data-v="parole" aria-pressed="${ui.mode === 'parole'}">Parole</button><button data-act="mode" data-v="definizioni" aria-pressed="${ui.mode === 'definizioni'}">Definizioni</button></div>
    </div>
    <div class="chips" role="group" aria-label="Categorie"><button class="chip" data-act="cat" data-v="" aria-pressed="${!ui.cat}">Tutte<span>${b.length}</span></button>${meta.cats.map(c => `<button class="chip" data-act="cat" data-v="${esc(c)}" aria-pressed="${ui.cat === c}">${esc(c)}<span>${cnt(c)}</span></button>`).join('')}</div>
  </div>
  <div id="list">${listHTML()}</div>`;
}
function pips(w) {
  const i = w.fs ? w.fs.ivl : 0, n = i >= PROMOTE_DAYS ? 3 : i >= 7 ? 2 : i >= 3 ? 1 : 0;
  return `<span class="pips" aria-label="Ricordo ${n} su 3">${[1, 2, 3].map(k => `<i class="${n >= k ? 'f' : ''}"></i>`).join('')}</span>`;
}
function vAllenamento() {
  const tr = by('allenamento'), rd = by('raccolta').filter(ready);
  return `<h2>In allenamento ${tr.length}/${MAXT}</h2>
  <p class="lede">Una parola passa in Allenate quando il ripasso arriva a 14 giorni e l'hai usata 3 volte in contesti veri.</p>
  ${tr.length ? `<ul class="list tl">${tr.map(w => `<li><button class="wi" data-act="open" data-id="${esc(w.id)}"><span class="wt">${esc(w.w)}</span><span class="prog">${pips(w)}<span>Usi ${(w.uses || []).length}/3</span><span>Ripasso: ${esc(fmtWhen(w.fs.due))}</span></span></button></li>`).join('')}</ul>` : '<p class="empty">Nessuna parola in allenamento.</p>'}
  ${tr.length < MAXT ? `<h3>Pronte dalla raccolta</h3>${rd.length ? `<ul class="list ready">${rd.map(w => `<li><button class="wi" data-act="open" data-id="${esc(w.id)}"><span class="wt">${esc(w.w)}</span></button><button class="btn" data-act="train" data-id="${esc(w.id)}">Allena</button></li>`).join('')}</ul>` : '<p class="lede">Nessuna parola pronta. In Raccolta apri una parola e aggiungi definizione ed esempio.</p>'}` : ''}`;
}
function vAllenate() {
  const ok = by('allenata');
  return `<h2>Allenate</h2><p class="lede">Le parole che sono diventate tue. Tornano nel ripasso almeno una volta al mese: se non la ricordi, rientra in allenamento.</p>
  ${ok.length ? `<ul class="list">${ok.map(w => `<li><button class="wi" data-act="open" data-id="${esc(w.id)}"><span class="wt">${esc(w.w)}</span><span class="tag">Ripasso ${esc(fmtWhen(w.fs.due))}</span></button></li>`).join('')}</ul>` : '<p class="empty">Ancora nessuna. Arriveranno dall\'allenamento.</p>'}`;
}

/* ---------- scheda ---------- */
function openSheet(id) {
  const w = words.get(id); if (!w) return;
  ui.open = id; ui.openName = w.w; ui.extra = new Set();
  const s = $('#sheet'); s.hidden = false; renderSheet(); s.scrollTop = 0;
}
function closeSheet() {
  const w = words.get(ui.open);
  if (w && !(w.w || '').trim()) { w.w = ui.openName; save(); }
  if (w) { const before = JSON.stringify(w);
    w.ex = (w.ex || []).filter(e => (e || '').trim()); w.links = (w.links || []).filter(l => (l || '').trim());
    w.ctx = (w.ctx || []).filter(c => [c.a, c.s, c.f].some(x => (x || '').trim()));
    const cf = {}; for (const [k, v] of Object.entries(w.cf || {})) { if (Array.isArray(v)) { const l = v.filter(x => (x || '').trim()); if (l.length) cf[k] = l; } else if ((v || '').trim()) cf[k] = v; }
    w.cf = cf; if (JSON.stringify(w) !== before) save(); }
  ui.open = null; $('#sheet').hidden = true; render();
}
function has(w, f) { if (ui.extra.has(f)) return true; const v = w[f]; return Array.isArray(v) ? v.length > 0 : f === 'img' ? !!v : !!(v && String(v).trim()); }
function renderSheet() {
  const w = words.get(ui.open); if (!w) { $('#sheet').hidden = true; return; }
  const s = $('#sheet'), st = s.scrollTop, ex = (w.ex && w.ex.length) ? w.ex : [''];
  const yg = 'https://youglish.com/pronounce/' + encodeURIComponent((w.w || '').trim()) + '/italian';
  const wk = 'https://it.wiktionary.org/wiki/' + encodeURIComponent((w.w || '').trim());
  let act = '';
  if (w.status === 'raccolta') act = `<button class="btn primary" data-act="train" data-id="${esc(w.id)}" ${ready(w) ? '' : 'aria-disabled="true"'}>Metti in allenamento</button>`;
  else if (w.status === 'allenamento') act = `<button class="btn" data-act="used" data-id="${esc(w.id)}">L'ho usata</button><button class="btn" data-act="toraccolta">Rimetti in raccolta</button>`;
  else act = `<button class="btn" data-act="used" data-id="${esc(w.id)}">L'ho usata</button><button class="btn" data-act="retrain">Riporta in allenamento</button>`;
  const opt = [['when', 'Quando la userei'], ['syn', 'Sinonimi'], ['ant', 'Contrari'], ['ctx', 'Contesti d\'uso'], ['links', 'Link'], ['img', 'Immagine']].filter(([f]) => !has(w, f))
    .concat(meta.fields.filter(f => !cfHas(w, f)).map(f => ['cf:' + f.id, f.name]));
  const src = imgSrc(w.img);
  s.innerHTML = `<div class="ovbar"><button class="link" data-act="close">‹ Chiudi</button><span class="t" id="sst">Le modifiche si salvano da sole</span></div>
  <div class="ovin">
    <input class="hw" data-f="w" value="${esc(w.w)}" aria-label="Parola" autocapitalize="none" spellcheck="false">
    <div class="srow"><span class="pill ${esc(w.status)}">${tagName[w.status] || ''}</span>
      <a class="ext" href="${esc(yg)}">YouGlish ↗</a>
      <a class="ext" href="${esc(wk)}">Wikizionario ↗</a></div>
    <div class="srow">${act}</div>
    ${w.status === 'raccolta' && !ready(w) ? '<p class="legend">Per allenarla servono definizione ed esempio.</p>' : ''}
    ${w.status === 'allenamento' ? `<p class="legend">${pips(w)} Usi ${(w.uses || []).length}/3 · Ripasso ${esc(fmtWhen(w.fs.due))}</p>` : ''}
    ${w.status === 'allenata' ? `<p class="legend">Prossimo ripasso: ${esc(fmtWhen(w.fs.due))}</p>` : ''}
    <div class="sec"><label class="k" for="f-def">Definizione, a parole tue</label><textarea class="field" id="f-def" data-f="def" rows="3">${esc(w.def || '')}</textarea></div>
    <div class="sec"><span class="k">Esempi</span>${ex.map((e, i) => `<div class="exrow"><textarea class="field" data-ex="${i}" rows="2" aria-label="Esempio ${i + 1}" placeholder="${i === 0 ? 'La frase in cui l\'hai trovata, o una tua' : ''}">${esc(e)}</textarea>${ex.length > 1 || e ? `<button class="x" data-act="rmex" data-i="${i}" aria-label="Togli esempio">×</button>` : ''}</div>`).join('')}
      <button class="link" data-act="addex">+ Aggiungi esempio</button></div>
    ${has(w, 'when') ? `<div class="sec"><label class="k" for="f-when">Quando la userei</label><textarea class="field" id="f-when" data-f="when" rows="2" placeholder="In quale situazione mi serve?">${esc(w.when || '')}</textarea></div>` : ''}
    ${has(w, 'syn') ? `<div class="sec"><label class="k" for="f-syn">Sinonimi</label><input class="field" id="f-syn" data-f="syn" value="${esc(w.syn || '')}"></div>` : ''}
    ${has(w, 'ant') ? `<div class="sec"><label class="k" for="f-ant">Contrari</label><input class="field" id="f-ant" data-f="ant" value="${esc(w.ant || '')}"></div>` : ''}
    ${has(w, 'ctx') ? ctxHTML(w) : ''}
    ${meta.fields.map(f => cfHas(w, f) ? cfHTML(w, f) : '').join('')}
    <div class="sec"><span class="k">Categorie</span><div class="chips wrap">${meta.cats.map(c => `<button class="chip" data-act="tcat" data-c="${esc(c)}" aria-pressed="${(w.cats || []).includes(c)}">${esc(c)}</button>`).join('')}<button class="chip" data-act="newcat" style="border-style:dashed">+ Nuova</button></div></div>
    ${has(w, 'links') ? `<div class="sec"><span class="k">Link</span>${((w.links && w.links.length) ? w.links : ['']).map((l, i) => `<div class="exrow"><input class="field" type="url" data-link="${i}" value="${esc(l)}" placeholder="https://…" aria-label="Link ${i + 1}">${/^https:\/\//i.test(l) ? `<a class="ext" href="${esc(l)}" aria-label="Apri link">↗</a>` : ''}<button class="x" data-act="rmlink" data-i="${i}" aria-label="Togli link">×</button></div>`).join('')}<button class="link" data-act="addlink">+ Aggiungi link</button></div>` : ''}
    ${has(w, 'img') ? `<div class="sec imgbox"><span class="k">Immagine</span>${src ? `<img src="${esc(src)}" alt="Immagine per ${esc(w.w)}">` : ''}
      <span class="btn filebtn">${src ? 'Cambia immagine' : 'Scegli immagine'}<input type="file" accept="image/*" id="imgin" aria-label="Scegli immagine"></span>
      ${src ? '<button class="link" data-act="rmimg" style="margin-left:12px">Rimuovi</button>' : ''}</div>` : ''}
    ${(w.uses || []).length ? `<div class="sec"><span class="k">Usi reali (${w.uses.length})</span><ul class="uses">${w.uses.slice().reverse().map(u => `<li><time>${esc(fmtDate(u.d))}</time>${esc(u.n || '')}</li>`).join('')}</ul></div>` : ''}
    ${opt.length ? `<div class="addrow">${opt.map(([f, l]) => `<button class="chip" data-act="addf" data-f="${esc(f)}">+ ${esc(l)}</button>`).join('')}</div>` : ''}
    <div class="dangerz"><button class="btn danger" data-act="del">Elimina parola</button></div>
  </div>`;
  s.scrollTop = st;
  const fi = $('#imgin'); if (fi) fi.onchange = () => { if (fi.files[0]) setImage(fi.files[0], w); };
}
function ctxHTML(w) {
  const list = (w.ctx && w.ctx.length) ? w.ctx : [{}];
  return `<div class="sec"><span class="k">Contesti d'uso</span>${list.map((c, i) => `<div class="ctxc"><div class="ctxh"><input class="field" data-ctx="${i}" data-k="a" value="${esc(c.a || '')}" placeholder="Ambito: politica, letterario, ironico…" aria-label="Ambito ${i + 1}"><button class="x" data-act="rmctx" data-i="${i}" aria-label="Togli contesto">×</button></div>
    <textarea class="field" data-ctx="${i}" data-k="s" rows="2" placeholder="In che accezione si usa qui" aria-label="Accezione ${i + 1}">${esc(c.s || '')}</textarea>
    <textarea class="field" data-ctx="${i}" data-k="f" rows="2" placeholder="Frase d'esempio (facoltativa)" aria-label="Frase ${i + 1}">${esc(c.f || '')}</textarea></div>`).join('')}
    <button class="link" data-act="addctx">+ Aggiungi contesto</button></div>`;
}
function cfHTML(w, f) {
  const v = (w.cf || {})[f.id], id = 'cf-' + f.id;
  if (f.type === 'list') {
    const l = cfList(v).length ? cfList(v) : [''];
    return `<div class="sec"><span class="k">${esc(f.name)}</span>${l.map((x, i) => `<div class="exrow"><input class="field" data-cfl="${esc(f.id)}" data-i="${i}" value="${esc(x)}" aria-label="${esc(f.name)} ${i + 1}">${l.length > 1 || x ? `<button class="x" data-act="rmcfl" data-c="${esc(f.id)}" data-i="${i}" aria-label="Togli">×</button>` : ''}</div>`).join('')}
      <button class="link" data-act="addcfl" data-c="${esc(f.id)}">+ Aggiungi</button></div>`;
  }
  const t = cfText(v);
  return `<div class="sec"><label class="k" for="${esc(id)}">${esc(f.name)}</label>${f.type === 'long'
    ? `<textarea class="field" id="${esc(id)}" data-cf="${esc(f.id)}" rows="3">${esc(t)}</textarea>`
    : `<input class="field" id="${esc(id)}" data-cf="${esc(f.id)}" value="${esc(t)}">`}</div>`;
}
function backExtras(w) {
  let h = '';
  for (const f of meta.fields) {
    if (!f.back) continue;
    const items = cfList((w.cf || {})[f.id]).filter(x => x.trim());
    if (items.length) h += `<div class="xf"><p class="k">${esc(f.name)}</p>${items.map(x => `<p>${esc(x)}</p>`).join('')}</div>`;
  }
  if (meta.ctxBack) {
    const cs = (w.ctx || []).filter(c => [c.a, c.s, c.f].some(x => (x || '').trim()));
    if (cs.length) h += `<div class="xf"><p class="k">Contesti d'uso</p>${cs.map(c => `<p>${c.a ? `<b>${esc(c.a)}</b>` : ''}${c.a && c.s ? ' · ' : ''}${esc(c.s || '')}${c.f ? `<br><i>«${esc(c.f)}»</i>` : ''}</p>`).join('')}</div>`;
  }
  return h;
}
function shrink(file, max, q) { return new Promise((res, rej) => { const img = new Image(), u = URL.createObjectURL(file);
  img.onload = () => { const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u); res(c.toDataURL('image/jpeg', q)); };
  img.onerror = () => { URL.revokeObjectURL(u); rej(new Error('img')); }; img.src = u; }); }
async function delImg(img) { if (img && img.file) { try { await FS.deleteFile({ path: img.file, directory: DATA }); } catch (e) {} } }
async function setImage(file, w) {
  $('#sst').textContent = 'Salvo l\'immagine…';
  try {
    const d = await shrink(file, 1000, 0.82), path = 'img/' + w.id + '-' + Date.now().toString(36) + '.jpg';
    await FS.writeFile({ path, directory: DATA, data: d.split(',')[1], recursive: true });
    const old = w.img; w.img = { file: path }; save(); delImg(old);
  } catch (e) { toast('Non sono riuscito a salvare l\'immagine'); }
  if (ui.open === w.id) renderSheet();
}

/* ---------- ripasso ---------- */
function startReview() {
  const q = dueList().map(w => w.id); for (let i = q.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [q[i], q[j]] = [q[j], q[i]]; }
  ui.review = { q, i: 0, shown: false }; $('#rev').hidden = false; renderReview();
}
function renderReview() {
  const r = ui.review, el = $('#rev');
  const bar = `<div class="ovbar"><button class="link" data-act="endrev">‹ Esci</button><span class="t">${Math.min(r.i + 1, r.q.length)} di ${r.q.length}</span></div>`;
  if (r.i >= r.q.length) { const later = laterToday().length; el.innerHTML = bar + `<div class="ovin"><div class="icard hero"><p class="k">Ripasso finito</p><p class="big">${r.q.length}</p><p class="sub">${r.q.length === 1 ? 'carta ripassata' : 'carte ripassate'}.${later ? ' Ne ritroverai ' + later + ' più tardi: ti avviso io.' : ''} Ora prova a usare una parola in una frase vera.</p><button class="btn primary" data-act="endrev">Torna a Oggi</button></div></div>`; return; }
  const w = words.get(r.q[r.i]); if (!w || !w.fs) { r.i++; return renderReview(); }
  const ex = (w.ex || []).filter(e => (e || '').trim()), src = imgSrc(w.img), now = Date.now();
  const oc = outcomes(w.fs, now, meta.ret, capFor(w)), lab = ['No', 'Con fatica', 'Bene', 'Facile'];
  el.innerHTML = bar + `<div class="ovin"><div class="icard"><p class="k">${w.status === 'allenata' ? 'Ripasso mensile' : 'Allenamento'} · qual è la parola?</p>
    <p class="def">${maskHTML(w.def, w.w)}</p>
    ${w.when ? `<p class="when">Quando: ${maskHTML(w.when, w.w)}</p>` : ''}
    ${src ? `<img src="${esc(src)}" alt="">` : ''}
    ${r.shown ? `<p class="ans">${esc(w.w)}</p>${ex.map(e => `<p class="ex">«${esc(e)}»</p>`).join('')}${backExtras(w)}` : (ex[0] ? `<p class="ex">«${maskHTML(ex[0], w.w)}»</p>` : '')}
  </div>
  ${r.shown ? `<div class="rate">${oc.map((o, i) => `<button class="btn${i === 2 ? ' primary' : ''}" data-act="rate" data-v="${i + 1}">${lab[i]}<small>${esc(fmtDelta(o, now))}</small></button>`).join('')}</div>`
    : '<div class="rate one"><button class="btn primary" data-act="show">Mostra la parola</button></div>'}
  <p class="count" style="margin-top:14px">Prima di girare la carta, prova a dirla ad alta voce in una frase tua.</p></div>`;
}

/* ---------- altro ---------- */
async function renderMore() {
  const m = $('#more'), perm = await notifPerm();
  let exact = null; try { if (P.LocalNotifications.checkExactNotificationSetting) exact = (await P.LocalNotifications.checkExactNotificationSetting()).exact_alarm; } catch (e) {}
  const hh = pad(meta.notif.h) + ':' + pad(meta.notif.m);
  m.innerHTML = `<div class="ovbar"><button class="link" data-act="closemore">‹ Chiudi</button><span class="t"></span></div><div class="ovin">
  <h2>Altro</h2>
  <h3>Promemoria</h3>
  ${perm === 'granted' ? '' : `<p class="note">Le notifiche sono disattivate per l'app.</p><p><button class="btn" data-act="askperm">Attiva le notifiche</button></p>`}
  <label class="toggle"><input type="checkbox" id="non" ${meta.notif.on ? 'checked' : ''}> Avvisami per i ripassi e ogni giorno</label>
  <p class="row"><label for="nhour">Promemoria quotidiano alle</label> <input class="field small" type="time" id="nhour" value="${hh}"></p>
  ${exact === 'denied' ? `<p class="lede">Gli avvisi tra un'ora possono arrivare in ritardo. Per averli puntuali consenti "Sveglie e promemoria".</p><p><button class="btn" data-act="exact">Consenti avvisi puntuali</button></p>` : ''}
  <h3>Ripasso</h3>
  <p class="row"><label for="ret">Quanto vuoi ricordare</label>
  <select class="field small" id="ret">${[[0.85, '85% · meno ripassi'], [0.9, '90% · consigliato'], [0.95, '95% · più ripassi']].map(([v, l]) => `<option value="${v}" ${meta.ret === v ? 'selected' : ''}>${l}</option>`).join('')}</select></p>
  <h3>Campi della scheda</h3><p class="lede">Compaiono tra i «+» di ogni parola. «Nel ripasso» li mostra dopo aver girato la carta.</p>
  <ul class="list">
    <li class="catrow fieldrow"><span>Contesti d'uso <small>· ambito, accezione, frase</small></span><label class="toggle sm"><input type="checkbox" id="ctxb" ${meta.ctxBack ? 'checked' : ''}> Nel ripasso</label></li>
    ${meta.fields.map((f, i) => `<li class="catrow fieldrow"><span>${esc(f.name)} <small>· ${TYPES[f.type]}</small></span><label class="toggle sm"><input type="checkbox" data-fback="${i}" ${f.back ? 'checked' : ''}> Nel ripasso</label><button class="link" data-act="rnfield" data-i="${i}">Rinomina</button><button class="link" data-act="rmfield" data-i="${i}">Elimina</button></li>`).join('')}
  </ul>
  <p><button class="btn" data-act="newfield">+ Nuovo campo</button></p>
  <h3>Importa il tuo elenco</h3><p class="lede">Incolla una parola per riga. Puoi scrivere anche <i>parola: definizione</i>. Le doppie vengono saltate.</p>
  <textarea class="field" id="imp" rows="6" placeholder="tergiversare&#10;ineffabile: che non si può esprimere a parole"></textarea>
  <p><button class="btn primary" data-act="import">Aggiungi alla raccolta</button></p>
  <h3>Categorie</h3>
  <ul class="list">${meta.cats.map((c, i) => `<li class="catrow"><span>${esc(c)}</span><button class="link" data-act="rncat" data-i="${i}">Rinomina</button><button class="link" data-act="rmcat" data-i="${i}">Elimina</button></li>`).join('')}</ul>
  <p><button class="btn" data-act="newcat">+ Nuova categoria</button></p>
  <h3>Backup</h3><p class="lede">Le parole restano sul telefono. Prima di disinstallare l'app o cambiare telefono, esporta un backup e salvalo su Drive o nei file. Le immagini non entrano nel backup.</p>
  <p class="btns"><button class="btn" data-act="export">Esporta backup</button><span class="btn filebtn">Importa da file<input type="file" accept=".json,application/json,text/plain" id="impfile"></span></p>
  <textarea class="field" id="rest" rows="3" placeholder="Oppure incolla qui il testo di un backup (anche quello del prototipo web)"></textarea>
  <p><button class="btn" data-act="restore">Ripristina dal testo</button></p>
  <p class="legend">${words.size} parole in tutto.</p>
  </div>`;
  $('#impfile').onchange = e => { const f = e.target.files[0]; if (!f) return; const rd = new FileReader(); rd.onload = () => restore(String(rd.result)); rd.readAsText(f); };
  $('#non').onchange = e => { meta.notif.on = e.target.checked; save(); };
  $('#nhour').onchange = e => { const [h, mi] = String(e.target.value || '19:00').split(':').map(Number); if (!isNaN(h)) { meta.notif.h = h; meta.notif.m = mi || 0; save(); toast('Promemoria alle ' + pad(h) + ':' + pad(mi || 0)); } };
  $('#ret').onchange = e => { meta.ret = Number(e.target.value); save(); };
  $('#ctxb').onchange = e => { meta.ctxBack = e.target.checked; save(); };
  m.querySelectorAll('[data-fback]').forEach(cb => { cb.onchange = () => { const f = meta.fields[+cb.dataset.fback]; if (f) { f.back = cb.checked; save(); } }; });
}
function parseLines(t) {
  return t.split(/\r?\n/).map(l => l.replace(/\[\[|\]\]/g, '').replace(/^\s*(?:[-*•]\s*)?(?:\[[ xX]\]\s*)?(?:\d+[.)]\s*)?/, '').trim()).filter(Boolean).map(l => {
    const m = l.match(/^(.+?)\s*(?::|\s[-–—]\s)\s*(.+)$/); return m ? { w: m[1].trim(), def: m[2].trim() } : { w: l }; });
}
function exists(name) { const n = norm(name); return all().find(w => norm(w.w) === n); }
function newWord(name, def) { const w = { id: newId(), w: name, status: 'raccolta', created: Date.now(), ex: [], cats: ui.cat ? [ui.cat] : [], cf: {}, ctx: [] }; if (def) w.def = def; words.set(w.id, w); return w; }
async function restore(text) {
  let data; try { data = JSON.parse(text); } catch (e) { toast('Il testo non è un backup valido'); return; }
  if (!data || !Array.isArray(data.words)) { toast('Il testo non è un backup valido'); return; }
  if (!await dialog({ title: 'Ripristinare ' + data.words.length + ' parole?', text: 'Le parole già presenti con lo stesso identificativo verranno sovrascritte.', ok: 'Ripristina' })) return;
  let n = 0;
  for (const x of data.words) { if (x && typeof x.id === 'string' && /^[\w.~:@+-]{1,100}$/.test(x.id)) { const w = migrate(clean(x)); if (w) { words.set(w.id, w); n++; } } }
  if (data.meta && Array.isArray(data.meta.fields)) for (const f of data.meta.fields) if (validField(f) && !meta.fields.some(x => x.id === f.id)) meta.fields.push({ id: f.id, name: f.name, type: f.type, back: !!f.back });
  if (data.meta && Array.isArray(data.meta.cats)) meta.cats = [...new Set([...meta.cats, ...data.meta.cats.filter(c => typeof c === 'string')])];
  save(); const r = $('#rest'); if (r) r.value = ''; toast(n + ' parole ripristinate'); renderMore(); render();
}
async function exportBackup() {
  const name = 'lessico-vivo-' + today() + '.json';
  try {
    await FS.writeFile({ path: name, directory: CACHE, encoding: UTF8, data: snapshot() });
    const { uri } = await FS.getUri({ path: name, directory: CACHE });
    await P.Share.share({ title: 'Backup Lessico vivo', files: [uri] });
  } catch (e) { if (!/cancel/i.test(String(e && e.message))) toast('Esportazione non riuscita'); }
}

/* ---------- finestre ---------- */
let dlgDone = null;
function dialog({ title, text, input, select, ok = 'OK', danger }) { return new Promise(res => {
  const d = $('#dlg');
  d.innerHTML = `<div class="dbox" role="dialog" aria-modal="true" aria-label="${esc(title)}"><h3>${esc(title)}</h3>${text ? `<p>${esc(text)}</p>` : ''}${input !== undefined ? `<input class="field" id="dlgi" value="${esc(input)}">` : ''}${select ? `<select class="field" id="dlgs">${select.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('')}</select>` : ''}<div class="drow"><button class="btn" data-r="0">Annulla</button><button class="btn ${danger ? 'danger' : 'primary'}" data-r="1">${esc(ok)}</button></div></div>`;
  d.hidden = false; const i = $('#dlgi'), sl = $('#dlgs'), val = () => sl ? [i ? i.value : '', sl.value] : (i ? i.value : true); setTimeout(() => (i || d.querySelector('[data-r="1"]')).focus(), 30);
  const done = v => { d.hidden = true; d.onclick = null; d.onkeydown = null; dlgDone = null; res(v); };
  dlgDone = () => done(null);
  d.onclick = e => { const b = e.target.closest('[data-r]'); if (b) done(b.dataset.r === '1' ? val() : null); else if (e.target === d) done(null); };
  d.onkeydown = e => { if (e.key === 'Escape') done(null); if (e.key === 'Enter' && i && e.target === i) { e.preventDefault(); done(val()); } };
}); }
function closeMore() { $('#more').hidden = true; render(); }
function endReview() { $('#rev').hidden = true; ui.review = null; ui.tab = 'oggi'; render(); }
function goBack() {
  if (dlgDone) return dlgDone();
  if (!$('#rev').hidden) return endReview();
  if (!$('#sheet').hidden) return closeSheet();
  if (!$('#more').hidden) return closeMore();
  if (ui.tab !== 'oggi') { ui.tab = 'oggi'; render(); return; }
  try { P.App.minimizeApp(); } catch (e) {}
}

/* ---------- eventi ---------- */
document.addEventListener('click', async e => {
  const ext = e.target.closest('a.ext');
  if (ext) { e.preventDefault(); const url = ext.getAttribute('href'); if (/^https:\/\//i.test(url)) { try { await P.Browser.open({ url }); } catch (er) { window.open(url, '_system'); } } return; }
  const tb = e.target.closest('[data-tab]');
  if (tb) { ui.tab = tb.dataset.tab; render(); window.scrollTo(0, 0); return; }
  const b = e.target.closest('[data-act]'); if (!b) return;
  const a = b.dataset.act, id = b.dataset.id, w = id ? words.get(id) : words.get(ui.open);
  switch (a) {
    case 'open': openSheet(id); break;
    case 'close': closeSheet(); break;
    case 'scope': ui.scope = b.dataset.v; render(); break;
    case 'mode': ui.mode = b.dataset.v; ui.rev.clear(); render(); break;
    case 'cat': ui.cat = b.dataset.v; render(); break;
    case 'reveal': ui.rev.has(id) ? ui.rev.delete(id) : ui.rev.add(id); $('#list').innerHTML = listHTML(); break;
    case 'train': if (w && startTraining(w)) { render(); if (ui.open) renderSheet(); } break;
    case 'toraccolta': if (w) { w.status = 'raccolta'; delete w.fs; save(); renderSheet(); } break;
    case 'retrain': if (w) { if (by('allenamento').length >= MAXT) { toast('Allenamento pieno: liberane un posto.'); break; } w.status = 'allenamento'; w.fs = newCard(Date.now()); save(); renderSheet(); } break;
    case 'used': if (w) markUsed(w); break;
    case 'addex': if (w) { w.ex = [...(w.ex && w.ex.length ? w.ex : ['']), '']; renderSheet(); const t = document.querySelectorAll('#sheet [data-ex]'); t[t.length - 1].focus(); } break;
    case 'rmex': if (w) { w.ex = (w.ex || []).filter((_, i) => i !== +b.dataset.i); save(); renderSheet(); } break;
    case 'addlink': if (w) { w.links = [...(w.links && w.links.length ? w.links : ['']), '']; ui.extra.add('links'); renderSheet(); } break;
    case 'rmlink': if (w) { w.links = (w.links || []).filter((_, i) => i !== +b.dataset.i); save(); renderSheet(); } break;
    case 'addf': { ui.extra.add(b.dataset.f); renderSheet(); const k = b.dataset.f, f = k === 'links' ? $('#sheet [data-link]') : k === 'ctx' ? $('#sheet [data-ctx]') : k.startsWith('cf:') ? $('#sheet #cf-' + k.slice(3)) || $('#sheet [data-cfl="' + k.slice(3) + '"]') : $('#sheet #f-' + k); if (f) f.focus(); break; }
    case 'addctx': if (w) { w.ctx = [...(w.ctx && w.ctx.length ? w.ctx : [{}]), {}]; ui.extra.add('ctx'); renderSheet(); const t = document.querySelectorAll('#sheet [data-ctx][data-k=a]'); t[t.length - 1].focus(); } break;
    case 'rmctx': if (w) { w.ctx = (w.ctx || []).filter((_, i) => i !== +b.dataset.i); save(); renderSheet(); } break;
    case 'addcfl': if (w) { const c = b.dataset.c, l = cfList((w.cf || {})[c]); w.cf = { ...(w.cf || {}), [c]: [...(l.length ? l : ['']), ''] }; ui.extra.add('cf:' + c); renderSheet(); const t = document.querySelectorAll('#sheet [data-cfl="' + c + '"]'); t[t.length - 1].focus(); } break;
    case 'rmcfl': if (w) { const c = b.dataset.c; w.cf = { ...(w.cf || {}), [c]: cfList((w.cf || {})[c]).filter((_, i) => i !== +b.dataset.i) }; save(); renderSheet(); } break;
    case 'newfield': { const r = await dialog({ title: 'Nuovo campo', text: 'Il nome e il tipo di contenuto.', input: '', select: [['short', 'Testo breve'], ['long', 'Testo lungo'], ['list', 'Elenco di voci']], ok: 'Crea' });
      if (!r) break; const name = (r[0] || '').trim(); if (!name) break;
      if (meta.fields.some(f => norm(f.name) === norm(name))) { toast('Esiste già un campo con questo nome'); break; }
      meta.fields = [...meta.fields, { id: 'f' + newId(), name, type: r[1], back: false }]; save(); renderMore(); toast('Campo «' + name + '» creato'); break; }
    case 'rnfield': { const f = meta.fields[+b.dataset.i]; if (!f) break; const n = await dialog({ title: 'Rinomina campo', input: f.name, ok: 'Rinomina' }); const v = (n || '').trim();
      if (!v || v === f.name) break; if (meta.fields.some(x => x !== f && norm(x.name) === norm(v))) { toast('Esiste già'); break; }
      f.name = v; save(); renderMore(); break; }
    case 'rmfield': { const f = meta.fields[+b.dataset.i]; if (!f) break;
      if (!await dialog({ title: 'Eliminare il campo «' + f.name + '»?', text: 'Il campo e quello che contiene verranno tolti da tutte le parole.', ok: 'Elimina', danger: true })) break;
      meta.fields = meta.fields.filter(x => x !== f); all().forEach(x => { if (x.cf && f.id in x.cf) delete x.cf[f.id]; }); save(); renderMore(); break; }
    case 'tcat': if (w) { const c = b.dataset.c, s = new Set(w.cats || []); s.has(c) ? s.delete(c) : s.add(c); w.cats = [...s]; save(); renderSheet(); } break;
    case 'newcat': { const n = await dialog({ title: 'Nuova categoria', input: '', ok: 'Crea' }); const v = (n || '').trim(); if (!v) break;
      if (!meta.cats.some(c => norm(c) === norm(v))) { meta.cats = [...meta.cats, v]; save(); }
      if (ui.open && words.get(ui.open)) { const ww = words.get(ui.open); ww.cats = [...new Set([...(ww.cats || []), meta.cats.find(c => norm(c) === norm(v))])]; save(); renderSheet(); }
      if (!$('#more').hidden) renderMore(); break; }
    case 'rmimg': if (w) { const old = w.img; delete w.img; save(); delImg(old); renderSheet(); } break;
    case 'del': if (w && await dialog({ title: 'Eliminare «' + w.w + '»?', text: 'La scheda e i suoi progressi andranno persi.', ok: 'Elimina', danger: true })) {
      const old = w.img; words.delete(w.id); save(); delImg(old); ui.open = null; $('#sheet').hidden = true; render(); toast('Parola eliminata'); } break;
    case 'start': startReview(); break;
    case 'show': ui.review.shown = true; renderReview(); break;
    case 'rate': { const ww = words.get(ui.review.q[ui.review.i]); if (ww) rate(ww, +b.dataset.v); ui.review.i++; ui.review.shown = false; renderReview(); $('#rev').scrollTop = 0; break; }
    case 'endrev': endReview(); break;
    case 'more': await renderMore(); $('#more').hidden = false; $('#more').scrollTop = 0; break;
    case 'closemore': closeMore(); break;
    case 'askperm': try { await P.LocalNotifications.requestPermissions(); } catch (er) {} if ((await notifPerm()) !== 'granted') toast('Attivale dalle impostazioni del telefono: App → Lessico vivo → Notifiche'); schedNotif(); renderMore(); break;
    case 'exact': try { await P.LocalNotifications.changeExactNotificationSetting(); } catch (er) {} break;
    case 'import': { const items = parseLines($('#imp').value); let n = 0, skip = 0;
      for (const it of items) { if (exists(it.w)) { skip++; continue; } const nw = newWord(it.w, it.def); nw.cats = []; n++; }
      if (!n) { toast(skip ? 'Erano già tutte presenti' : 'Non ho trovato parole'); break; }
      $('#imp').value = ''; save(); toast(n + ' parole aggiunte' + (skip ? ', ' + skip + ' già presenti' : '')); renderMore(); break; }
    case 'rncat': { const i = +b.dataset.i, old = meta.cats[i]; const n = await dialog({ title: 'Rinomina categoria', input: old, ok: 'Rinomina' }); const v = (n || '').trim();
      if (!v || v === old) break; if (meta.cats.some((c, j) => j !== i && norm(c) === norm(v))) { toast('Esiste già'); break; }
      meta.cats = meta.cats.map((c, j) => j === i ? v : c);
      all().forEach(x => { if ((x.cats || []).includes(old)) x.cats = x.cats.map(c => c === old ? v : c); });
      if (ui.cat === old) ui.cat = v; save(); renderMore(); break; }
    case 'rmcat': { const i = +b.dataset.i, old = meta.cats[i];
      if (!await dialog({ title: 'Eliminare «' + old + '»?', text: 'Le parole restano, perdono solo questa categoria.', ok: 'Elimina', danger: true })) break;
      meta.cats = meta.cats.filter((_, j) => j !== i);
      all().forEach(x => { if ((x.cats || []).includes(old)) x.cats = x.cats.filter(c => c !== old); });
      if (ui.cat === old) ui.cat = ''; save(); renderMore(); break; }
    case 'export': exportBackup(); break;
    case 'restore': restore($('#rest').value); break;
  }
});
document.addEventListener('submit', e => {
  if (e.target.id !== 'addf') return; e.preventDefault();
  const i = $('#addi'), v = i.value.trim(); if (!v) return;
  const ex = exists(v); if (ex) { toast('«' + ex.w + '» è già nella tua raccolta'); i.value = ''; return; }
  newWord(v); save(); i.value = ''; render(); $('#addi').focus(); toast('Aggiunta: ' + v);
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'q') { ui.q = t.value; $('#list').innerHTML = listHTML(); return; }
  if (!t.closest('#sheet')) return;
  const w = words.get(ui.open); if (!w) return;
  if (t.dataset.f) { w[t.dataset.f] = t.value; if (t.dataset.f !== 'w' && t.dataset.f !== 'def') ui.extra.add(t.dataset.f); }
  else if (t.dataset.ex !== undefined) { const ex = (w.ex && w.ex.length) ? [...w.ex] : ['']; ex[+t.dataset.ex] = t.value; w.ex = ex; }
  else if (t.dataset.cf !== undefined) { w.cf = { ...(w.cf || {}), [t.dataset.cf]: t.value }; ui.extra.add('cf:' + t.dataset.cf); }
  else if (t.dataset.cfl !== undefined) { const c = t.dataset.cfl, l = cfList((w.cf || {})[c]); const a = l.length ? [...l] : ['']; a[+t.dataset.i] = t.value; w.cf = { ...(w.cf || {}), [c]: a }; ui.extra.add('cf:' + c); }
  else if (t.dataset.ctx !== undefined) { const l = (w.ctx && w.ctx.length) ? w.ctx.map(c => ({ ...c })) : [{}]; l[+t.dataset.ctx][t.dataset.k] = t.value; w.ctx = l; ui.extra.add('ctx'); }
  else if (t.dataset.link !== undefined) { const l = (w.links && w.links.length) ? [...w.links] : ['']; l[+t.dataset.link] = t.value; w.links = l; ui.extra.add('links'); }
  else return;
  save();
  const tb = $('#sheet [data-act=train]');
  if (tb) { if (ready(w)) tb.removeAttribute('aria-disabled'); else tb.setAttribute('aria-disabled', 'true'); }
});
document.addEventListener('keydown', e => {
  if (!$('#dlg').hidden) return;
  if (ui.review && !$('#rev').hidden) {
    if (!ui.review.shown && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); ui.review.shown = true; renderReview(); }
    else if (ui.review.shown && ['1', '2', '3', '4'].includes(e.key)) { const b = document.querySelectorAll('#rev [data-act="rate"]')[+e.key - 1]; if (b) b.click(); }
    else if (e.key === 'Escape') endReview();
    return;
  }
  if (e.key === 'Escape') goBack();
});

try { P.App.addListener('backButton', goBack); } catch (e) {}
try { P.App.addListener('appStateChange', s => { if (s.isActive) { render(); if (ui.review) renderReview(); schedNotif(); dailyBackup(); } else { flush(); } }); } catch (e) {}
try { P.LocalNotifications.addListener('localNotificationActionPerformed', () => { if (!ui.review) { ui.tab = 'oggi'; render(); } }); } catch (e) {}
setInterval(() => { if (!ui.review && $('#sheet').hidden && ui.tab === 'oggi' && !document.activeElement.matches('input,textarea')) render(); }, 60e3);

render();
(async () => {
  await load();
  loaded = true; setNote(''); setSaving(false); render();
  dailyBackup();
  askNotif();
})();
}
