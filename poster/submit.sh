#!/usr/bin/env bash
# Queue one video: poster/submit.sh job.json video.mp4   (run inside a clone of this repository)
set -euo pipefail
job=$(realpath "$1"); video=$(realpath "$2"); cd "$(git rev-parse --show-toplevel)"
# Git Bash on Windows: node needs C:/ paths, not /c/ ones.
winpath() { if command -v cygpath >/dev/null; then cygpath -m "$1"; else echo "$1"; fi; }
job=$(winpath "$job"); video=$(winpath "$video")
# A PC with no git identity set could not commit the queued job.
git config user.email >/dev/null || export GIT_AUTHOR_NAME=Claude GIT_AUTHOR_EMAIL=noreply@anthropic.com GIT_COMMITTER_NAME=Claude GIT_COMMITTER_EMAIL=noreply@anthropic.com
name=$(node -p "require('$job').name")
git fetch -q --depth 1 origin main
if git cat-file -e "FETCH_HEAD:posted/$name.json" 2>/dev/null && ! git show "FETCH_HEAD:posted/$name.json" | grep -q '"error"'; then echo "$name is already posted"; exit 0; fi
work=$(winpath "$(mktemp -d)"); git worktree add -q --detach "$work" FETCH_HEAD; trap 'git worktree remove --force "$work"' EXIT
mkdir -p "$work/job"; cp "$video" "$work/job/video.mp4"
node -e "const j=require('$job');j.video='job/video.mp4';require('fs').writeFileSync('$work/job/job.json',JSON.stringify(j,null,1))"
(cd "$work" && POSTER_TEST=1 node --input-type=module -e "import{check}from'./poster/post.mjs';import fs from'node:fs';const e=check(JSON.parse(fs.readFileSync('job/job.json')));if(e){console.error(e);process.exit(1)}")
git -C "$work" add job && git -C "$work" commit -qm "Queue $name" && git -C "$work" push -q --force origin "HEAD:refs/heads/post/$name"
echo "Queued $name. The result appears on main as posted/$name.json in a minute or two."
