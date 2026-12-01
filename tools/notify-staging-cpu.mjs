// «خبزنا اليومي» P6 on STAGING: the minute cron's CPU with BREAD_NOTIFY off, then on — everything else the same
// (PUSH_SENDER = 'worker', BREAD_MODULE = 1, today already planned, no note due). Read the numbers from
// `wrangler tail --env staging --format json` running beside it. Refuses to start unless Staging has no device at all.
// Every switch is put back exactly. Run from the repo root:
//   WRANGLER=<wrangler> node tools/notify-staging-cpu.mjs [minutes each = 5]
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from './lib/gs.mjs';

const { cairoText } = await import(pathToFileURL(join(ROOT, 'worker/src/lib/db.js')).href);
const WRANGLER = process.env.WRANGLER || 'npx wrangler';
const EACH = Number(process.argv[2] || 5);
const KEYS = ['BREAD_NOTIFY', 'BREAD_MODULE', 'PUSH_SENDER', 'bread_note_planned'];
const sleep = ms => new Promise(r => setTimeout(r, ms));
function sql(command) {
  const r = spawnSync(WRANGLER, ['d1', 'execute', 'athanasios-staging', '--remote', '--env', 'staging', '--json', '--command', `"${command}"`], { shell: true, encoding: 'utf8', cwd: join(ROOT, 'worker') });
  if (r.status !== 0) throw new Error('d1: ' + String(r.stderr).slice(0, 300));
  return JSON.parse(r.stdout)[0].results;
}
const q = s => String(s).replace(/'/g, "''");
const setKey = (k, v) => sql(`INSERT INTO settings (key, value, updated_at, updated_by) VALUES ('${k}', '${q(v)}', ${Date.now()}, 'notify-staging-cpu') ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at, updated_by = excluded.updated_by`);

if (sql('SELECT COUNT(*) AS n FROM push_devices')[0].n > 0) { console.error('refusing: Staging has devices'); process.exit(2); }
const before = sql(`SELECT key, value, updated_at, updated_by FROM settings WHERE key IN (${KEYS.map(k => `'${k}'`).join(', ')})`);
const today = cairoText(Date.now()).slice(0, 10);
try {
  setKey('PUSH_SENDER', 'worker'); setKey('BREAD_MODULE', '1'); setKey('bread_note_planned', today); setKey('BREAD_NOTIFY', '0');
  console.log('OFF from', new Date().toISOString().slice(11, 16), 'UTC');
  await sleep(EACH * 60000);
  setKey('BREAD_NOTIFY', '1');
  console.log('ON  from', new Date().toISOString().slice(11, 16), 'UTC');
  await sleep(EACH * 60000);
  console.log('end at  ', new Date().toISOString().slice(11, 16), 'UTC');
} finally {
  for (const k of KEYS) {
    const r = before.find(x => x.key === k);
    if (r) sql(`UPDATE settings SET value = '${q(r.value)}', updated_at = ${r.updated_at}, updated_by = '${q(r.updated_by)}' WHERE key = '${k}'`);
    else sql(`DELETE FROM settings WHERE key = '${k}'`);
  }
  sql('DELETE FROM bread_notes');
  console.log('switches back:', JSON.stringify(sql(`SELECT key, value FROM settings WHERE key IN (${KEYS.map(k => `'${k}'`).join(', ')})`)));
}
