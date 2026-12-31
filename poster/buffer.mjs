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
async function send(job, want, list, url) {
  const c = list.find((x) => x.service === want.service && [x.name, x.displayName].some((n) => clean(n) === clean(want.name)));
  if (!c) throw new Error('Not connected in Buffer.');
  if (c.isDisconnected || c.isLocked) throw new Error('Buffer says this account needs reconnecting.');
  if (c.isQueuePaused) throw new Error('This account\u2019s queue is paused in Buffer.');
  const text = want.caption ?? job.caption ?? job.title;
  // Never post twice: look for the same caption among this account's recent and waiting posts.
  const seen = await ask(c.key, 'query($input: PostsInput!) { posts(input: $input, first: 50) { edges { node { id text status dueAt } } } }', { input: { organizationId: c.org, filter: { channelIds: [c.id], startDate: new Date(Date.now() - 3 * 864e5).toISOString() } } });
  const same = seen.posts.edges.map((e) => e.node).find((p) => p.text.trim() === text.trim() && p.status !== 'error');
  if (same) return { postId: same.id, status: same.status, dueAt: same.dueAt, note: 'Already in Buffer, so it was not sent again.' };
  const input = {
    channelId: c.id, text, schedulingType: 'automatic', aiAssisted: job.synthetic,
    ...(job.publishAt ? { mode: 'customScheduled', dueAt: new Date(job.publishAt).toISOString() } : { mode: 'shareNow' }),
    assets: [{ video: { url } }],
    metadata: want.service === 'instagram' ? { instagram: { type: 'reel', shouldShareToFeed: true, isAiGenerated: job.synthetic } } : { tiktok: { isAiGenerated: job.synthetic } },
  };
  const { createPost: r } = await ask(c.key, 'mutation($input: CreatePostInput!) { createPost(input: $input) { __typename ... on PostActionSuccess { post { id status dueAt } } ... on MutationError { message } } }', { input });
  if (!r.post) throw new Error(r.message || r.__typename);
  return { postId: r.post.id, status: r.post.status, dueAt: r.post.dueAt };
}
async function main() {
  const job = JSON.parse(fs.readFileSync('job/job.json', 'utf8')), file = `posted/${job.name}.json`;
  if (!job.buffer?.length) return;
  const results = [];
  let list = null, all = null;
  try {
    if (job.publishAt && !(Date.parse(job.publishAt) > Date.now())) throw new Error('The posting time has already passed.');
    if (process.env.REPO_PRIVATE === 'true') throw new Error('This repository is private, so Buffer can\u2019t fetch the video. Make it public in its settings.');
    const keys = keysFrom(process.env.BUFFER_KEYS); if (!keys.length) throw new Error('The BUFFER_KEYS secret is missing.');
    list = await channels(keys);
  } catch (e) { all = e.message; }
  for (const want of job.buffer) {
    const at = { service: want.service, name: want.name };
    if (all) { results.push({ ...at, error: all }); continue; }
    try { results.push({ ...at, ...(await send(job, want, list, process.env.VIDEO_URL)) }); } catch (e) { results.push({ ...at, error: e.message }); }
  }
  fs.mkdirSync('posted', { recursive: true });
  const old = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { name: job.name, error: 'YouTube upload failed; see the Actions run.' };
  fs.writeFileSync(file, `${JSON.stringify({ ...old, buffer: results }, null, 1)}\n`);
  console.log(JSON.stringify(results, null, 1));
  const bad = results.filter((r) => r.error); bad.forEach((b) => console.error(`::error::${b.service} ${b.name}: ${b.error}`));
  if (bad.length) process.exitCode = 1;
}
if (!process.env.POSTER_TEST) await main();
