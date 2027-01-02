// Puts posts that were held for a full Buffer queue into Buffer, now that there may be room.
// Held posts are the "held": true entries in posted/*.json (see buffer.mjs). With none, it makes no requests.
// A post whose time has passed is not sent late. It is marked "missed" and listed in held-report.txt.
import fs from 'node:fs';
process.env.POSTER_TEST = '1';
const { channels, keysFrom, find, existing, create, records, isFull, appName } = await import('./buffer.mjs');

const REPORT = process.env.HELD_REPORT || 'held-report.txt';
const SOON = 10 * 60e3;
const denver = (t) => new Date(t).toLocaleString('en-US', { timeZone: 'America/Denver', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' Denver';

const held = records('posted').flatMap((r) => (r.data.buffer ?? []).map((b, i) => ({ ...r, b, i }))).filter((h) => h.b.held).sort((x, y) => Date.parse(x.b.dueAt) - Date.parse(y.b.dueAt));
const missed = [], failed = [], full = new Set();
const save = (h, entry) => { h.data.buffer[h.i] = entry; fs.writeFileSync(h.file, `${JSON.stringify(h.data, null, 1)}\n`); };
const who = (b) => ({ service: b.service, name: b.name });

const due = [];
for (const h of held) {
  if (Date.parse(h.b.dueAt) > Date.now() + SOON) { due.push(h); continue; }
  const error = `Held because the ${appName(h.b.service)} queue was full, and its time (${denver(h.b.dueAt)}) came before there was room. Not sent.`;
  save(h, { ...who(h.b), missed: true, error, dueAt: h.b.dueAt, caption: h.b.caption, video: h.b.video });
  missed.push(`${h.data.name} on ${appName(h.b.service)} (${h.data.url ?? 'no YouTube link'}): ${error}`);
}
if (due.length) {
  try {
    const keys = keysFrom(process.env.BUFFER_KEYS); if (!keys.length) throw new Error('The BUFFER_KEYS secret is missing.');
    const list = await channels(keys);
    for (const h of due) {
      if (full.has(h.b.service)) continue;
      try {
        const c = find(list, h.b);
        const done = (await existing(c, h.b.caption, true)) ?? { ...(await create(c, { text: h.b.caption, synthetic: h.b.synthetic, publishAt: h.b.dueAt, url: h.b.video })), note: 'Sent to Buffer after being held for a full queue.' };
        save(h, { ...who(h.b), ...done });
        console.log(`${h.data.name} on ${appName(h.b.service)}: now in Buffer for ${denver(h.b.dueAt)}.`);
      } catch (e) {
        if (isFull(e.message)) { full.add(h.b.service); continue; }
        failed.push(`${h.data.name} on ${appName(h.b.service)}: ${e.message} Still held for ${denver(h.b.dueAt)}.`);
      }
    }
  } catch (e) { failed.push(`${due.length} held post(s) could not be sent: ${e.message}`); }
}
console.log(`${held.length} held, ${missed.length} missed, ${failed.length} failed.${full.size ? ` Still full: ${[...full].map(appName).join(' and ')}.` : ''}`);
if (missed.length) fs.writeFileSync(REPORT, `These Instagram or TikTok posts were not sent. The videos are not lost: post them by hand or give them a new time.\n\n${missed.map((m) => `- ${m}`).join('\n')}\n`);
[...missed, ...failed].forEach((m) => console.error(`::error::${m}`));
if (missed.length || failed.length) process.exitCode = 1;
