// Ladebildschirm (Ringe + Partikel): läuft vor React (ausgelagert, damit die CSP keine Inline-Skripte erlauben muss).
// Steht in index.html VOR dem Markup: setzt zuerst Stil und Hell/Dunkel aus dem zuletzt gespeicherten Aussehen,
// damit schon das erste Bild die richtige Grundfarbe hat. Elemente werden erst bei Bedarf gesucht.
// Die App meldet ihre echten Startschritte über window.__ocSplash.step() und blendet ihn mit leave() aus (src/splash.ts).
(function () {
  var root = document.documentElement
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches
  var look = {}
  try {
    look = JSON.parse(localStorage.getItem('opencognit.appearance') || 'null') || {}
  } catch {}
  var pluginTheme = false
  try {
    pluginTheme = !!JSON.parse(localStorage.getItem('opencognit.pluginTheme') || 'null')
  } catch {}
  var theme = look.theme === 'light' || look.theme === 'dark' ? look.theme : matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
  var style = pluginTheme ? 'graphit' : look.style === 'selene' ? 'graphit' : look.style === 'graphit' || look.style === 'neutral' ? look.style : 'opencognit'
  root.dataset.splashTone = theme
  root.dataset.splashStyle = style

  var lang = look.language
  if (!lang || lang === 'system') lang = /^de/i.test(navigator.language) ? 'de' : 'en'
  var LABELS = {
    de: { start: 'Starten', settings: 'Einstellungen laden', ui: 'Oberfläche aufbauen', workspaces: 'Workspaces öffnen', ready: 'Bereit' },
    en: { start: 'Starting', settings: 'Loading settings', ui: 'Building the interface', workspaces: 'Opening workspaces', ready: 'Ready' },
  }[lang === 'en' ? 'en' : 'de']

  var shown = 0
  var $ = function (sel) { return document.querySelector(sel) }
  // Fortschritt nur aus echten Schritten; die Linie gleitet per CSS-Übergang (Compositor) zum neuen Stand
  function step(p, key) {
    var track = $('#splash .splash-track'), label = $('#splash .splash-step')
    p = Math.max(shown, Math.min(1, p))
    shown = p
    if (track) track.style.setProperty('--p', p.toFixed(3))
    if (label && LABELS[key]) label.textContent = LABELS[key]
  }
  // erster Stand, sobald das Markup da ist
  document.addEventListener('DOMContentLoaded', function () { if (shown < 0.08) step(0.08, 'start') })

  // erfüllt nach dem ersten gezeichneten Bild — main.tsx lädt die App erst danach (sonst käme das Bild erst nach ihr)
  var ready = new Promise(function (resolve) {
    requestAnimationFrame(function () { requestAnimationFrame(function () { resolve() }) })
  })

  var left = false
  window.__ocSplash = {
    ready: ready,
    step: step,
    lang: lang === 'en' ? 'en' : 'de',
    leave: function () {
      if (left) return
      left = true
      var splash = $('#splash')
      var done = function () {
        delete window.__ocSplash
        delete root.dataset.splashTone
        delete root.dataset.splashStyle
      }
      if (!splash) return done()
      splash.classList.add('is-leaving')
      setTimeout(function () { splash.classList.add('is-done') }, still ? 0 : 120)
      setTimeout(function () {
        splash.remove()
        done()
      }, still ? 50 : 650)
    },
  }
})()
