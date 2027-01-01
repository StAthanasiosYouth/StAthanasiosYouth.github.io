/* Before the first paint of /app/: did the visitor just come from the welcome (door.js)? Then the page opens on its picture. */
try {
  var from = Number(sessionStorage.getItem('athanasios.app.from'));
  sessionStorage.removeItem('athanasios.app.from');
  if (from && Date.now() - from < 20000 && !location.hash) document.documentElement.classList.add('arriving');
} catch (e) { /* the page opens as for anyone */ }
