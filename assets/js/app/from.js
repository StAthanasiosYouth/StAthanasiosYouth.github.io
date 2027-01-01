/* Before the first paint of /app/: did the visitor just come from the welcome (door.js)? Then the page opens on its picture. */
try {
  var kept = sessionStorage.getItem('athanasios.app.from') || '', from = parseInt(kept, 10);
  sessionStorage.removeItem('athanasios.app.from');
  if (from && Date.now() - from < 20000 && !location.hash) document.documentElement.classList.add('arriving', ...(/ dive$/.test(kept) ? ['arriving--dive'] : []));
} catch (e) { /* the page opens as for anyone */ }
