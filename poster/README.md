# Video poster

Posts videos to YouTube directly, and to Instagram and TikTok through Buffer's own API. It uses no Zapier tasks.

1. Write a job file:
   ```json
   { "name": "2027-01-04-1100-why-ice-floats", "channelId": "UC…", "title": "…", "description": "…", "tags": ["…"],
     "publishAt": "2027-01-04T11:00:00-07:00", "madeForKids": false, "synthetic": true,
     "caption": "Text for Instagram and TikTok",
     "buffer": [{ "service": "instagram", "name": "handle" }, { "service": "tiktok", "name": "handle" }] }
   ```
   Use `"privacy": "public"` in place of `publishAt` to post right away; Instagram and TikTok then post right away too. Leave out `buffer` for YouTube only. `synthetic` turns on each app's AI disclosure for realistic AI-made footage or voices.
2. Run `poster/submit.sh job.json video.mp4` in a clone of this repository.
3. After a minute or two, read `posted/<name>.json` on `main`. Any `error` in it says what failed.
   A failed job keeps its `post/<name>` branch. Run its Actions run again, or run submit.sh again: whatever already worked is not repeated.

**A full queue (How the World Works only).** Buffer holds 10 waiting posts for each account. A post that does not fit is not an error: `posted/<name>.json` shows `"held": true` for Instagram or TikTok, and the job counts as done. Do not submit it again, and do not add it to Buffer by hand. The “Send held posts” workflow runs every three hours and puts held posts into Buffer, earliest first, at their original times. If a time passes first, the post is not sent late: the entry gets `"missed": true` with an `error`, the run fails, and an issue is opened. To cancel a held post, delete that account’s entry from the file on `main`.

Files stay under 100 MB. YouTube finds repeats by title and Buffer by caption, so keep both unique.

**Secrets** (Settings → Secrets and variables → Actions): `YT_KEYS` from Channel Studio → Channels → Copy cloud key. `BUFFER_KEYS` from Buffer's API settings, one key per line for each Buffer account.

**Check the keys** without posting: push any commit of `main` to a branch named `check/now`, then read `poster/status.json` on `main`.

The repository has to be public for Instagram and TikTok, because Buffer fetches each video from a link. Secrets stay hidden either way.

**Channel Studio's Instagram and TikTok numbers** come from `social.json` on the `social` branch, which the “Instagram and TikTok numbers” workflow replaces a few times a day. Buffer's free plan allows about 1,000 requests a month, so don't run it more often.
