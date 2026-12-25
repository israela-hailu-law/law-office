// הופך את התוכן מאזור הניהול ל-HTML. משמש את האתר (functions/_middleware.js) ואת התצוגה המקדימה בניהול.
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const text = (s) => esc(String(s ?? '').trim()).replace(/\n{2,}/g, '\n').replace(/\n/g, '<br>');
export const safeHttps = (u) => { try { const x = new URL(String(u).trim()); return x.protocol === 'https:' ? x.href : ''; } catch { return ''; } };

// רקע לכל סקשן: אחד משלושת צבעי המותג
export const BGS = { navy: 'כחול', brown: 'חום', cream: 'בהיר' };
export const DEFAULT_BG = { service: 'cream', situation: 'cream', story: 'navy', faq: 'cream' };
export const bgOf = (settings, k) => (Object.hasOwn(BGS, settings?.bg?.[k] ?? '') ? settings.bg[k] : DEFAULT_BG[k]);

export const services = (list) => list.map((x) => `
          <li><h3>${esc(x.title)}</h3><p>${text(x.text)}</p></li>`).join('');

export function situations(list, bg = 'cream') {
  if (!list.length) return '';
  return `
    <section class="pick cms bg-${bg}" id="situations" aria-labelledby="pick-h"><div class="container">
      <h2 id="pick-h">מה קרה לכם?</h2><p class="pick__sub">בחרו את המצב שלכם, וקבלו תשובה ראשונה.</p>
      <div class="pick__g" style="--n:${list.length}">${list.map((x, i) => `
        <button type="button" class="pick__b" aria-expanded="${i === 0}" aria-controls="pick-${i}">${esc(x.title)}</button>
        <div class="ans" id="pick-${i}"${i ? ' hidden' : ''}><h3>${esc(x.title)}</h3><dl>${[['מה זה אומר', x.meaning], ['מה עושים עכשיו', x.now], ['מה להכין לפגישה', x.prepare]].filter((r) => r[1]?.trim()).map((r) => `<div><dt>${r[0]}</dt><dd>${text(r[1])}</dd></div>`).join('')}</dl>
          <a class="btn ans__btn" href="#contact">קביעת פגישת ייעוץ</a></div>`).join('')}
      </div></div></section>`;
}
const story = (x) => `
        <article class="story"><div><p class="story__l">הגיע עם</p><h3>${text(x.from)}</h3></div><div class="story__to"><p class="story__l">סיים עם</p><p class="story__r">${text(x.to)}</p></div>
        ${x.quote?.trim() ? `<blockquote><p>״${text(x.quote)}״</p>${x.name?.trim() ? `<cite>${esc(x.name)}</cite>` : ''}</blockquote>` : ''}</article>`;
export function stories(list, google, bg = 'navy') {
  const g = safeHttps(google);
  if (!list.length) return '';
  return `
    <section class="stories cms bg-${bg}" id="stories" aria-labelledby="st-h"><div class="container"><h2 id="st-h">סיפורי הצלחה</h2>${list.slice(0, 3).map(story).join('')}${list.length > 3 ? `
        <details class="stories__more"><summary class="btn">הצגת עוד סיפורים</summary>${list.slice(3).map(story).join('')}</details>` : ''}
        <div class="stories__f"><p>הפרטים המזהים הושמטו. כל מקרה נבחן לגופו, ותוצאה במקרה אחד אינה מבטיחה תוצאה דומה במקרה אחר.</p>${g ? `<a class="btn" href="${esc(g)}" target="_blank" rel="noopener">לכל הביקורות בגוגל</a>` : ''}</div></div></section>`;
}
export const faqs = (list, bg = 'cream') => (!list.length ? '' : `
    <section class="faq cms bg-${bg}" id="faq" aria-labelledby="faq-h"><div class="container"><h2 id="faq-h">שאלות נפוצות</h2><div>${list.map((x, i) => `
        <details${i ? '' : ' open'}><summary>${esc(x.q)}</summary><p>${text(x.a)}</p></details>`).join('')}</div></div></section>`);

const swap = (html, name, inner) => {
  const a = `<!--cms:${name}-->`, b = `<!--/cms:${name}-->`, i = html.indexOf(a), j = html.indexOf(b);
  return i < 0 || j < 0 ? html : html.slice(0, i + a.length) + inner + html.slice(j);
};
export function applyContent(html, items) {
  const of = (k) => items.filter((x) => x.kind === k && x.live).sort((a, b) => a.sort - b.sort).map((x) => x.live);
  const c = of('contact')[0] || {};
  const on = of('sections')[0] || {}, show = (k) => (on[k] === false ? [] : of(k)); // מתגי הצגה/הסתרה של סקשנים
  // סקשן כהה מקבל פינה מעוגלת רק כשאחריו רקע בהיר
  const shown = ['service', 'situation', 'story', 'faq'].filter((k) => show(k).length);
  const cls = (k) => { const bg = bgOf(on, k), next = shown[shown.indexOf(k) + 1]; return bg + (bg !== 'cream' && (!next || bgOf(on, next) === 'cream') ? ' bg-round' : ''); };
  if (on.service === false) { html = swap(html, 'services-section', ''); html = swap(html, 'services-link', ''); }
  else if (of('service').length) html = swap(html, 'services', services(of('service')) + '\n        ').replace('class="services bg-cream"', `class="services bg-${cls('service')}"`);
  html = swap(html, 'sections', situations(show('situation'), cls('situation')) + stories(show('story'), c.google, cls('story')) + faqs(show('faq'), cls('faq')));
  const digits = String(c.phone ?? '').replace(/\D/g, '');
  if (/^0\d{8,9}$/.test(digits)) html = html.replaceAll('972524051558', '972' + digits.slice(1)).replaceAll('052-4051558', esc(c.phone.trim()));
  if (/^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(c.email?.trim() ?? '')) html = html.replaceAll('Israela@hailu-lawoffice.com', c.email.trim());
  return html;
}
