// "מה קרה לכם?": בחירת מצב מציגה את התשובה שלו
document.querySelectorAll('.pick__g').forEach((g) => {
  const btns = [...g.querySelectorAll('.pick__b')];
  btns.forEach((b) => b.addEventListener('click', () => {
    btns.forEach((x) => { const on = x === b; x.setAttribute('aria-expanded', on); document.getElementById(x.getAttribute('aria-controls')).hidden = !on; });
    if (matchMedia('(max-width: 860px)').matches) b.scrollIntoView({ block: 'start' });
  }));
});
