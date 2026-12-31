// Tries the keys without posting anything, and writes poster/status.json. No key is ever written out.
import fs from 'node:fs';
process.env.POSTER_TEST = '1';
const { channels, keysFrom } = await import('./buffer.mjs');
const TOKEN = process.env.FAKE_GOOGLE ? `${process.env.FAKE_GOOGLE}/token` : 'https://oauth2.googleapis.com/token';
const API = process.env.FAKE_GOOGLE ? `${process.env.FAKE_GOOGLE}/youtube/v3` : 'https://www.googleapis.com/youtube/v3';
const out = { checkedAt: new Date().toISOString(), repositoryPublic: process.env.REPO_PRIVATE !== 'true', youtube: [], buffer: [] };
try {
  const k = JSON.parse(process.env.YT_KEYS || 'null'); if (!k?.channels) throw new Error('YT_KEYS is missing or was not pasted whole.');
  for (const [id, refresh] of Object.entries(k.channels)) {
    const t = await (await fetch(TOKEN, { method: 'POST', body: new URLSearchParams({ client_id: k.clientId, client_secret: k.clientSecret, refresh_token: refresh, grant_type: 'refresh_token' }) })).json();
    if (!t.access_token) { out.youtube.push({ id, error: `Google refused the sign-in (${t.error}).` }); continue; }
    const c = await (await fetch(`${API}/channels?part=snippet&id=${id}`, { headers: { authorization: `Bearer ${t.access_token}` } })).json();
    out.youtube.push(c.items?.[0] ? { id, title: c.items[0].snippet.title, ok: true } : { id, error: c.error?.message || 'Channel not found.' });
  }
} catch (e) { out.youtube = [{ error: e instanceof SyntaxError ? 'YT_KEYS was not pasted whole.' : e.message }]; }
try {
  const keys = keysFrom(process.env.BUFFER_KEYS); if (!keys.length) throw new Error('BUFFER_KEYS is missing.');
  out.buffer = (await channels(keys)).map((c) => ({ service: c.service, name: c.name, ok: !c.isDisconnected && !c.isLocked && !c.isQueuePaused, scheduledPostLimit: c.limits.scheduledPosts, channelLimit: c.limits.channels }));
} catch (e) { out.buffer = [{ error: e.message }]; }
fs.writeFileSync('poster/status.json', `${JSON.stringify(out, null, 1)}\n`);
console.log(JSON.stringify(out, null, 1));
