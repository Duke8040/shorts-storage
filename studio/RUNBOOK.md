# How the World Works: weekly runbook (for the Orca worker on the owner's Windows PC)

Make and schedule the week's Shorts. **Only How the World Works.** Never touch Storyforge Stories, `storyforgechapters` or `storyforge.storie`.

## 0. Is this PC the maker yet?

Until the switch-over below is finished, the cloud routine "Make the weekly batch of 9 Shorts" makes the videos. **Make and post nothing while that routine is on**, or the week is posted twice.

## 1. Fixed facts

| | |
|---|---|
| YouTube | Howtheworldrunsshorts, channelId `UC-6ojYfLxHTS6kAEoGqVzgw`, not made for kids |
| Instagram | `how_theworldrunsshorts` |
| TikTok | `how.the.world.run5` |
| Batch | Every empty slot in the 7 days after the run (9 in a full week) |
| Format | About 30 s (about 60 s for the glow style), 1080x1920, 30 fps, H.264 + AAC, under 100 MB |
| Approval | None needed (owner, Dec 31, 2026). Check everything yourself. |
| Long videos, custom thumbnails | Not part of the weekly batch |
| Music and sound effects | Only what the channel code makes itself. No downloaded music. |

**Posting times** are being changed by separate work. Use the latest times the owner has confirmed (HTWW Manager's memory, or the newest entries in `channel/schedule.json`). The old routine used weekdays 5 PM, weekends 11 AM and 5 PM, America/Denver. Do not guess: ask if unsure.

## 2. Tools and keys

| Step | Tool | Key or secret | On this PC (checked Jan 2, 2027) |
|---|---|---|---|
| Topics, facts, script | Claude with web search | The owner's Claude plan | Works |
| Voice | Kokoro (`kokoro-onnx`), local | None | Works |
| Speech check and caption timing | `faster-whisper` small.en, local | None | Works |
| Animation | JavaScript canvas in headless Edge (`playwright-core`) | None | Works for the test scene |
| Encode | `ffmpeg` from `imageio-ffmpeg` | None | Works |
| Queue a job | `git`, `gh` signed in with push access, Git Bash | GitHub sign-in | Works |
| YouTube upload | GitHub Actions `post.yml` | Secret `YT_KEYS` | Set; recent jobs succeeded |
| Instagram and TikTok | GitHub Actions `post.yml`, Buffer | Secret `BUFFER_KEYS` | Set; recent jobs succeeded |

No paid service is used. No key is stored on the PC. Never ask the owner to paste a key into a chat.

## 3. Setup (once)

```bash
bash studio/setup.sh
S=$HOME/htww-studio
$S/venv/Scripts/python studio/voice.py studio/test/script.json $S/out/test
node studio/render.mjs studio/test/scene.js $S/out/test      # then open out/test/sheet.jpg and video.mp4
```

`studio/test` only proves the tools work. **It is not the channel's look.** The channel's own animation code, runbook, schedule and notes live in the cloud project. Put the owner's export of them in `~/htww-studio/channel/`. This repository is public, so do not commit them without the owner's yes. Once they are there, follow the export's `source/README.md` for style, voice, script brief and checks; this file wins on where things run and how they are posted. The cloud code uses Linux paths and Google Chrome: here use `~/htww-studio`, Edge (`channel: 'msedge'`) and the ffmpeg above.

## 4. The weekly run

1. `git pull`. Read this file, `poster/README.md`, `studio/topics.md`, `channel/source/README.md`, `channel/schedule.json` and the exported notes.
2. List the empty slots. A slot is taken if `channel/schedule.json` or any `posted/*.json` with the channelId above has that time.
3. Pick one topic per slot. Skip anything in `studio/topics.md`. Everyday objects for the ordinary styles; psychology, mind and time for the glow (black background) style; mix the two.
4. Check every fact against a real source and keep the links. Write the script.
5. Make the voice, then compare what speech-to-text heard with the script.
6. Draw and render. Look at stills before the full render. Check the finished file: contact sheet, duration, size, sound, captions, no text cut off. Fix or drop anything that fails.
7. Write one job file per video as `poster/README.md` says: `publishAt` with the Denver offset (`-07:00` winter, `-06:00` summer), `madeForKids: false`, `synthetic: true`, a title and a caption never used before, and both `buffer` accounts.
8. In Git Bash (not WSL): `bash poster/submit.sh job.json video.mp4`.
9. After a minute or two, `git pull` and read `posted/<name>.json` for every job.
   - `"held": true` on Instagram or TikTok is normal: that queue is full and GitHub sends it later. Do not submit it again or add it by hand.
   - An `error`: read the Actions run (`gh run list`), fix the cause, run the same job again. Never use a second way of posting until you have confirmed nothing was posted on that app.
10. Record each video in `channel/schedule.json` and its topic in `studio/topics.md`; commit the topics, `git pull --rebase`, push. Never force push.
11. Check that last week's videos are public, and check open GitHub issues (a missed held post opens one). `social.json` on the `social` branch listed no posts on Jan 2, so do not treat it as proof either way.
12. Tell the owner in one short message: titles, times, links, sources, and anything that failed.

## 5. Switch-over

The old routine: `trig_013oA7LRpUr51jTu96y1PA6h`, Sundays 2:00 AM Denver. Manage it at https://claude.ai/code/routines.

1. **Sunday Jan 3:** leave the old routine on. It fills Mon Jan 4 to Sun Jan 10 (less any slot already taken).
2. **Jan 3 to Jan 8:** the owner exports the cloud project's files (below) and sets the PC not to sleep. The worker makes one real-style video from the export without posting it.
3. **Check Jan 3's batch** has a `posted/` file for every video and a `schedule.json` entry. Export again if the first export was made before that run finished.
4. **By Saturday Jan 9, only if steps 2 and 3 passed:** the owner turns the old routine off. Then create the Orca schedule:
   ```
   orca automations create --name "HTWW weekly batch" --bot "HTWW Manager" --trigger "0 2 * * 0" --timezone America/Denver --prompt "Follow studio/RUNBOOK.md in Duke8040/shorts-storage and make this week's How the World Works batch."
   ```
5. **Sunday Jan 10:** first run here, for Jan 11 to 17. Check the routine is off before making anything.

If steps 2 or 3 are not done by Jan 9, leave the old routine on for Jan 10, do not create the Orca schedule, and move steps 4 and 5 one week later. Never have both on for the same Sunday.

### What to export

Ask the How the World Works project on claude.ai:

> Zip /mnt/project-files/shorts without the video files (the source folder with README.md and setup.sh, and schedule.json), add your project memory notes (MEMORY.md, youtube-shorts.md, shorts-view-results.md, shorts-visual-styles.md, shorts-tiktok.md) and the job files you used, and attach the zip. Leave out any keys. Don't post or change anything else.

Download it and unpack it into `~/htww-studio/channel/`.

### PC needs

- Plugged in, signed in, Orca open, online on Sunday from 2 AM until the batch is done.
- Sleep set to Never while plugged in: Settings → System → Power. On Jan 2 it slept after 10 minutes.
- `gh auth status` shows a working sign-in to the account that owns the repository.
