// Ladebildschirm: läuft vor React (aus index.html ausgelagert, damit die CSP keine Inline-Skripte erlauben muss)
// Läuft vor React: Untertitel in der gespeicherten Sprache, goldene Tiefenpartikel (wie im Kosmos)
(function () {
  try {
    var lang = (JSON.parse(localStorage.getItem('opencognit.appearance') || 'null') || {}).language
    if (!lang || lang === 'system') lang = /^de/i.test(navigator.language) ? 'de' : 'en'
    if (lang === 'en') document.querySelector('.splash-sub').textContent = 'Waking up your agents …'
    if (lang === 'en') document.querySelector('.splash-welcome').textContent = 'Welcome to'
  } catch {}
  // Goldene Tiefenpartikel: einmal anlegen, danach animiert nur noch der Compositor (siehe index.html)
  try {
    var sky = document.getElementById('splash-sky')
    var still = matchMedia('(prefers-reduced-motion: reduce)').matches
    var frag = document.createDocumentFragment()
    for (var i = 0; i < 46; i++) {
      // z = Tiefe: ferne Teilchen klein, blass und langsam — nahe groß und schneller
      var z = Math.random(), size = 4 + z * z * 34, dur = 26 - z * 16
      var m = document.createElement('span')
      m.className = 'splash-mote'
      m.style.cssText = 'left:' + (Math.random() * 100).toFixed(2) + '%;width:' + size.toFixed(1) + 'px;height:' + size.toFixed(1) + 'px;' +
        '--a:' + (0.35 + 0.45 * (1 - z)).toFixed(2) + ';--dx:' + ((Math.random() - 0.5) * 60).toFixed(0) + 'px;' +
        'animation-duration:' + dur.toFixed(1) + 's;animation-delay:-' + (Math.random() * dur).toFixed(1) + 's;' +
        (still ? 'animation:none;top:' + (Math.random() * 100).toFixed(1) + '%;opacity:' + (0.2 + 0.3 * (1 - z)).toFixed(2) + ';' : '')
      frag.appendChild(m)
    }
    sky.appendChild(frag)
  } catch {}
  document.currentScript.remove()
})()
