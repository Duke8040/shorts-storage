// node render.mjs scene.js outdir : draws scene.js frame by frame in headless Edge and muxes it with outdir/voice.wav.
// scene.js defines window.draw(ctx, t, meta) for a 1080x1920 canvas. Run voice.py first.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { once } from 'node:events';

const studio = process.env.HTWW_STUDIO || path.join(os.homedir(), 'htww-studio');
const need = createRequire(path.join(studio, 'package.json'));
const { chromium } = need('playwright-core');
const [scene, out] = process.argv.slice(2);
const meta = JSON.parse(fs.readFileSync(path.join(out, 'meta.json'), 'utf8'));
const ffmpeg = execFileSync(path.join(studio, 'venv/Scripts/python.exe'), ['-I', '-c', 'import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())']).toString().trim();
const font = fs.readFileSync(need.resolve('@fontsource/nunito/files/nunito-latin-900-normal.woff2')).toString('base64');
const FPS = 30, frames = Math.ceil(meta.duration * FPS);

const browser = await chromium.launch({ channel: 'msedge' });
const page = await browser.newPage();
await page.setContent(`<style>@font-face{font-family:Nunito;font-weight:900;src:url(data:font/woff2;base64,${font})}</style><canvas id=c width=1080 height=1920></canvas>`);
await page.addScriptTag({ content: fs.readFileSync(scene, 'utf8') });
await page.evaluate(() => document.fonts.load('900 100px Nunito'));

const file = path.join(out, 'video.mp4');
const enc = spawn(ffmpeg, ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-', '-i', path.join(out, 'voice.wav'),
  '-vf', 'scale=in_range=pc:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-preset', 'medium', '-crf', '21', '-af', 'apad,loudnorm=I=-14:TP=-1.5', '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', file], { stdio: ['pipe', 'inherit', 'inherit'] });
for (let i = 0; i < frames; i++) {
  const url = await page.evaluate(([t, m]) => { const c = document.getElementById('c'); window.draw(c.getContext('2d'), t, m); return c.toDataURL('image/jpeg', 0.92); }, [i / FPS, meta]);
  if (!enc.stdin.write(Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'))) await once(enc.stdin, 'drain');
}
enc.stdin.end();
const [code] = await once(enc, 'close');
await browser.close();
if (code) throw new Error(`ffmpeg failed (${code})`);
// A contact sheet, to look at before calling the video finished.
execFileSync(ffmpeg, ['-y', '-loglevel', 'error', '-i', file, '-vf', `fps=8/${meta.duration},scale=270:-1,tile=4x2`, '-frames:v', '1', path.join(out, 'sheet.jpg')]);
console.log(file);
