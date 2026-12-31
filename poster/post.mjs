// Uploads one video to YouTube. Runs on GitHub; needs the YT_KEYS secret from Channel Studio.
// job/job.json: { name, channelId, video, title, description, tags, publishAt | privacy, madeForKids, synthetic, categoryId }
import fs from 'node:fs';
const FAKE = process.env.FAKE_GOOGLE;
const TOKEN = FAKE ? `${FAKE}/token` : 'https://oauth2.googleapis.com/token';
const API = FAKE ? `${FAKE}/youtube/v3` : 'https://www.googleapis.com/youtube/v3';
const UPLOAD = FAKE ? `${FAKE}/upload/youtube/v3` : 'https://www.googleapis.com/upload/youtube/v3';
const wait = (s) => new Promise((r) => setTimeout(r, FAKE ? 1 : s * 1000));
const stop = (m) => { console.error(`::error::${m}`); process.exit(1); };

export function check(job, now = Date.now()) {
  if (!/^[a-z0-9][a-z0-9-]{2,80}$/.test(job.name || '')) return 'name must be lowercase letters, digits and dashes';
  if (!job.title?.trim() || [...job.title].length > 100) return 'title must be 1 to 100 characters';
  if (Buffer.byteLength(job.description || '') > 5000) return 'description is over 5,000 bytes';
  if (/[<>]/.test(job.title + (job.description || ''))) return 'YouTube does not allow < or > in text';
  if ((job.tags || []).join(',').length > 480) return 'tags are too long';
  if (typeof job.madeForKids !== 'boolean') return 'madeForKids must be true or false';
  if (typeof job.synthetic !== 'boolean') return 'synthetic must be true or false: is there realistic AI-made footage or voice?';
  if (job.publishAt ? !(Date.parse(job.publishAt) > now) : !['public', 'unlisted', 'private'].includes(job.privacy)) return 'needs a future publishAt, or a privacy of public, unlisted or private';
  if ((job.buffer || []).some((b) => !['instagram', 'tiktok'].includes(b.service) || !b.name)) return 'each buffer entry needs a service (instagram or tiktok) and a name';
  if ((job.buffer || []).length && [...(job.caption ?? job.title)].length > 2200) return 'caption is over 2,200 characters';
  if (!/^job\/[\w.-]+$/.test(job.video || '') || !fs.existsSync(job.video)) return 'video must be a file in job/';
  return null;
}

async function main() {
  const job = JSON.parse(fs.readFileSync('job/job.json', 'utf8'));
  const bad = check(job); if (bad) stop(bad);
  const out = `posted/${job.name}.json`;
  if (!process.env.YT_KEYS) stop('The YT_KEYS secret is missing. Copy it from Channel Studio → Channels.');
  const keys = JSON.parse(process.env.YT_KEYS), refresh = keys.channels[job.channelId];
  if (!refresh) stop('That channel is not in YT_KEYS.');
  const t = await fetch(TOKEN, { method: 'POST', body: new URLSearchParams({ client_id: keys.clientId, client_secret: keys.clientSecret, refresh_token: refresh, grant_type: 'refresh_token' }) });
  const tok = await t.json();
  if (!t.ok) stop(`Google refused the sign-in (${tok.error}). Sign in again in Channel Studio and update YT_KEYS.`);
  const auth = { authorization: `Bearer ${tok.access_token}` };
  const get = async (p, q) => { const r = await fetch(`${API}/${p}?${new URLSearchParams(q)}`, { headers: auth }); const j = await r.json(); if (!r.ok) stop(`YouTube: ${j.error?.message}`); return j; };
  const save = (id, status, note) => { fs.mkdirSync('posted', { recursive: true }); fs.writeFileSync(out, `${JSON.stringify({ name: job.name, channelId: job.channelId, videoId: id, url: `https://youtu.be/${id}`, title: job.title, privacy: status?.privacyStatus ?? null, publishAt: status?.publishAt ?? job.publishAt ?? null, uploadedAt: new Date().toISOString(), ...(note ? { note } : {}) }, null, 1)}\n`); console.log(fs.readFileSync(out, 'utf8')); };

  // Never post twice: if this title is already among the channel's latest uploads, record that one instead.
  const me = (await get('channels', { part: 'contentDetails', id: job.channelId })).items?.[0]; if (!me) stop('Could not find the channel.');
  const last = await get('playlistItems', { part: 'contentDetails', playlistId: me.contentDetails.relatedPlaylists.uploads, maxResults: '50' });
  if (last.items.length) {
    const same = (await get('videos', { part: 'snippet,status', id: last.items.map((i) => i.contentDetails.videoId).join(',') })).items.find((v) => v.snippet.title === job.title);
    if (same) return save(same.id, same.status, 'Already on the channel, so it was not uploaded again.');
  }

  const file = fs.readFileSync(job.video), size = file.length;
  const start = await fetch(`${UPLOAD}/videos?uploadType=resumable&part=snippet,status`, {
    method: 'POST', headers: { ...auth, 'content-type': 'application/json; charset=UTF-8', 'x-upload-content-length': String(size), 'x-upload-content-type': 'video/mp4' },
    body: JSON.stringify({
      snippet: { title: job.title, description: job.description || '', tags: job.tags || [], categoryId: String(job.categoryId || 27) },
      status: { ...(job.publishAt ? { privacyStatus: 'private', publishAt: new Date(job.publishAt).toISOString() } : { privacyStatus: job.privacy }), selfDeclaredMadeForKids: job.madeForKids, containsSyntheticMedia: job.synthetic },
    }),
  });
  if (!start.ok) stop(`YouTube refused the upload: ${(await start.json()).error?.message}`);
  const url = start.headers.get('location');
  let at = 0, video = null;
  for (let tries = 0; !video && tries < 6; tries++) {
    if (tries) await wait(5 * 2 ** tries);
    try {
      if (tries) {
        const q = await fetch(url, { method: 'PUT', headers: { 'content-range': `bytes */${size}` } });
        if (q.ok) { video = await q.json(); break; }
        if (q.status !== 308) { if (q.status < 500) stop(`YouTube ended the upload (${q.status}).`); continue; }
        const m = /(\d+)$/.exec(q.headers.get('range') || ''); at = m ? Number(m[1]) + 1 : 0;
      }
      const r = await fetch(url, { method: 'PUT', headers: { 'content-type': 'video/mp4', 'content-range': `bytes ${at}-${size - 1}/${size}` }, body: file.subarray(at) });
      if (r.ok) video = await r.json(); else if (r.status < 500 && r.status !== 308) stop(`YouTube refused the file (${r.status}): ${(await r.text()).slice(0, 300)}`);
    } catch (e) { console.log(`Connection dropped: ${e.message}`); }
  }
  if (!video) stop('The upload kept failing. Nothing was posted.');
  const seen = (await get('videos', { part: 'status', id: video.id })).items?.[0]?.status || video.status;
  const want = job.publishAt ? 'private' : job.privacy, off = seen && (seen.privacyStatus !== want || (job.publishAt && !seen.publishAt && seen.privacyStatus !== 'public'));
  save(video.id, seen, off ? `YouTube set this to ${seen.privacyStatus} instead of what was asked.` : undefined);
  if (off) console.log('::warning::YouTube changed the visibility.');
}
if (!process.env.POSTER_TEST) await main();
