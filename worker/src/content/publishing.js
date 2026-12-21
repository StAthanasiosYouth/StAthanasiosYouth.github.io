/*
 * REVIEW AND PUBLISH ON THE WORKER (Phase 4 P4-4 / P4-6, docs/CONTENT-MIGRATION-PLAN.md §9).
 *
 * apiReview / apiPreview / apiPublish run the SAME Publish.gs code as today
 * (reviewNow_, apiPreview, publishNow_) on the drafts held in memory
 * (runtime.js). This module gives that code what it used to fetch:
 *
 *   what is live        the live content.json in published_revisions (workerLiveContent_)
 *   the competitions    their part from Apps Script / comp_package (comps.js; hybrid, one button)
 *   the page shell      pages/index.html from the site's repository (pagesShellText_ cache)
 *   where files go      publishToWorker_ collects them; the caller stores them in the SAME D1
 *                       batch as the drafts' after-publish changes (pages' liveV, Activity) —
 *                       live at once, the GitHub mirror follows in the background
 *   media bytes         none: the library's files go to GitHub when uploaded (P4-5, media.js)
 *
 * One publish at a time: settings.PUBLISH_CLAIM (a claim with an expiry), not a lock.
 */

import { ApiError } from '../lib/http.js';
import { retry } from '../lib/db.js';
import { randomId } from '../lib/hash.js';
import { githubConfig, readText } from '../lib/github.js';
import { preparePublish, pathKind } from '../publish.js';
import { makeJob } from '../jobs.js';
import { compPackage, compCommitOf, commitComps, NONE_PART } from './comps.js';
import { COMP_CALLS } from './compdrafts.js';
import { sha256Sync } from './services.js';
import { runtimePoints } from '../store/shop.js';
import { senderOn } from '../push/send.js';
import { bellItems } from '../push/schedule.js';
import { autoBellTick } from '../push/autobell.js';

export const BUILD_CALLS = new Set(['apiReview', 'apiPreview', 'apiPublish']);

/*
 * Calls whose answer is NOT the panel state (P4-7: every other call answers with apiStateFor_,
 * like Apps Script, so the page redraws exactly as today — that state holds the build's status,
 * hence the same competitions' part as a review).
 */
export const STATE_FREE = new Set([
  'apiServants', 'apiServantSave', 'apiServantSetActive', 'apiServantDelete', 'apiPayMethodsSave', 'apiServantPayApprove',
  'apiPages', 'apiPage', 'apiPageSave', 'apiPageSetEnabled', 'apiPageArchive', 'apiPageDelete',
  'apiPageMediaSave', 'apiPageMediaOrder', 'apiPageMediaDelete', 'apiPagePreview',
  'apiEvents', 'apiEvent', 'apiEventSave', 'apiEventSetEnabled', 'apiEventArchive', 'apiEventDelete',
  'apiMediaPreview', 'apiMediaLibrary', 'apiImportPreview',
  ...COMP_CALLS
]);
const CLAIM_MS = 2 * 60 * 1000;
const EMPTY_COMPS = { index: [], live: {}, withdrawn: [], byId: {}, slugs: {}, media: [] };
const hex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
const enc = new TextEncoder();

/*
 * The page shell (pages/index.html, Pages.gs pagesShellText_): kept in D1 (settings PAGES_SHELL,
 * the text with when it was read) so a publish never waits for GitHub; read again in the
 * background after SHELL_FRESH_MS (it changes only when the site's code does).
 */
const SHELL_FRESH_MS = 6 * 3600 * 1000;

async function fetchShell(ctx, path = 'pages/index.html', key = 'PAGES_SHELL') {
  const cfg = githubConfig(ctx.env);
  if (cfg.error) return '';
  const text = await readText(cfg, path, ctx.fetch);
  // kept even when empty (no shell in the repository: Pages.gs uses its built-in copy, as Apps Script did)
  await retry(() => ctx.env.DB.prepare("INSERT INTO settings (key, value, updated_at, updated_by) VALUES (?, ?, ?, 'worker') ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at")
    .bind(key, text || '', Date.now()).run()).catch(() => {});
  return text;
}

async function pageShell(ctx, path, key = 'PAGES_SHELL') {
  const row = await retry(() => ctx.env.DB.prepare('SELECT value, updated_at FROM settings WHERE key = ?').bind(key).first()).catch(() => null);
  if (row) {
    if (Date.now() - row.updated_at > SHELL_FRESH_MS) ctx.defer(fetchShell(ctx, path, key));
    return row.value;
  }
  return fetchShell(ctx, path, key);
}

/*
 * The competitions' part built here, from the drafts in memory (docs/PHASE5-PLAN.md §3o): the same
 * compBuildPublic_ / compPublishFiles_ Apps Script runs, the same shape as its answer.
 */
async function localCompPart(ctx, { g, media, now, publishing, items }) {
  // the prizes are D1's: the picture of an active one goes to the site with the rest
  const draft = { ...g.compDraft_(), items };
  const errors = [];
  const warnings = [];
  const built = g.compBuildPublic_(draft, {
    media, now, hash: g.compKeyedHash_,
    error: (where, message) => errors.push({ where, message }),
    warn: (where, message) => warnings.push({ where, message })
  });
  let files = {};
  if (publishing && !errors.length) {
    const needShell = Object.keys(built.live).some(id => !built.live[id].comp || built.live[id].comp.liveVersion !== built.live[id].version);
    const shell = needShell ? await pageShell(ctx, 'competition/index.html', 'COMP_SHELL') : '';
    files = g.compPublishFiles_(built, (ctx.env.SITE_URL || '').replace(/\/?$/, '/'), now, shell && g.compShellOk_(shell) ? shell : '');
  }
  return { ...NONE_PART, none: false, built, errors, warnings, modules: draft.modules, files, reviewInfo: g.compReviewInfo_(built), stableUntil: g.compStableUntil_(draft, now), sig: 'worker', prepared: true, fresh: false };
}

/*
 * An event that was live and is not in this publish's list leaves the site: taken down, or deleted
 * for good (its draft row is gone, so Pages.gs cannot name it). Decided from what D1 serves now, so a
 * publish that failed is simply retried; a new event that reuses the slug is in the list and kept.
 * The stub is replaced too: the old one carries the title and the poster for search and link previews.
 */
const GONE_STUB = [
  '<!doctype html>',
  '<html lang="ar" dir="rtl">',
  '<head>',
  '  <meta charset="utf-8">',
  '  <meta name="viewport" content="width=device-width, initial-scale=1">',
  '  <meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'self\'; font-src \'self\'">',
  '  <meta name="robots" content="noindex">',
  '  <title>الفعالية مش متاحة</title>',
  '  <link rel="stylesheet" href="../../assets/css/page.css">',
  '</head>',
  '<body>',
  '  <main class="pg"><p class="pg-note">الفعالية دي مش متاحة دلوقتي. <a href="../../">ارجع للموقع</a></p></main>',
  '</body>',
  '</html>',
  ''
].join('\n');

async function withdrawGoneEvents(db, files) {
  if (!files['content.json']) return { files, gone: [] };
  const listed = new Set((JSON.parse(files['content.json']).events || []).map(e => e.slug));
  const live = await retry(() => db.prepare("SELECT key FROM published_revisions WHERE live = 1 AND kind = 'event' AND withdrawn = 0").all());
  const gone = live.results.map(r => r.key).filter(slug => !listed.has(slug));
  const out = { ...files };
  for (const slug of gone) {
    out['events/' + slug + '/event.json'] = JSON.stringify({ schema: 1, slug, withdrawn: true }, null, 2) + '\n';
    out['events/' + slug + '/index.html'] = GONE_STUB;
  }
  return { files: out, gone };
}

async function release(db, id) {
  await retry(() => db.prepare("UPDATE settings SET value = '' WHERE key = 'PUBLISH_CLAIM' AND value LIKE ?").bind(id + ':%').run()).catch(() => {});
}

/*
 * Before the call: everything the build reads, then the hooks. Returns
 * { statements(), finish(), release() } for runtime.js (null for other calls).
 */
export async function setupBuild(ctx, { fn, g, hooks, services, email, compLocal, items, draftNow }) {
  if (!BUILD_CALLS.has(fn) && STATE_FREE.has(fn)) return null;
  const db = ctx.env.DB;
  const publishing = fn === 'apiPublish';
  const now = Date.now();
  // a publish takes the claim in the same round trip as its reads (released by its own write batch)
  const claimId = publishing ? randomId('pcl-') : null;
  const claimStmt = claimId ? [db.prepare(
    "UPDATE settings SET value = ?, updated_at = ? WHERE key = 'PUBLISH_CLAIM' AND (value = '' OR CAST(substr(value, instr(value, ':') + 1) AS INTEGER) < ?) RETURNING key"
  ).bind(claimId + ':' + (now + CLAIM_MS), now, now)] : [];
  let claimed = false;

  try {
    // the build's own library index, as the competitions' part needs it (Content.gs: mediaIndex_(draft.media))
    const wall = g.cairoNow_();
    const media = g.mediaIndex_(g.readDraft_().media);

    // in parallel: the claim + what is live (every file's hash, the text of content.json only), the
    // competitions' part, the page shell (a publish)
    const [reads, pkg, shell] = await Promise.all([
      retry(() => db.batch([
        ...claimStmt,
        db.prepare('SELECT kind, key, hash FROM published_revisions WHERE live = 1'),
        db.prepare("SELECT body FROM published_revisions WHERE live = 1 AND kind = 'content' AND key = 'site'")
      ])),
      compLocal ? localCompPart(ctx, { g, media, now: wall, publishing, items })
        : compPackage(ctx, { mode: publishing ? 'publish' : BUILD_CALLS.has(fn) ? 'review' : 'state', now: wall, media, by: email }),
      publishing ? pageShell(ctx) : null
    ]);
    if (claimId) {
      claimed = reads[0].results.length === 1;
      if (!claimed) throw new ApiError('busy', 'a publish is running');
    }
    const [hashes, site] = claimId ? reads.slice(1) : reads;
    if (shell) services.CacheService.getScriptCache().put('pages:shell', shell, 600);
    const liveHash = new Map(hashes.results.map(r => [r.kind + '\u0000' + r.key, r.hash]));
    const liveContent = site.results[0] ? JSON.parse(site.results[0].body) : null;
    hooks.use('workerLiveContent_', () => (liveContent ? JSON.parse(JSON.stringify(liveContent)) : null));
    hooks.use('publishMode_', () => 'worker');
    // nothing live yet = the first publish (the Worker is the truth; GitHub is only its mirror)
    hooks.use('lastPublished_', () => null);
    hooks.use('fetchPublishedContent_', () => null);

    const points = await runtimePoints(ctx.env.DB, pkg.none ? null : pkg.points);
    // Phase 6 Step 4c: the automatic pushes' bell items join the site with this publish (push/schedule.js)
    const bells = (await senderOn(db).catch(() => false)) ? await bellItems(db).catch(() => []) : [];
    // inside the build, so the review and the publish see the same notifications (g.buildHub_ is the original)
    if (bells.length) {
      hooks.use('buildHub_', (draft, c) => {
        const hub = g.buildHub_(draft, c);
        const have = new Set(hub.notifications.map(n => n.id));
        hub.notifications = hub.notifications.concat(bells.filter(b => !have.has(b.id)).map(b => ({ ...b })))
          .sort((a, b) => (a.publishAt > b.publishAt ? -1 : a.publishAt < b.publishAt ? 1 : 0));
        return hub;
      });
    }
    // removing a picture asks what uses it (Media.gs mediaUsage_): it keeps seeing the competitions and the prizes
    const usage = fn === 'apiDeleteMedia' || fn === 'apiPurgeMedia' ? draftNow() : null;
    hooks.use('compDraft_', () => (pkg.none && !points ? usage : { ...(usage || {}), points, modules: pkg.modules }));
    hooks.use('compBuildPublic_', (draft, c) => {
      (pkg.errors || []).forEach(e => c.error(e.where, e.message));
      (pkg.warnings || []).forEach(w => c.warn(w.where, w.message));
      return pkg.built ? JSON.parse(JSON.stringify(pkg.built)) : JSON.parse(JSON.stringify(EMPTY_COMPS));
    });
    hooks.use('compReviewInfo_', () => ({ ...(pkg.reviewInfo || {}) }));
    hooks.use('compPublishFiles_', () => ({ ...(pkg.files || {}) }));
    hooks.use('compWriteSnapshots_', () => 0);   // Apps Script wrote them when it prepared the part; here comp_versions, in the batch (runtime.js)

    let commit = null;
    let sent = null;
    // Apps Script's competitions: it is told what went live. The Worker's own: liveVersion is a draft change like pages' liveV (the real code)
    if (!compLocal) hooks.use('compAfterCommit_', () => { commit = compCommitOf(pkg); });
    hooks.use('publishClaim_', () => claimId || 'review');
    hooks.use('publishDropClaim_', () => {});
    hooks.use('publishShadow_', () => {});
    hooks.use('mediaForPublish_', () => ({ binaries: {}, ids: [] }));
    hooks.use('githubCommitFiles_', () => { throw new Error('a publish commits no media: the library sends them at upload'); });
    hooks.use('publishToWorker_', (files, revision, at, by) => {
      sent = { files, revision, at, by };
      const unchanged = Object.entries(files).every(([path, text]) => {
        const where = pathKind(path);
        return where && liveHash.get(where.kind + '\u0000' + where.key) === hex(sha256Sync(enc.encode(text)));
      });
      return { unchanged, live: true };
    });
    let mirrorId = null;
    let released = false;
    // the claim ends with the publish's own write batch (no extra round trip)
    const releaseStmt = () => (claimId ? [db.prepare("UPDATE settings SET value = '' WHERE key = 'PUBLISH_CLAIM' AND value LIKE ?").bind(claimId + ':%')] : []);
    return {
      pkg,
      // the revisions this publish stores, in the caller's batch
      async statements() {
        if (!sent) return releaseStmt();
        const { files, gone } = await withdrawGoneEvents(db, sent.files);
        const prepared = await preparePublish(db, { id: 'pub-' + sent.revision + '-' + sent.at, mode: 'worker', by: sent.by || email, at: sent.at, files });
        if (prepared.replayed) return releaseStmt();
        if (prepared.result.changed.length) mirrorId = prepared.result.id;
        // the bookings filter lists event_cfg: a gone event with no bookings leaves it (one with bookings keeps its records reachable)
        const forget = gone.length ? [db.prepare(
          "UPDATE event_cfg SET withdrawn = 1 WHERE source <> 'fixture' AND slug IN (SELECT value FROM json_each(?)) AND NOT EXISTS (SELECT 1 FROM bookings b WHERE b.event_id = event_cfg.id)"
        ).bind(JSON.stringify(gone))] : [];
        return prepared.stmts.concat(forget, releaseStmt());
      },
      // after the batch, never on the admin's wait: the mirror, and Apps Script told what went live
      async finish() {
        released = true;
        if (mirrorId && ctx.env.JOBS) ctx.defer(ctx.env.JOBS.send(makeJob('publish.mirror', { id: mirrorId })));
        // a new bell item goes as a push right after the publish, not a minute later (push/autobell.js)
        if (sent) ctx.defer(autoBellTick(ctx.env, Date.now(), ctx.fetch));
        if (commit) {
          const stamp = g.nowStamp_();
          ctx.defer(commitComps(ctx, commit, stamp).catch(err => {
            if (ctx.env.JOBS) return ctx.env.JOBS.send(makeJob('comp.commit', { ...commit, stamp }));
            console.warn('comp commit not sent: ' + (err && err.message));
          }));
        }
      },
      // a publish that stopped before its write batch: the claim goes now
      release: () => (claimId && !released ? release(db, claimId) : null)
    };
  } catch (err) {
    // the claim may have been taken in the same batch as a read that failed after it: release ours (only ours)
    if (claimId) await release(db, claimId);
    throw err;
  }
}
