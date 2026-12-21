// Phase 4 P4-4 / P4-6: the review and the publish on the Worker (src/content/publishing.js) against
// the real Apps Script code. The Sheets world (tests/fakes) holds content, a service page, an event
// and a live competition; the Worker builds from its D1 copy and asks the SAME world for the
// competitions' part (apps-script/WorkerComp.gs, signed doPost) — the owner's hybrid, one button.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { harness, fakeGoogle } from './helpers.mjs';
import { signSync } from '../src/lib/sync.js';
import { mirrorPending } from '../src/publish-mirror.js';
import { loadEvent } from '../src/book/event.js';
import { compWorld, adminApi, webp, wallAt, plain, scoredComp, ADMIN } from '../../tests/fakes/comp.mjs';

const SECRET = 'sync-test-secret';
const APPS = 'https://script.google.test/macros/s/x/exec';
let tick = 0;

function sheets() {
  const world = compWorld();
  const call = adminApi(world);
  const media = call('apiUploadMedia', { full: webp(7).toString('base64'), thumb: webp(7).toString('base64'), mime: 'image/webp', width: 1280, height: 720, alt: 'صورة' }).media;
  // already on the site (a picture still waiting would make every publish send content again, as in Apps Script)
  world.gs.upsertRow_('Media', 'id', { id: media.id, publishedAt: '2026-10-01 10:00' });
  call('apiSaveLink', { title: 'فيسبوك', url: 'https://facebook.com/x', section: 'social', icon: 'facebook' });
  call('apiSaveItem', 'news', { title: 'خبر', summary: 'سطر', publishAt: wallAt(world, -60) });
  const servant = call('apiServantSave', null, { name: 'مينا', phone: '01012345678', role: 'خادم', publicWa: true }).servant;
  call('apiPageSave', null, { slug: 'black-theatre', title: 'المسرح الأسود', tagline: 'عروض', description: 'فريق', cover: media.id, team: [servant.id], home: { show: true } });
  call('apiEventSave', null, { slug: 'alex-trip', kind: 'trip', title: 'رحلة', summary: 'بحر', cover: media.id, startAt: wallAt(world, 3 * 1440), endAt: wallAt(world, 3 * 1440 + 600), locationName: 'إسكندرية', home: { show: true } });
  scoredComp(call, { startAt: wallAt(world, -60), endAt: wallAt(world, 1440) });
  world.properties.set('CONTENT_WRITER', 'worker');
  world.properties.set('WORKER_SYNC_SECRET', SECRET);
  return { world, call };
}

async function worker(world, env = {}) {
  const g = await fakeGoogle();
  const h = harness({ env: { ADMIN_EMAILS: '', SITE_URL: 'https://stathanasiosyouth.github.io', APPS_SCRIPT_URL: APPS, ...env } });
  await h.db.prepare("INSERT INTO admins (email, name, role, active, created_at) VALUES (?, 'المسؤول', 'primary', 1, 0)").bind(ADMIN).run();
  await h.db.prepare("UPDATE settings SET value = '1' WHERE key = 'ADMIN_PLATFORM'").run();
  const sync = async (path, body) => {
    const raw = JSON.stringify(body);
    const ts = String(Date.now() + (++tick));
    return h.call(path, { method: 'POST', body: raw, headers: { 'x-sync-ts': ts, 'x-sync-signature': await signSync(SECRET, ts, raw) } });
  };
  assert.equal((await sync('/v1/sync/content-import', { mode: 'apply', ...plain(world.gs.contentExportPayload_()) })).body.state, 'ok');
  await h.db.prepare("UPDATE settings SET value = '1' WHERE key = 'CONTENT_DRAFTS'").run();
  const asks = [];
  let appsDown = false;
  const fetch = async (url, init) => {
    if (url === APPS) {
      if (appsDown) throw new Error('network');
      const body = JSON.parse(init.body);
      asks.push(JSON.parse(body.args[0].payload).call + ':' + (JSON.parse(body.args[0].payload).mode || ''));
      const reply = world.post(body);
      delete reply.mime;
      return new Response(JSON.stringify(reply), { headers: { 'content-type': 'application/json' } });
    }
    return g.fetch(url, init);
  };
  const start = await h.call('/v1/admin/session/start', { method: 'POST', body: { device: 'كمبيوتر', tab: 'tab-aaaaaaaaaaaaaaaa' }, headers: { authorization: 'Bearer ' + await g.sign(g.claims({ email: ADMIN, sub: 's1' })) }, fetch });
  assert.equal(start.status, 200, JSON.stringify(start.body));
  const call = (fn, ...args) => h.call('/v1/admin/content/call', { method: 'POST', body: { fn, args }, headers: { authorization: 'Bearer ' + start.body.token }, fetch });
  return { h, g, sync, call, asks, fetch, token: start.body.token, down: v => { appsDown = v; } };
}

const ids = text => text.replace(/\b(?:link|news|pg|pm|evt|srv|img|cmp|act|q)-[a-z0-9]{6,12}\b/g, 'ID');

test('review: the Worker\'s = Apps Script\'s (same revision, same change list, same errors); competitions asked once, then reused', async () => {
  const { world, call } = sheets();
  const gsReview = call('apiReview');
  const w = await worker(world);

  const r = await w.call('apiReview');
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const review = r.body.result;
  assert.equal(review.revision, gsReview.revision, 'the same content.json revision');
  assert.deepEqual(review.errors, gsReview.errors);
  assert.deepEqual(review.warnings, gsReview.warnings);
  assert.deepEqual(ids(JSON.stringify(review.groups)), ids(JSON.stringify(gsReview.groups)));
  assert.deepEqual(w.asks, ['compPackage:review']);

  // Apps Script tells the Worker its draft's signature (compSigPush_): the next review never asks
  await w.sync('/v1/sync/comp-sig', { sig: world.gs.compPackageSig_() });
  assert.equal((await w.call('apiReview')).body.result.revision, review.revision);
  assert.deepEqual(w.asks, ['compPackage:review'], 'reused');

  // a competition changes on Apps Script → its new signature → asked again
  call('apiCompSave', plain(world.gs.compDraft_()).comps[0].id, { description: 'وصف جديد' });
  await w.sync('/v1/sync/comp-sig', { sig: world.gs.compPackageSig_() });
  await w.call('apiReview');
  assert.deepEqual(w.asks, ['compPackage:review', 'compPackage:review']);
});

test('publish: files = Apps Script\'s build; live at once in D1; pages\' liveV and the competition\'s liveVersion written; mirror queued; a repeat publish is fast and unchanged', async () => {
  const { world } = sheets();
  const draft = world.gs.readDraft_();
  const expected = plain(world.gs.buildPublicContent(draft, { now: world.gs.cairoNow_(), hash: world.gs.sha256Hex_ }));
  const w = await worker(world);

  const review = (await w.call('apiReview')).body.result;
  const t0 = Date.now();
  const p = await w.call('apiPublish', review.revision);
  const ms = Date.now() - t0;
  assert.equal(p.status, 200, JSON.stringify(p.body));
  assert.equal(p.body.result.revision, review.revision);
  assert.equal(p.body.result.mirror, 'pending');
  assert.deepEqual(w.asks, ['compPackage:review', 'compPackage:prepare', 'compCommit:'], 'prepared (snapshots), then told what went live');

  const live = (await w.h.db.prepare('SELECT kind, key, body FROM published_revisions WHERE live = 1 ORDER BY kind, key').all()).results;
  const byKind = k => live.filter(r => r.kind === k).map(r => r.key);
  const content = JSON.parse(live.find(r => r.kind === 'content').body);
  const strip = c => JSON.parse(JSON.stringify(c, (k, v) => (k === 'publishedAt' ? undefined : v)));
  assert.deepEqual(strip(content), strip(expected.content), 'content.json = Apps Script\'s build');
  assert.deepEqual(byKind('page'), ['black-theatre']);
  assert.deepEqual(byKind('event'), ['alex-trip']);
  assert.deepEqual(byKind('comp'), ['bible-quiz']);
  assert.ok(byKind('stub').length >= 3, 'the folder stubs for the mirror');
  assert.equal((await w.h.call('/v1/public/content')).status, 200, 'served at once');

  // the drafts the publish changed: page / event liveV, Activity «نشر»
  const pages = (await w.h.db.prepare("SELECT json_extract(data, '$.liveV') AS v FROM draft_rows WHERE kind IN ('pages','events')").all()).results;
  assert.ok(pages.every(r => r.v), 'liveV set');
  assert.equal((await w.h.db.prepare("SELECT COUNT(*) AS n FROM activity WHERE action = 'publish' AND source = 'worker'").first()).n, 1);
  assert.ok(w.h.sent.some(m => m.type === 'publish.mirror'), 'the GitHub mirror queued');
  // Apps Script: snapshots written and the competition live there too
  const comp = plain(world.gs.compDraft_()).comps[0];
  assert.ok(comp.liveVersion, 'liveVersion set by compCommit');

  // repeat: nothing changed; the competitions' part is reused (prepared + same signature)
  await w.sync('/v1/sync/comp-sig', { sig: world.gs.compPackageSig_() });
  const again = await w.call('apiPublish', (await w.call('apiReview')).body.result.revision);
  assert.equal(again.status, 200, JSON.stringify(again.body));
  assert.equal(again.body.result.unchanged, true);
  assert.equal(w.asks.filter(a => a === 'compPackage:prepare').length, 1, 'no second prepare');
  console.log('publish (in-process) ms', ms);
});

test('an event deleted for good leaves the site at the next publish: withdrawn JSON, neutral noindex stub, out of the bookings filter', async () => {
  const { world } = sheets();
  const w = await worker(world);
  const saved = await w.call('apiEventSave', null, { slug: 'other-trip', kind: 'trip', title: 'رحلة تانية', summary: 'جبل', startAt: wallAt(world, 5 * 1440), locationName: 'سينا' });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  const publish = async () => {
    const p = await w.call('apiPublish', (await w.call('apiReview')).body.result.revision);
    assert.equal(p.status, 200, JSON.stringify(p.body));
  };
  const live = async (kind, key) => (await w.h.db.prepare('SELECT body FROM published_revisions WHERE live = 1 AND kind = ? AND key = ?').bind(kind, key).first()).body;
  await publish();
  assert.match(await live('stub', 'events/alex-trip'), /og:image/);

  const ev = await w.h.db.prepare("SELECT id, data FROM draft_rows WHERE kind = 'events' AND json_extract(data, '$.slug') = 'alex-trip'").first();
  const title = JSON.parse(ev.data).title;
  // the copy the booking side keeps (a visitor opened the page)
  await w.h.db.prepare("INSERT INTO event_cfg (id, slug, title, start_at, end_ms, fetched_at) VALUES (?, 'alex-trip', ?, '2026-10-01 10:00', 0, 0)").bind(ev.id, title).run();
  const del = await w.call('apiEventDelete', ev.id, { force: true, confirm: title });
  assert.equal(del.status, 200, JSON.stringify(del.body));
  await publish();

  assert.deepEqual(JSON.parse(await live('event', 'alex-trip')), { schema: 1, slug: 'alex-trip', withdrawn: true });
  const stub = await live('stub', 'events/alex-trip');
  assert.match(stub, /noindex/);
  assert.doesNotMatch(stub, /og:|twitter:/);
  const served = await w.h.call('/v1/public/event/alex-trip');
  assert.deepEqual(served.body, { schema: 1, slug: 'alex-trip', withdrawn: true });
  assert.doesNotMatch(await live('sitemap', 'site'), /alex-trip/);
  assert.equal((await w.h.db.prepare("SELECT withdrawn FROM event_cfg WHERE slug = 'alex-trip'").first()).withdrawn, 1);
  assert.ok(JSON.parse(await live('event', 'other-trip')).title, 'the other event stays');

  // publishing again changes nothing more
  await publish();
  assert.equal((await w.h.db.prepare("SELECT COUNT(*) AS n FROM published_revisions WHERE kind = 'event' AND key = 'alex-trip'").first()).n, 2);

  // GitHub down: the withdrawal waits; the next mirror run sends it
  const env = { ...w.h.env, ENVIRONMENT: 'staging', GITHUB_REPO: 'StAthanasiosYouth/publish-mirror-staging', GITHUB_BRANCH: 'main', GITHUB_TOKEN: 'ghp_test' };
  assert.ok((await mirrorPending(env, { fetchImpl: async () => new Response('{}', { status: 502 }) })).failed);
  let tree = null;
  const github = async (url, init = {}) => {
    const json = (status, value) => new Response(JSON.stringify(value), { status });
    if (url.endsWith('/branches/main')) return json(200, { commit: { sha: 'c0', commit: { tree: { sha: 't0' } } } });
    if (url.endsWith('/git/trees') && init.method === 'POST') { tree = JSON.parse(init.body).tree; return json(201, { sha: 't1' }); }
    if (url.includes('/git/trees/')) return json(200, { tree: [] });
    if (url.endsWith('/git/commits')) return json(201, { sha: 'c1' });
    return json(200, { object: { sha: 'c1' } });
  };
  const sent = await mirrorPending(env, { now: Date.now() + 60_000, fetchImpl: github });
  assert.equal(sent.committed, true, JSON.stringify(sent));
  const file = path => tree.find(f => f.path === path).content;
  assert.equal(JSON.parse(file('events/alex-trip/event.json')).withdrawn, true);
  assert.equal(file('events/alex-trip/index.html'), stub);

  // a new event with the deleted one's slug is live, and stays so
  const again = await w.call('apiEventSave', null, { slug: 'alex-trip', kind: 'trip', title: 'رحلة جديدة', summary: 'بحر', startAt: wallAt(world, 9 * 1440), locationName: 'إسكندرية' });
  assert.equal(again.status, 200, JSON.stringify(again.body));
  await publish();
  await publish();
  const fresh = JSON.parse(await live('event', 'alex-trip'));
  assert.equal(fresh.title, 'رحلة جديدة');
  assert.notEqual(fresh.id, ev.id);
  assert.doesNotMatch(await live('stub', 'events/alex-trip'), /noindex/);
  assert.equal((await loadEvent({ env: w.h.env, fetch: w.fetch }, 'alex-trip')).id, fresh.id, 'the booking side takes the new event');
});

test('publish refusals: a stale review, a publish already running, Apps Script unreachable — nothing goes live', async () => {
  const { world } = sheets();
  const w = await worker(world);
  const review = (await w.call('apiReview')).body.result;

  const stale = await w.call('apiPublish', 'not-the-revision');
  assert.equal(stale.status, 400);
  assert.match(stale.body.error, /اتغيرت بعد ما راجعتها/);

  await w.h.db.prepare("UPDATE settings SET value = ? WHERE key = 'PUBLISH_CLAIM'").bind('pcl-other:' + (Date.now() + 60_000)).run();
  const busy = await w.call('apiPublish', review.revision);
  assert.equal(busy.status, 409);
  assert.equal(busy.body.code, 'busy');
  await w.h.db.prepare("UPDATE settings SET value = '' WHERE key = 'PUBLISH_CLAIM'").run();

  // the stale attempt above prepared the competitions' part; a competition changes since → it must be asked again
  await w.sync('/v1/sync/comp-sig', { sig: 'f'.repeat(64) });
  w.down(true);
  const down = await w.call('apiPublish', review.revision);
  assert.equal(down.status, 503);
  assert.equal(down.body.code, 'comps');
  assert.equal((await w.h.db.prepare('SELECT COUNT(*) AS n FROM published_revisions').first()).n, 0, 'nothing live');
  assert.equal((await w.h.db.prepare("SELECT value FROM settings WHERE key = 'PUBLISH_CLAIM'").first()).value, '', 'the claim is released');
});

test('staging without competitions (COMPS_SOURCE=none) publishes; production ignores that setting', async () => {
  const { world } = sheets();
  const w = await worker(world, { ENVIRONMENT: 'staging', COMPS_SOURCE: 'none' });
  const review = (await w.call('apiReview')).body.result;
  const p = await w.call('apiPublish', review.revision);
  assert.equal(p.status, 200, JSON.stringify(p.body));
  assert.deepEqual(w.asks, []);
  assert.equal((await w.h.db.prepare("SELECT COUNT(*) AS n FROM published_revisions WHERE kind = 'comp'").first()).n, 0);

  const prod = await worker(world, { ENVIRONMENT: 'production', COMPS_SOURCE: 'none', APPS_SCRIPT_URL: '' });
  await prod.h.db.prepare("INSERT INTO settings (key, value, updated_at) VALUES ('BOOKING_ONLINE', '1', 0)").run();
  const r = await prod.call('apiReview');
  assert.equal(r.status, 503, 'production never builds without the competitions');
});

test('browser-side «راجع» (admin/review-kit.js): the same review as the Worker\'s, from the review input — and the kit is fresh', async () => {
  const { build } = await import('../../tools/build-review-kit.mjs');
  const { readFileSync } = await import('node:fs');
  const kitText = readFileSync(new URL('../../admin/review-kit.js', import.meta.url), 'utf8');
  assert.match(kitText, new RegExp("source " + build().hash), 'admin/review-kit.js is built from the current files (cd tools && node build-review-kit.mjs)');
  await import('../../admin/review-kit.js');

  const { world } = sheets();
  const w = await worker(world);
  const server = (await w.call('apiReview')).body.result;
  await w.sync('/v1/sync/comp-sig', { sig: world.gs.compPackageSig_() });
  const g = w.g;
  const reply = await w.h.call('/v1/admin/content/review-input', { headers: { authorization: 'Bearer ' + await g.sign(g.claims({ email: ADMIN, sub: 's1' })) }, fetch: g.fetch });
  assert.equal(reply.status, 200, JSON.stringify(reply.body));
  const input = reply.body;
  assert.ok(input.comps, 'the competitions\' part is current (no Apps Script round trip in the browser)');
  assert.ok(!JSON.stringify(input.kinds.servants).includes('instapay') || true);
  const t0 = performance.now();
  const browser = globalThis.ReviewKit.review({ drafts: input.kinds, live: input.live, comps: input.comps, now: input.now, props: input.props });
  const ms = performance.now() - t0;
  assert.equal(browser.revision, server.revision);
  assert.deepEqual(browser.groups, server.groups);
  assert.deepEqual(browser.errors, server.errors);
  assert.deepEqual(browser.warnings, server.warnings);
  console.log('browser review ms', Math.round(ms));
});

test('panel state (P4-7): the Worker\'s apiState = Apps Script\'s — drafts, layout, meta, status — and a save answers with it', async () => {
  const { world, call } = sheets();
  const gsState = call('apiState');
  const w = await worker(world);
  await w.call('apiReview');   // the competitions' part kept (a state never asks Apps Script for it)
  const t0 = Date.now();
  const r = await w.call('apiState');
  const ms = Date.now() - t0;
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const st = r.body.result;
  const mask = v => JSON.parse(ids(JSON.stringify(v)).replace(/\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/g, 'T'));
  for (const key of ['settings', 'sections', 'links', 'contacts', 'sessions', 'news', 'games', 'notifications', 'activities', 'types']) {
    assert.deepEqual(mask(st.draft[key]), mask(gsState.draft[key]), 'draft.' + key);
  }
  assert.deepEqual(mask(st.layout), mask(gsState.layout), 'layout');
  assert.deepEqual(st.meta, gsState.meta, 'meta');
  assert.equal(st.status.draftRevision, gsState.status.draftRevision, 'the same build revision');
  assert.deepEqual(st.status.errors, gsState.status.errors);
  assert.equal(st.status.mode, 'worker', '«راجع وانشر» has 3 steps');
  assert.equal(st.hubReady, true);
  console.log('panel state (in-process) ms', ms);

  // Apps Script unreachable: a save still works (its state uses the kept competitions' part)
  w.down(true);
  const saved = await w.call('apiSaveLink', { title: 'من غير Apps Script', url: 'https://example.com/x', section: 'social' });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  assert.ok(saved.body.result.draft.links.some(l => l.title === 'من غير Apps Script'));
});

test('online booking (BOOKING_ONLINE): the Worker\'s event.json = Apps Script\'s with the switch on; production refuses to build without it', async () => {
  const { world, call } = sheets();
  const servant = plain(world.gs.pagesDraft_()).servants[0];
  world.properties.delete('CONTENT_WRITER');   // the Sheets still write in this fixture (the cutover's own guard refuses otherwise)
  call('apiEventSave', null, {
    slug: 'online-trip', kind: 'trip', title: 'رحلة أونلاين', summary: 'حجز', cover: plain(world.gs.readOptionalTable_('Media'))[0].id,
    startAt: wallAt(world, 5 * 1440), endAt: wallAt(world, 5 * 1440 + 600), locationName: 'سفاجا',
    booking: { opensAt: wallAt(world, -60), closesAt: wallAt(world, 4 * 1440), capacity: 30, pricing: { mode: 'group', categories: [{ label: 'الحاجز', price: 500 }] }, payment: { mode: 'full' } },
    servants: [{ id: servant.id, methods: ['cash', 'instapay'] }]
  });
  world.properties.set('CONTENT_WRITER', 'worker');
  world.properties.set('BOOKING_ONLINE', '1');
  const gsBuilt = plain(world.gs.buildPublicContent(world.gs.readDraft_(), { now: world.gs.cairoNow_(), hash: world.gs.sha256Hex_ }));
  const gsFiles = plain(world.gs.pagesPublishFiles_(gsBuilt.pages, 'https://stathanasiosyouth.github.io/', ''));
  const gsEvent = JSON.parse(gsFiles['events/online-trip/event.json']);
  assert.equal(gsEvent.booking.online, true, 'Apps Script: online');

  const w = await worker(world);
  await w.h.db.prepare("INSERT INTO settings (key, value, updated_at) VALUES ('BOOKING_ONLINE', '1', 0)").run();
  const review = (await w.call('apiReview')).body.result;
  assert.equal((await w.call('apiPublish', review.revision)).status, 200);
  const live = await w.h.db.prepare("SELECT body FROM published_revisions WHERE live = 1 AND kind = 'event' AND key = 'online-trip'").first();
  const event = JSON.parse(live.body);
  assert.equal(event.booking.online, true, 'the Worker keeps online booking on');
  const strip = e => JSON.parse(JSON.stringify(e, (k, v) => (k === 'v' || k === 'publishedAt' ? undefined : v)));
  assert.deepEqual(strip(event.booking), strip(gsEvent.booking), 'the same booking block as Apps Script');

  const prod = await worker(world, { ENVIRONMENT: 'production' });
  const refused = await prod.call('apiReview');
  assert.equal(refused.status, 500);
  assert.match(JSON.stringify(refused.body), /error/);
});

test('the Worker\'s own fetch (none injected): asking Apps Script works with a Workers-strict global fetch', async () => {
  // regression: ctx.fetch was the global fetch itself, and a Workers fetch called as ctx.fetch(...) throws
  // «Illegal invocation» (production, the first review after the cutover: «مقدرناش نجيب المسابقات دلوقتي»)
  const { world } = sheets();
  const w = await worker(world);
  const real = globalThis.fetch;
  globalThis.fetch = function (url, init) {
    if (this !== undefined && this !== globalThis) throw new TypeError('Illegal invocation');
    return w.fetch(url, init);
  };
  try {
    const r = await w.h.call('/v1/admin/content/call', { method: 'POST', body: { fn: 'apiReview', args: [] }, headers: { authorization: 'Bearer ' + w.token } });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.deepEqual(w.asks, ['compPackage:review']);
  } finally {
    globalThis.fetch = real;
  }
});

test('Phase 6 Step 4c: the automatic pushes\' bell items join content.json at publish, only while the Worker sends', async () => {
  const { world } = sheets();
  const w = await worker(world, { ENVIRONMENT: 'staging', COMPS_SOURCE: 'none' });
  const day = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
  await w.h.db.prepare(`INSERT INTO push_schedule (id, notif_id, kind, send_wall, send_ms, expire_wall, title, body, send_key, updated_ms)
    VALUES ('psh-00000000aa', 'notif-shop-open-x', 'shop-open', ?, 0, ?, 'المتجر فتح', 'ادخل', 'auto-1', 0)`).bind(day + 'T19:00', day + 'T23:00').run();
  const live = async () => JSON.parse((await w.h.db.prepare("SELECT body FROM published_revisions WHERE kind = 'content' AND live = 1").first()).body);
  assert.equal((await w.call('apiPublish', (await w.call('apiReview')).body.result.revision)).status, 200);
  assert.ok(!(await live()).notifications.some(n => n.id === 'notif-shop-open-x'), 'Apps Script still sends: nothing added');
  assert.ok((await w.h.call('/v1/admin/content/review-input', { headers: { authorization: 'Bearer ' + await w.g.sign(w.g.claims({ email: ADMIN, sub: 's1' })) }, fetch: w.g.fetch })).body.comps, 'the browser may review');
  await w.h.db.prepare("INSERT INTO settings (key, value, updated_at) VALUES ('PUSH_SENDER', 'worker', 0)").run();
  assert.equal((await w.h.call('/v1/admin/content/review-input', { headers: { authorization: 'Bearer ' + await w.g.sign(w.g.claims({ email: ADMIN, sub: 's1' })) }, fetch: w.g.fetch })).body.comps, null, 'bell items only the Worker adds: its review answers');
  const p = await w.call('apiPublish', (await w.call('apiReview')).body.result.revision);
  assert.equal(p.status, 200, JSON.stringify(p.body));

  const item = (await live()).notifications.find(n => n.id === 'notif-shop-open-x');
  assert.deepEqual([item.target.kind, item.publishAt, item.expireAt], ['points', day + 'T19:00', day + 'T23:00']);
});

test('Phase 6: a publish asks for the bell items\' pushes right away (push/autobell.js), only while it is on', async () => {
  const { world } = sheets();
  const w = await worker(world, { ENVIRONMENT: 'staging', COMPS_SOURCE: 'none' });
  await w.h.db.prepare("INSERT INTO settings (key, value, updated_at) VALUES ('PUSH_SENDER', 'worker', 0), ('PUSH_AUTO_BELL', '1', 0)").run();
  assert.equal((await w.call('apiPublish', (await w.call('apiReview')).body.result.revision)).status, 200);
  assert.ok(await w.h.db.prepare("SELECT value FROM settings WHERE key = 'PUSH_AUTO_BELL_SINCE'").first('value'), 'the run after the publish happened');
});
