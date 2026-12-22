// Ladebildschirm: aufsteigende Tiefenpartikel (wie in der Fassung vom 18.11.). Einmal anlegen, danach animiert
// nur noch der Compositor (transform/opacity, siehe index.html) — ruckelt nicht, während die App lädt.
// Texte in der gespeicherten Sprache (Sprache bestimmt public/splash.js, das vorher läuft).
(function () {
  var sky = document.querySelector('#splash .splash-sky')
  if (!sky) return
  if (window.__ocSplash && window.__ocSplash.lang === 'en') {
    var w = document.querySelector('#splash .splash-welcome'), s = document.querySelector('#splash .splash-sub')
    if (w) w.textContent = 'Welcome to'
    if (s) s.textContent = 'Waking up your agents …'
  }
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
})()
