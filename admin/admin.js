import { CMS_URL, CMS_KEY } from '/js/cms-config.js?v=20261225e';
import { BGS, bgOf, esc, services, situations, stories, faqs, safeHttps } from '/js/cms-render.js?v=20261225e';

const PHONE = /^0\d{8,9}$/, MAIL = /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/;
const KINDS = {
  story: { name: 'סיפורי הצלחה', one: 'סיפור', add: 'סיפור חדש', title: (d) => d.from, intro: 'מאיפה הלקוח התחיל, ולאן הגיע.',
    note: 'לכתוב בלי שם משפחה, מספר תיק או פרט אחר שאפשר לזהות לפיו את הלקוח.',
    fields: [['from', 'הגיע עם', 'משפט קצר. למשל: זימון לוועדה ורישיון מושהה', 90, 1], ['to', 'סיים עם', 'התוצאה, במשפט עובדתי אחד', 90, 1], ['quote', 'משפט מהלקוח', 'לא חובה. במילים של הלקוח, בלי מירכאות', 400, 0, 1], ['name', 'שם הלקוח', 'לא חובה. שם פרטי מספיק', 40, 0]], consent: true },
  faq: { name: 'שאלות נפוצות', one: 'שאלה', add: 'שאלה חדשה', title: (d) => d.q, intro: 'השאלה הראשונה ברשימה מופיעה פתוחה באתר.',
    fields: [['q', 'השאלה', 'כמו שלקוח היה שואל אותה', 140, 1], ['a', 'התשובה', 'שתיים עד ארבע שורות', 900, 1, 1]] },
  situation: { name: 'מה קרה לכם?', one: 'מצב', add: 'מצב חדש', title: (d) => d.title, intro: 'הלקוח בוחר את המצב שלו ומקבל תשובה ראשונה.',
    fields: [['title', 'המצב', 'במילים של הלקוח. למשל: צברתי נקודות', 50, 1], ['meaning', 'מה זה אומר', 'הסבר קצר במילים פשוטות', 500, 1, 1], ['now', 'מה עושים עכשיו', 'הצעד הראשון, וממה להימנע', 500, 1, 1], ['prepare', 'מה להכין לפגישה', 'שלושה או ארבעה דברים להביא', 500, 0, 1]] },
  service: { name: 'תחומי טיפול', one: 'תחום', fixed: true, title: (d) => d.title, intro: 'אפשר לערוך את הטקסט של כל תחום. השמות והמספר נקבעים בעיצוב.',
    fields: [['text', 'הטקסט בכרטיס', 'עד שתי שורות', 130, 1, 1]] },
  contact: { name: 'פרטי קשר', one: 'פרטי הקשר', fixed: true, single: true, title: () => 'פרטי קשר', intro: 'מתעדכנים בכל עמודי האתר.',
    fields: [['phone', 'טלפון ווואטסאפ', 'למשל: 052-1234567', 14, 1, 0, 'tel'], ['email', 'מייל שמוצג באתר', 'לא משנה לאן מגיעות הפניות מהטופס', 80, 1, 0, 'email'], ['google', 'קישור לביקורות בגוגל', 'לא חובה. כשיש קישור, מופיע כפתור בסקשן סיפורי ההצלחה', 400, 0, 0, 'url']] },
};
const ORDER = ['story', 'faq', 'situation', 'service', 'contact'];

function realApi() {
  const sb = window.supabase.createClient(CMS_URL, CMS_KEY);
  const ok = ({ data, error }) => { if (error) throw error; return data; };
  return {
    needsPassword: /type=(invite|recovery)/.test(location.hash),
    session: async () => (await sb.auth.getSession()).data.session,
    isAdmin: async () => ok(await sb.rpc('is_admin')),
    signIn: async (email, password) => ok(await sb.auth.signInWithPassword({ email, password })),
    reset: async (email) => ok(await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + '/admin/' })),
    setPassword: async (password) => ok(await sb.auth.updateUser({ password })),
    signOut: () => sb.auth.signOut(),
    list: async () => ok(await sb.from('items').select('*').order('sort')),
    add: async (row) => ok(await sb.from('items').insert(row).select().single()),
    save: async (id, patch) => ok(await sb.from('items').update(patch).eq('id', id).select().single()),
  };
}
const api = window.__API__ || realApi();
const $ = (s, r = document) => r.querySelector(s), app = $('#app');
let items = [], flush = async () => {};

const same = (a, b) => { const n = (o) => JSON.stringify(Object.entries(o || {}).filter(([k, v]) => v && k !== 'consent').sort()); return n(a) === n(b); };
const strip = (d) => Object.fromEntries(Object.entries(d).filter(([k]) => k !== 'consent').map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v]));
const state = (x) => x.status === 'published' ? (same(strip(x.draft), x.live) ? ['published', 'באתר'] : ['changed', 'יש שינוי שלא עלה']) : x.status === 'hidden' ? ['', 'מוסתר'] : ['', 'טיוטה'];
const of = (k) => items.filter((x) => x.kind === k && x.status !== 'trash').sort((a, b) => a.sort - b.sort);
let tt; const toast = (m) => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 4000); };
const fail = (e) => { console.error(e); toast('משהו לא עבד. בדקי את החיבור לאינטרנט ונסי שוב.'); };
const put = (row) => { const i = items.findIndex((x) => x.id === row.id); i < 0 ? items.push(row) : (items[i] = row); return row; };
const show = (html) => { app.innerHTML = html; scrollTo(0, 0); app.focus({ preventScroll: true }); };
function ask(title, body, yes) {
  return new Promise((res) => {
    const d = document.createElement('dialog');
    d.innerHTML = `<h2>${title}</h2><p>${body}</p><form method="dialog" class="acts" style="margin:0"><button class="btn main" value="y">${yes}</button><button class="btn" value="">ביטול</button></form>`;
    document.body.append(d); d.onclose = () => { res(d.returnValue === 'y'); d.remove(); }; d.showModal();
  });
}

/* ---------- כניסה ---------- */
function login() {
  $('#topnav').innerHTML = '';
  show(`<h1>כניסה לניהול האתר</h1><form id="f" novalidate><div><label for="e">מייל</label><input id="e" type="email" dir="ltr" autocomplete="username" required></div>
  <div><label for="p">סיסמה</label><input id="p" type="password" dir="ltr" autocomplete="current-password" required></div><p class="err" role="alert"></p>
  <button class="btn main">כניסה</button><button type="button" class="link" id="forgot">שכחתי סיסמה</button></form>`);
  $('#f').onsubmit = async (ev) => { ev.preventDefault(); const b = $('#f .main'); b.disabled = true; $('.err').textContent = '';
    try { await api.signIn($('#e').value.trim(), $('#p').value); await start(); } catch (e) { b.disabled = false; $('.err').textContent = e?.status === 400 ? 'המייל או הסיסמה לא נכונים.' : 'לא הצלחנו להתחבר. נסי שוב בעוד רגע.'; } };
  $('#forgot').onclick = async () => { const m = $('#e').value.trim(); if (!MAIL.test(m)) { $('.err').textContent = 'כתבי קודם את המייל שלך למעלה.'; $('#e').focus(); return; }
    try { await api.reset(m); toast('אם המייל רשום אצלנו, נשלח אליו קישור לבחירת סיסמה חדשה.'); } catch (e) { fail(e); } };
}
function newPassword() {
  show(`<h1>בחירת סיסמה</h1><p class="muted">לפחות 8 תווים. כדאי לשמור אותה בטלפון או בדפדפן.</p><form id="f" novalidate><div><label for="p">סיסמה חדשה</label><input id="p" type="password" dir="ltr" autocomplete="new-password"></div><p class="err" role="alert"></p><button class="btn main">שמירה וכניסה</button></form>`);
  $('#f').onsubmit = async (ev) => { ev.preventDefault(); const v = $('#p').value; if (v.length < 8) { $('.err').textContent = 'הסיסמה קצרה מדי. צריך לפחות 8 תווים.'; return; }
    try { await api.setPassword(v); api.needsPassword = false; history.replaceState(null, '', location.pathname); await start(); } catch (e) { $('.err').textContent = 'הסיסמה לא נשמרה. נסי סיסמה אחרת.'; } };
}

/* ---------- הצגה והסתרה של סקשן שלם ---------- */
const secs = () => items.find((x) => x.kind === 'sections');
const isOn = (k) => secs()?.live?.[k] !== false;
const live = (k) => of(k).some((x) => x.status === 'published');
const toggle = (k) => (KINDS[k].single || !secs() ? '' : `<button class="sw" role="switch" aria-checked="${isOn(k)}" aria-label="הצגת הסקשן ${KINDS[k].name} באתר" data-sw="${k}"><span aria-hidden="true">${isOn(k) ? 'מוצג' : 'מוסתר'}</span><i></i></button>`);
let swBusy = Promise.resolve();
const saveSecs = async (next) => { const s = secs(), old = s.live; s.live = next; try { put(await api.save(s.id, { draft: next, live: next })); } catch (e) { s.live = old; throw e; } };
const picker = (k) => (KINDS[k].single || !secs() ? '' : `<fieldset class="bgs"><legend>רקע הסקשן</legend>${Object.entries(BGS).map(([v, n]) => `<label><input type="radio" name="bg" value="${v}"${bgOf(secs().live, k) === v ? ' checked' : ''}><i class="c-${v}"></i>${n}</label>`).join('')}<button class="link" data-look="${k}">איך זה נראה</button></fieldset>`);
app.addEventListener('change', (ev) => {
  if (ev.target.name !== 'bg') return;
  const k = app.dataset.kind, v = ev.target.value;
  swBusy = swBusy.then(async () => {
    try { const l = secs().live || {}; await saveSecs({ ...l, bg: { ...l.bg, [k]: v } }); toast(`הרקע של ${KINDS[k].name} יתחלף באתר תוך כדקה.`); }
    catch (e) { fail(e); const r = $(`.bgs [value=${bgOf(secs().live, k)}]`); if (r) r.checked = true; }
  });
});
function setSection(k, b) {
  const want = !isOn(k), draw = () => { b.setAttribute('aria-checked', isOn(k)); $('span', b).textContent = isOn(k) ? 'מוצג' : 'מוסתר'; };
  swBusy = swBusy.then(async () => {
    const s = secs(), old = s.live, next = { ...old, [k]: want };
    s.live = next; draw();
    try { put(await api.save(s.id, { draft: next, live: next }));
      toast(!want ? `${KINDS[k].name}: הסקשן יוסתר מהאתר תוך כדקה. התוכן נשמר.` : live(k) ? `${KINDS[k].name}: הסקשן יופיע באתר תוך כדקה.` : `${KINDS[k].name}: הסקשן יופיע אחרי שתפרסמי בו תוכן.`);
    } catch (e) { s.live = old; draw(); fail(e); }
  });
}

/* ---------- מסך ראשי ורשימות ---------- */
function home() {
  show(`<h1>מה לעדכן באתר?</h1><p class="muted">שינוי בתוכן עולה לאתר רק אחרי שלוחצים על פרסום. המתג מציג או מסתיר סקשן שלם.</p><ul class="rows">${ORDER.map((k) => {
    const l = of(k), n = l.filter((x) => x.status === 'published').length, ch = l.some((x) => state(x)[0] === 'changed');
    const sub = KINDS[k].single ? 'טלפון, מייל וקישור לגוגל' : n ? `${n} פורסמו${l.length - n ? `, ${l.length - n} לא פורסמו` : ''}` : l.length ? 'עוד לא פורסם' : 'עוד אין תוכן';
    return `<li><button class="row" data-k="${k}"><span><b>${KINDS[k].name}</b><span class="muted small">${sub}</span>${ch ? '<span class="tag changed">יש שינוי שלא עלה</span>' : ''}</span></button>${toggle(k)}</li>`; }).join('')}</ul>
    ${items.some((x) => x.status === 'trash') ? '<button class="link" data-trash>פח</button>' : ''}`);
}
function list(k) {
  const K = KINDS[k], l = of(k); if (K.single) return l[0] && edit(l[0]);
  show(`<button class="link back" data-home>חזרה לכל הנושאים</button><div class="hd"><h1>${K.name}</h1>${toggle(k)}</div><p class="muted">${K.intro}</p>${picker(k)}
  ${l.length ? `<ul class="rows">${l.map((x, i) => { const s = state(x); return `<li><button class="row" data-id="${x.id}"><b>${esc(K.title(x.draft)?.trim() || `${K.one} בלי כותרת`)}</b><span class="tag ${s[0]}">${s[1]}</span></button>
    ${K.fixed || l.length < 2 ? '' : `<span class="move"><button data-mv="-1" data-i="${i}" aria-label="הזזה למעלה"${i ? '' : ' disabled'}>▲</button><button data-mv="1" data-i="${i}" aria-label="הזזה למטה"${i < l.length - 1 ? '' : ' disabled'}>▼</button></span>`}</li>`; }).join('')}</ul>` : '<p class="note">עוד אין כאן תוכן, ולכן הסקשן לא מופיע באתר.</p><br>'}
  ${K.add ? `<button class="btn main" data-add="${k}">${K.add}</button>` : ''}`);
  app.dataset.kind = k;
}
function trash() {
  const l = items.filter((x) => x.status === 'trash');
  show(`<button class="link back" data-home>חזרה לכל הנושאים</button><h1>פח</h1><p class="muted">שחזור מחזיר את הפריט כמוסתר, ואז אפשר לפרסם אותו.</p><ul class="rows">${l.map((x) => `<li><span class="row"><span><b>${esc(KINDS[x.kind].title(x.draft)?.trim() || 'בלי כותרת')}</b><span class="muted small">${KINDS[x.kind].name}</span></span></span><button class="link" data-restore="${x.id}">שחזור</button></li>`).join('')}</ul>`);
}

/* ---------- עריכה ---------- */
function edit(x) {
  const K = KINDS[x.kind]; let timer, saving = Promise.resolve(), dirty = false;
  const isNew = !x.id;
  show(`<button class="link back" data-back="${K.single ? '' : x.kind}">${K.single ? 'חזרה לכל הנושאים' : 'חזרה אל ' + K.name}</button><h1>${x.kind === 'service' ? esc(x.draft.title) : isNew ? K.add : K.single ? K.name : 'עריכת ' + K.one}</h1>
  ${K.note ? `<p class="note">${K.note}</p>` : K.single ? `<p class="muted">${K.intro}</p>` : ''}
  <form id="f" novalidate>${K.fields.map(([n, lab, hint, max, req, area, type]) => `<div><label for="f-${n}">${lab}</label><p class="hint" id="h-${n}">${hint}</p>${area ? `<textarea id="f-${n}" name="${n}" maxlength="${max}" aria-describedby="h-${n} e-${n}">${esc(x.draft[n])}</textarea>` : `<input id="f-${n}" name="${n}" type="${type || 'text'}"${type ? ' dir="ltr"' : ''} maxlength="${max}" value="${esc(x.draft[n])}" aria-describedby="h-${n} e-${n}">`}<p class="err" id="e-${n}"></p></div>`).join('')}
  ${K.consent ? `<div id="cons"><label class="check"><input type="checkbox" name="consent"${x.draft.consent ? ' checked' : ''}><span>יש לי אישור בכתב מהלקוח לפרסם את הדברים שלו ואת שמו</span></label><p class="err" id="e-consent"></p></div>` : ''}</form>
  <div class="more" id="more"></div>
  <div class="bar"><div><span class="state" role="status"></span><button class="btn" id="pv">תצוגה</button><button class="btn main" id="pub"></button></div></div>`);
  const f = $('#f'), read = () => ({ ...x.draft, ...Object.fromEntries(K.fields.map(([n]) => [n, f[n].value])), ...(K.consent ? { consent: f.consent.checked } : {}) });
  const paint = (msg) => {
    const s = state(x);
    $('.bar .state').textContent = msg ?? (!x.id ? '' : s[0] === 'published' ? 'מופיע באתר' : s[0] === 'changed' ? 'יש שינוי שלא עלה' : x.status === 'hidden' ? 'מוסתר מהאתר' : 'טיוטה שמורה');
    $('#pub').textContent = x.status === 'published' ? 'עדכון באתר' : 'פרסום באתר'; $('#pub').disabled = s[0] === 'published';
    $('#more').innerHTML = !x.id ? '' : (s[0] === 'changed' ? '<button class="link" id="undo">ביטול השינויים</button>' : '') + (K.fixed ? '' : (x.status === 'published' ? '<button class="link" id="hide">הסתרה מהאתר</button>' : '') + '<button class="link red" id="del">מחיקה</button>');
    if (K.consent) $('#cons').hidden = !(f.quote.value.trim() || f.name.value.trim());
  };
  const store = () => (saving = saving.then(async () => {
    if (!dirty) return; dirty = false;
    try {
      const row = x.id ? await api.save(x.id, { draft: x.draft }) : await api.add({ kind: x.kind, sort: Math.max(0, ...of(x.kind).map((o) => o.sort)) + 1, draft: x.draft });
      const cur = x.draft; x = { ...row, draft: cur }; put(x); if (f.isConnected && !dirty) paint();
    } catch (e) { dirty = true; if (f.isConnected) paint('לא נשמר'); throw e; }
  }));
  flush = async () => { clearTimeout(timer); await store(); };
  f.oninput = (ev) => { x.draft = read(); dirty = true; paint('שומר…'); $('#e-' + ev.target.name).textContent = ''; ev.target.removeAttribute('aria-invalid'); clearTimeout(timer); timer = setTimeout(() => store().catch(fail), 700); };
  f.onsubmit = (e) => e.preventDefault();
  const check = () => {
    const d = strip(x.draft), bad = {};
    K.fields.forEach(([n, lab, , , req]) => { if (req && !d[n]) bad[n] = `חסר: ${lab}`; });
    if (x.kind === 'contact') { if (d.phone && !PHONE.test(d.phone.replace(/\D/g, ''))) bad.phone = 'המספר לא נראה תקין.'; if (d.email && !MAIL.test(d.email)) bad.email = 'המייל לא נראה תקין.'; if (d.google && !safeHttps(d.google)) bad.google = 'הקישור צריך להתחיל ב‑https://'; }
    if (K.consent && (d.quote || d.name) && !x.draft.consent) bad.consent = 'כדי לפרסם דברים של לקוח או את שמו, צריך אישור בכתב.';
    document.querySelectorAll('.err').forEach((e) => (e.textContent = ''));
    Object.entries(bad).forEach(([n, m]) => { $('#e-' + n).textContent = m; f[n].setAttribute('aria-invalid', 'true'); });
    const first = Object.keys(bad)[0]; if (first) f[first].focus(); return !first;
  };
  const act = async (patch, msg, leave) => { try { await flush(); x = put(await api.save(x.id, patch(x))); toast(msg); leave ? list(x.kind) : paint(); } catch (e) { fail(e); } };
  $('#pub').onclick = async () => { if (!check()) return; $('#pub').disabled = true; if (!x.id) dirty = true; await act((o) => ({ draft: o.draft, live: strip(o.draft), status: 'published' }), 'פורסם. השינוי יופיע באתר תוך כדקה.'); if ($('#pub')) paint(); };
  $('#pv').onclick = () => preview(x);
  $('#more').onclick = async (ev) => {
    if (ev.target.id === 'hide') act(() => ({ status: 'hidden' }), 'הוסתר. ייעלם מהאתר תוך כדקה.');
    if (ev.target.id === 'del' && await ask(`למחוק את ה${K.one}?`, 'אפשר לשחזר מהפח בכל רגע.', 'מחיקה')) act(() => ({ status: 'trash' }), 'עבר לפח.', true);
    if (ev.target.id === 'undo' && await ask('לבטל את השינויים?', 'הטקסט יחזור למה שמופיע עכשיו באתר.', 'ביטול השינויים')) { clearTimeout(timer); await saving.catch(() => {}); dirty = false; try { edit(put(await api.save(x.id, { draft: { ...x.live, ...(K.consent ? { consent: true } : {}) } }))); } catch (e) { fail(e); } }
  };
  paint();
}
const wrapServices = (l, bg) => `<section class="services bg-${bg}"><div class="container"><ul class="services__grid core">${services(l)}</ul></div></section>`;
function sectionHtml(k, l) {
  const bg = bgOf(secs()?.live, k), c = of('contact')[0]?.live || {};
  return k === 'story' ? stories(l, c.google, bg) : k === 'faq' ? faqs(l, bg) : k === 'situation' ? situations(l, bg) : wrapServices(l, bg);
}
function look(k) {
  const l = of(k).map((o) => (o.status === 'published' ? o.live : null)).filter(Boolean);
  if (l.length) return showHtml(sectionHtml(k, l));
  const any = of(k).map((o) => strip(o.draft)); any.length ? showHtml(sectionHtml(k, any)) : toast('עוד אין תוכן להציג. מוסיפים פריט אחד ואז רואים איך זה נראה.');
}
function preview(x) {
  const mix = (k) => { const l = of(k).map((o) => (o.id === x.id ? strip(x.draft) : o.live && o.status === 'published' ? o.live : null)).filter(Boolean); return x.kind === k && !x.id ? [...l, strip(x.draft)] : l; };
  const c = x.draft;
  let html = x.kind === 'contact' ? `<div class="container" style="padding-block:60px"><p>טלפון: <bdi>${esc(c.phone)}</bdi></p><p>מייל: <bdi>${esc(c.email)}</bdi></p>${c.google ? '<p>כפתור הביקורות בגוגל יופיע בסקשן סיפורי ההצלחה.</p>' : ''}</div>`
    : sectionHtml(x.kind, x.kind === 'story' || x.kind === 'situation' ? [strip(x.draft)] : mix(x.kind));
  if (x.kind === 'faq') html = html.replace(/<details open>/, '<details>').replaceAll('<details>', '<details open>');
  showHtml(html);
}
function showHtml(html) {
  const css = window.__CSS__ ? `<style>${window.__CSS__}</style>` : ['reset', 'variables', 'styles', 'sections'].map((n) => `<link rel="stylesheet" href="/css/${n}.css?v=20261225e">`).join('');
  const d = document.createElement('dialog'); d.className = 'pv'; d.setAttribute('aria-label', 'תצוגה מקדימה');
  d.innerHTML = '<div class="hd"><h2>כך זה ייראה באתר</h2><button class="link">סגירה</button></div><iframe title="תצוגה מקדימה" sandbox="allow-same-origin"></iframe>';
  d.querySelector('iframe').srcdoc = `<!DOCTYPE html><html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><link href="https://fonts.googleapis.com/css2?family=Heebo:wght@400;500;700&display=swap" rel="stylesheet">${css}<style>a{pointer-events:none}</style></head><body>${html}</body></html>`;
  d.querySelector('button').onclick = () => d.close(); d.onclose = () => d.remove(); document.body.append(d); d.showModal();
}

/* ---------- ניווט ---------- */
const leave = async (go) => { try { await flush(); } catch (e) { fail(e); if (!await ask('לצאת בלי לשמור?', 'השינוי האחרון לא נשמר.', 'יציאה')) return; } flush = async () => {}; go(); };
app.addEventListener('click', async (ev) => {
  const b = ev.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.look) swBusy.then(() => look(d.look)); else if (d.sw) setSection(d.sw, b); else if (d.k) list(d.k); else if ('home' in d) home(); else if ('trash' in d) trash();
  else if ('back' in d) leave(() => (d.back ? list(d.back) : home()));
  else if (d.id) edit({ ...items.find((x) => x.id === d.id) });
  else if (d.add) edit({ kind: d.add, status: 'draft', draft: {}, live: null });
  else if (d.restore) { try { put(await api.save(d.restore, { status: 'hidden' })); toast('שוחזר.'); items.some((x) => x.status === 'trash') ? trash() : home(); } catch (e) { fail(e); } }
  else if (d.mv) {
    const k = app.dataset.kind, l = of(k), i = +d.i, j = i + +d.mv; [l[i], l[j]] = [l[j], l[i]];
    try { for (const [n, o] of l.entries()) if (o.sort !== n + 1) put(await api.save(o.id, { sort: n + 1 })); } catch (e) { fail(e); }
    list(k); ($(`[data-i="${j}"][data-mv="${d.mv}"]:not(:disabled)`) || $(`[data-i="${j}"]:not(:disabled)`))?.focus();
  }
});
addEventListener('beforeunload', (e) => { if ($('.bar .state')?.textContent.match(/שומר|לא נשמר/)) e.preventDefault(); });

async function start() {
  if (!(await api.session())) return login();
  if (api.needsPassword) return newPassword();
  if (!(await api.isAdmin())) { show('<h1>אין גישה לניהול</h1><p>החשבון הזה עוד לא הוגדר כמנהל. אפשר לפנות אל MAZE.</p><br><button class="btn" id="out">יציאה</button>'); $('#out').onclick = async () => { await api.signOut(); login(); }; return; }
  items = await api.list();
  $('#topnav').innerHTML = '<a href="/" target="_blank" rel="noopener">לאתר</a><button id="out">יציאה</button>';
  $('#out').onclick = () => leave(async () => { await api.signOut(); login(); });
  home();
}
start().catch((e) => { fail(e); show('<h1>לא הצלחנו לטעון</h1><p>בדקי את החיבור לאינטרנט, ורענני את העמוד.</p>'); });
