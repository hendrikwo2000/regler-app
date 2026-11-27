// Gespeicherte Darstellung vor dem ersten Zeichnen setzen (eigene Datei wegen CSP: kein Inline-Skript)
try {
  var t = localStorage.getItem('regler-thema')
  if (t === 'hell' || t === 'dunkel') document.documentElement.setAttribute('data-thema', t)
} catch (e) { /* ohne Speicher gilt automatisch */ }
