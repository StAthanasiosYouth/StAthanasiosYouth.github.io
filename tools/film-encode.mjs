// P7: turn a film into HLS for the site's own player (fMP4 segments of 6 s, keyframe every 2 s, four qualities).
// Uses the ffmpeg already on this machine (no install). One pass: the picture is scaled four ways; each quality carries
// its own AAC 96k stereo track (simplest for every player: native HLS on Safari/iOS/Chrome, hls.js elsewhere).
// Output (not in the repo): <out>/master.m3u8, <out>/v360|v540|v720|v1080/{index.m3u8, init.mp4, seg_NNN.m4s}
// Usage: node tools/film-encode.mjs <film.mp4> <out dir> [--sample=120]   (--sample: only the first N seconds, for Staging)
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, readdirSync, statSync, renameSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const [srcArg, outArg] = process.argv.slice(2).filter(a => !a.startsWith('--'));
const sample = Number((process.argv.find(a => a.startsWith('--sample=')) || '').split('=')[1]) || 0;
const src = srcArg && resolve(srcArg), out = outArg && resolve(outArg);
if (!src || !out) { console.error('usage: node tools/film-encode.mjs <film.mp4> <out dir> [--sample=120]'); process.exit(2); }

// [name, height, crf ceiling (maxrate), bufsize, bandwidth for the master list]
const Q = [['360', 360, '800k', '1600k', 950000], ['540', 540, '1600k', '3200k', 1800000], ['720', 720, '2800k', '5600k', 3000000], ['1080', 1080, '4800k', '9600k', 5000000]];
for (const [n] of Q) mkdirSync(join(out, 'v' + n), { recursive: true });

const split = `[0:v]split=${Q.length}${Q.map((_, i) => `[s${i}]`).join('')};` + Q.map(([, h], i) => `[s${i}]scale=-2:${h}:flags=lanczos,setsar=1[v${i}]`).join(';');
const args = ['-v', 'error', '-stats', '-y', ...(sample ? ['-t', String(sample)] : []), '-i', src, '-filter_complex', split];
Q.forEach((_, i) => args.push('-map', `[v${i}]`, '-map', '0:a:0'));
args.push('-c:v', 'libx264', '-preset', 'slow', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-crf', '21',
  '-g', '50', '-keyint_min', '50', '-sc_threshold', '0', '-force_key_frames', 'expr:gte(t,n_forced*2)');
Q.forEach(([, , max, buf], i) => args.push(`-maxrate:v:${i}`, max, `-bufsize:v:${i}`, buf));
args.push('-c:a', 'aac', '-b:a', '96k', '-ac', '2', '-ar', '48000',
  '-f', 'hls', '-hls_time', '6', '-hls_playlist_type', 'vod', '-hls_segment_type', 'fmp4', '-hls_flags', 'independent_segments',
  '-hls_fmp4_init_filename', 'init.mp4', '-hls_segment_filename', join(out, 'v%v', 'seg_%03d.m4s'),
  '-var_stream_map', Q.map(([n], i) => `v:${i},a:${i},name:${n}`).join(' '), join(out, 'v%v', 'index.m3u8'));
// ffmpeg writes each quality's init_<i>.mp4 to the working folder while its list expects it beside the list: run in <out>
// and move each one into its quality's folder
execFileSync('ffmpeg', args, { stdio: 'inherit', cwd: out });
Q.forEach(([n], i) => { const f = join(out, `init_${i}.mp4`); if (existsSync(f)) renameSync(f, join(out, 'v' + n, `init_${i}.mp4`)); });
for (const [n] of Q) if (!readdirSync(join(out, 'v' + n)).some(f => f.startsWith('init'))) throw new Error('no init segment for ' + n);

// our own master list (ffmpeg's would name the folders by index): the qualities from small to large
const master = ['#EXTM3U', '#EXT-X-VERSION:7', '#EXT-X-INDEPENDENT-SEGMENTS'];
for (const [n, h, , , bw] of Q) master.push(`#EXT-X-STREAM-INF:BANDWIDTH=${bw},RESOLUTION=${Math.round(h * 16 / 9)}x${h},CODECS="avc1.640028,mp4a.40.2"`, `v${n}/index.m3u8`);
writeFileSync(join(out, 'master.m3u8'), master.join('\n') + '\n');

let files = 1, bytes = 0;
for (const [n] of Q) for (const f of readdirSync(join(out, 'v' + n))) { files++; bytes += statSync(join(out, 'v' + n, f)).size; }
console.log(`ok: ${files} files, ${(bytes / 1e9).toFixed(2)} GB in ${out}`);
