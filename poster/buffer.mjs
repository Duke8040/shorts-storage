// Schedules one video on Instagram and TikTok through Buffer's own API. Runs on GitHub after post.mjs.
// Needs the BUFFER_KEYS secret: one Buffer API key per line, one for each Buffer account.
// job.json adds: "buffer": [{ "service": "instagram", "name": "handle" }, { "service": "tiktok", "name": "handle" }], "caption": "…"
import fs from 'node:fs';
const API = process.env.FAKE_BUFFER || 'https://api.buffer.com';
const clean = (s) => String(s || '').toLowerCase().replace(/^@/, '').trim();
export const keysFrom = (s) => (s || '').split(/[\s,]+/).filter(Boolean);

export async function ask(key, query, variables = {}) {
  const r = await fetch(API, { method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify({ query, variables }) });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 || r.status === 403) throw new Error('Buffer refused a key in BUFFER_KEYS. Make a new one in Buffer.');
  if (r.status === 429) throw new Error('Buffer\u2019s request limit is used up for now.');
  if (!r.ok || j.errors?.length) throw new Error(`Buffer: ${j.errors?.[0]?.message || r.status}`);
  return j.data;
}
export async function channels(keys) {
  const out = [];
  for (const key of keys) {
    const { account } = await ask(key, 'query { account { organizations { id limits { scheduledPosts channels } } } }');
    for (const org of account.organizations) {
      const d = await ask(key, 'query($input: ChannelsInput!) { channels(input: $input) { id name displayName service isDisconnected isLocked isQueuePaused } }', { input: { organizationId: org.id } });
      for (const c of d.channels) out.push({ ...c, key, org: org.id, limits: org.limits });
    }
  }
  return out;
}
// Holding posts for a full queue, and remembering what was already sent, is for How the World Works only.
export const HTWW = 'UC-6ojYfLxHTS6kAEoGqVzgw';
export const appName = (service) => service === 'tiktok' ? 'TikTok' : 'Instagram';
export const sameAccount = (a, b) => a.service === b.service && clean(a.name) === clean(b.name);
export const isFull = (m) => /scheduled posts? limit|LimitReachedError/i.test(m || '');
export function find(list, want) {
  const c = list.find((x) => x.service === want.service && [x.name, x.displayName].some((n) => clean(n) === clean(want.name)));
  if (!c) throw new Error('Not connected in Buffer.');
  if (c.isDisconnected || c.isLocked) throw new Error('Buffer says this account needs reconnecting.');
  if (c.isQueuePaused) throw new Error('This account\u2019s queue is paused in Buffer.');
  return c;
}
// Never post twice: look for the same caption among this account's recent and waiting posts.
// For How the World Works, ask by status: the start-date filter came back without the waiting posts.
export async function existing(c, text, byStatus) {
  const input = { organizationId: c.org, filter: { channelIds: [c.id], ...(byStatus ? { status: ['scheduled', 'sending', 'sent'] } : { startDate: new Date(Date.now() - 3 * 864e5).toISOString() }) }, ...(byStatus ? { sort: [{ field: 'dueAt', direction: 'desc' }] } : {}) };
  const seen = await ask(c.key, 'query($input: PostsInput!) { posts(input: $input, first: 50) { edges { node { id text status dueAt } } } }', { input });
  const same = seen.posts.edges.map((e) => e.node).find((p) => p.text.trim() === text.trim() && p.status !== 'error');
  return same ? { postId: same.id, status: same.status, dueAt: same.dueAt, note: 'Already in Buffer, so it was not sent again.' } : null;
}
export async function create(c, { text, synthetic, publishAt, url }) {
  const input = {
    channelId: c.id, text, schedulingType: 'automatic', aiAssisted: synthetic,
    ...(publishAt ? { mode: 'customScheduled', dueAt: new Date(publishAt).toISOString() } : { mode: 'shareNow' }),
    assets: [{ video: { url } }],
    metadata: c.service === 'instagram' ? { instagram: { type: 'reel', shouldShareToFeed: true, isAiGenerated: synthetic } } : { tiktok: { isAiGenerated: synthetic } },
  };
  const { createPost: r } = await ask(c.key, 'mutation($input: CreatePostInput!) { createPost(input: $input) { __typename ... on PostActionSuccess { post { id status dueAt } } ... on MutationError { message } } }', { input });
  if (!r.post) throw new Error(r.__typename === 'LimitReachedError' ? `LimitReachedError: ${r.message}` : r.message || r.__typename);
  return { postId: r.post.id, status: r.post.status, dueAt: r.post.dueAt };
}
// What main already records, so a run started again does not repeat it. MAIN_POSTED is a copy of main's posted folder.
export function records(dir) {
  if (!dir || !fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => ({ file: `${dir}/${f}`, data: JSON.parse(fs.readFileSync(`${dir}/${f}`, 'utf8')) }));
}
async function send(job, want, list, url, waiting) {
  const ours = job.channelId === HTWW, canHold = ours && Boolean(job.publishAt);
  const c = find(list, want);
  const text = want.caption ?? job.caption ?? job.title;
  const there = await existing(c, text, ours);
  if (there) return there;
  const held = () => ({ held: true, dueAt: new Date(job.publishAt).toISOString(), caption: text, synthetic: job.synthetic, video: url, heldAt: new Date().toISOString(), note: `The ${appName(want.service)} queue is full. This is not in Buffer yet; it is sent when there is room.` });
  // A post with an earlier time is still waiting for room, so it goes first.
  if (canHold && waiting.some((w) => sameAccount(w, want) && Date.parse(w.dueAt) > Date.now() && Date.parse(w.dueAt) <= Date.parse(job.publishAt))) return held();
  try { return await create(c, { text, synthetic: job.synthetic, publishAt: job.publishAt, url }); } catch (e) { if (canHold && isFull(e.message)) return held(); throw e; }
}
async function main() {
  const job = JSON.parse(fs.readFileSync('job/job.json', 'utf8')), file = `posted/${job.name}.json`;
  if (!job.buffer?.length) return;
  const onMain = job.channelId === HTWW ? records(process.env.MAIN_POSTED) : [];
  const prior = onMain.find((r) => r.data.name === job.name)?.data.buffer ?? [];
  const waiting = onMain.filter((r) => r.data.name !== job.name).flatMap((r) => r.data.buffer ?? []).filter((b) => b.held);
  // Already in Buffer, or already held for the same time.
  const kept = (want) => prior.find((p) => sameAccount(p, want) && (p.postId || (p.held && Date.parse(p.dueAt) === Date.parse(job.publishAt))));
  const results = prior.filter((p) => !job.buffer.some((w) => sameAccount(p, w)));
  let list = null, all = null;
  if (job.buffer.some((w) => !kept(w))) {
    try {
      if (job.publishAt && !(Date.parse(job.publishAt) > Date.now())) throw new Error('The posting time has already passed.');
      if (process.env.REPO_PRIVATE === 'true') throw new Error('This repository is private, so Buffer can\u2019t fetch the video. Make it public in its settings.');
      const keys = keysFrom(process.env.BUFFER_KEYS); if (!keys.length) throw new Error('The BUFFER_KEYS secret is missing.');
      list = await channels(keys);
    } catch (e) { all = e.message; }
  }
  for (const want of job.buffer) {
    const at = { service: want.service, name: want.name }, before = kept(want);
    if (before) { results.push(before); continue; }
    if (all) { results.push({ ...at, error: all }); continue; }
    try { results.push({ ...at, ...(await send(job, want, list, process.env.VIDEO_URL, waiting)) }); } catch (e) { results.push({ ...at, error: e.message }); }
  }
  fs.mkdirSync('posted', { recursive: true });
  const old = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { name: job.name, error: 'YouTube upload failed; see the Actions run.' };
  fs.writeFileSync(file, `${JSON.stringify({ ...old, buffer: results }, null, 1)}\n`);
  console.log(JSON.stringify(results, null, 1));
  results.filter((r) => r.held).forEach((h) => console.log(`::warning::${h.service} ${h.name}: held for ${h.dueAt}, the queue is full.`));
  const bad = results.filter((r) => r.error); bad.forEach((b) => console.error(`::error::${b.service} ${b.name}: ${b.error}`));
  if (bad.length) process.exitCode = 1;
}
if (!process.env.POSTER_TEST) await main();
