// Hell/Dunkel vor dem ersten Zeichnen setzen (eigene Datei wegen CSP: kein Inline-Skript)
try {
  var t = localStorage.getItem('regler-thema')
  if (t !== 'hell' && t !== 'dunkel') t = matchMedia('(prefers-color-scheme: dark)').matches ? 'dunkel' : 'hell'
  document.documentElement.setAttribute('data-thema', t)
} catch (e) {
  document.documentElement.setAttribute('data-thema', matchMedia('(prefers-color-scheme: dark)').matches ? 'dunkel' : 'hell')
}
