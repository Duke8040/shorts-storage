// Collects what Buffer knows about the Instagram and TikTok accounts into social.json, for Channel Studio to show.
// Everything in it can be read by anyone, so it holds only names, titles, times and public counts. No keys.
// Uses two or three Buffer requests per key. The free plan allows about 1,000 a month, so don't run it often.
import fs from 'node:fs';
process.env.POSTER_TEST = '1';
const { ask, keysFrom } = await import('./buffer.mjs');
const FILE = 'social.json', DAYS = 30;
const old = fs.existsSync('old-social.json') ? JSON.parse(fs.readFileSync('old-social.json', 'utf8')) : { accounts: [] };
const title = (t) => { const s = t.split('\n').map((l) => l.trim()).find(Boolean) || 'Video'; return [...s].length > 90 ? `${[...s].slice(0, 89).join('')}\u2026` : s; };
const metric = (p, ...types) => { for (const t of types) { const m = p.metrics?.find((x) => x.type === t); if (m) return m.value; } return null; };
const QUERY = `query($c: ChannelsInput!, $p: PostsInput!) {
  channels(input: $c) { id name displayName service avatar externalLink isDisconnected isLocked isQueuePaused }
  posts(input: $p, first: 100) { pageInfo { hasNextPage } edges { node { id text status dueAt sentAt channelId externalLink error { message } metricsUpdatedAt metrics { type value } } } }
}`;

const accounts = [], errors = [];
const keys = keysFrom(process.env.BUFFER_KEYS);
if (!keys.length) errors.push('The BUFFER_KEYS secret is missing.');
for (const key of keys) {
  try {
    const { account } = await ask(key, 'query { account { organizations { id } } }');
    for (const { id: organizationId } of account.organizations) {
      const d = await ask(key, QUERY, { c: { organizationId }, p: { organizationId, filter: { startDate: new Date(Date.now() - DAYS * 864e5).toISOString(), status: ['scheduled', 'sending', 'sent', 'error'] }, sort: [{ field: 'dueAt', direction: 'desc' }] } });
      for (const c of d.channels.filter((x) => ['instagram', 'tiktok'].includes(x.service))) {
        const posts = d.posts.edges.map((e) => e.node).filter((p) => p.channelId === c.id).map((p) => ({
          id: p.id, title: title(p.text), status: p.status, at: p.sentAt || p.dueAt, dueAt: p.dueAt, url: p.externalLink || null, error: p.status === 'error' ? p.error?.message || 'Buffer couldn\u2019t post this.' : null,
          views: metric(p, 'views', 'impressions'), likes: metric(p, 'reactions', 'likes'), comments: metric(p, 'comments'), countedAt: p.metricsUpdatedAt || null,
        }));
        accounts.push({ id: c.id, service: c.service, name: c.name, avatar: c.avatar || null, url: c.externalLink || null, problem: c.isDisconnected || c.isLocked ? 'Needs reconnecting in Buffer.' : c.isQueuePaused ? 'Its queue is paused in Buffer.' : null, posts });
      }
    }
  } catch (e) { errors.push(e.message); }
}
// If one key fails, keep what was known about its accounts.
if (errors.length) for (const a of old.accounts) if (!accounts.some((x) => x.id === a.id)) accounts.push({ ...a, problem: errors[0] });
accounts.sort((a, b) => a.service.localeCompare(b.service) || a.name.localeCompare(b.name));
fs.writeFileSync(FILE, `${JSON.stringify({ updatedAt: errors.length ? old.updatedAt || null : new Date().toISOString(), triedAt: new Date().toISOString(), days: DAYS, errors, accounts }, null, 1)}\n`);
console.log(accounts.map((a) => `${a.service} ${a.name}: ${a.posts.length} posts${a.problem ? ` (${a.problem})` : ''}`).join('\n'));
errors.forEach((e) => console.error(`::error::${e}`));
