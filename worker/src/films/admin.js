/*
 * P7 — «الأفلام» in the admin (films.manage). The list with each film's state, today's views and the uploaded files;
 * publish / unpublish; a single-file upload through the Worker (a panel session: small fixes; the whole film goes up
 * with tools/film-upload.mjs, straight into R2 through wrangler, since a tool in Production has no panel session).
 * The switches FILMS and OUR_CHURCH are in «خبزنا اليومي ← الإعدادات» (Primary Admin only, bread/admin.js).
 */

import { ApiError } from '../lib/http.js';
import { retry } from '../lib/db.js';
import { activityStmt } from '../lib/activity.js';
import { limit } from '../lib/ratelimit.js';
import { filmsState, forgetFilmsState, cairoDay, filmKey } from './films.js';

export const FILM_UPLOAD_MAX_BYTES = 24 * 1024 * 1024;   // a 6 s segment at 1080p is ~4 MB; the teaser at 720p ~18 MB
const bad = message => new ApiError('invalid', 'films', { message });
const PART = /^[a-z0-9][a-z0-9._-]{0,80}$/;
const TYPES = /\.(m3u8|m4s|mp4|jpg|webp|vtt)$/;
// films a day in full before the free road (Worker → R2) should move to media.<domain> (P1 decision; plan §3.6)
export const VIEWS_WATCH = 80;

async function filmRow(db, slug) {
  const f = await retry(() => db.prepare('SELECT * FROM films WHERE slug = ?').bind(slug).first());
  if (!f) throw new ApiError('notfound');
  return f;
}

/* GET /v1/admin/films */
export async function adminFilms(ctx) {
  const db = ctx.env.DB;
  const day = cairoDay();
  const [films, views, sw] = await retry(() => db.batch([
    db.prepare('SELECT slug, title, ver, status, duration, files, bytes, updated_at, updated_by FROM films ORDER BY slug'),
    db.prepare('SELECT slug, SUM(CASE WHEN day = ? THEN n ELSE 0 END) AS today, SUM(n) AS total FROM film_views GROUP BY slug').bind(day),
    db.prepare("SELECT key, value FROM settings WHERE key IN ('FILMS', 'OUR_CHURCH')")
  ]));
  const v = Object.fromEntries(views.results.map(r => [r.slug, r]));
  const s = Object.fromEntries(sw.results.map(r => [r.key, r.value]));
  return {
    films: films.results.map(f => ({ ...f, today: v[f.slug]?.today || 0, total: v[f.slug]?.total || 0 })),
    switches: { films: s.FILMS === '1', church: s.OUR_CHURCH === '1' },
    watch: VIEWS_WATCH, day
  };
}

/* POST /v1/admin/films/:slug  { status: 'published' | 'draft' } */
export async function adminFilmSave(ctx) {
  const db = ctx.env.DB;
  const f = await filmRow(db, ctx.params.slug);
  const b = ctx.body || {};
  if (!['published', 'draft'].includes(b.status)) throw bad('اختار الحالة.');
  if (b.status === 'published' && !f.files) throw bad('لسه مفيش ملفات مرفوعة للفيلم ده.');
  const now = Date.now(), by = ctx.actor.email;
  await retry(() => db.batch([
    db.prepare('UPDATE films SET status = ?, updated_at = ?, updated_by = ? WHERE slug = ?').bind(b.status, now, by, f.slug),
    activityStmt(db, { actor: by, actorName: ctx.actor.name, action: 'films.' + (b.status === 'published' ? 'publish' : 'unpublish'), entityType: 'film', entityId: f.slug, summary: (b.status === 'published' ? 'نشر فيلم: ' : 'وقف نشر فيلم: ') + f.title })
  ]));
  forgetFilmsState();
  await filmsState(ctx.env, Date.now(), true);
  return adminFilms(ctx);
}

/* POST /v1/admin/films/:slug/file?p=<q>/<file> (raw body): one file (a replaced segment, a list) */
export async function adminFilmUpload(ctx) {
  const db = ctx.env.DB;
  const f = await filmRow(db, ctx.params.slug);
  await limit(ctx, 'films.upload', ctx.actor.email, 4000, 3600);
  const p = new URL(ctx.request.url).searchParams.get('p') || '';
  const parts = p.split('/');
  if (!parts.length || parts.length > 2 || !parts.every(x => PART.test(x)) || !TYPES.test(p)) throw bad('مسار الملف مش سليم.');
  const key = filmKey(f.slug, f.ver, parts);
  const bytes = ctx.raw;
  if (!bytes || !bytes.byteLength) throw bad('الملف فاضي.');
  const old = await ctx.env.FILMS.head(key);
  await ctx.env.FILMS.put(key, bytes);
  await retry(() => db.prepare('UPDATE films SET files = files + ?, bytes = bytes + ?, updated_at = ? WHERE slug = ?')
    .bind(old ? 0 : 1, bytes.byteLength - (old ? old.size : 0), Date.now(), f.slug).run());
  return { key, size: bytes.byteLength, replaced: !!old };
}

/* GET /v1/admin/films/:slug/files → what is in R2 already (the upload tool skips those of the same size) */
export async function adminFilmFiles(ctx) {
  const f = await filmRow(ctx.env.DB, ctx.params.slug);
  const prefix = `films/${f.slug}/${f.ver}/`;
  const out = [];
  let cursor;
  do {
    const r = await ctx.env.FILMS.list({ prefix, cursor, limit: 1000 });
    for (const o of r.objects) out.push([o.key.slice(prefix.length), o.size]);
    cursor = r.truncated ? r.cursor : undefined;
  } while (cursor);
  return { prefix, files: out };
}
