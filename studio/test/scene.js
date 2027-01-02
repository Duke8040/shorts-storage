// Smoke-test scene: a golf ball in moving air, with word-by-word captions. Not the channel's finished art style.
window.draw = (g, t, meta) => {
  const W = 1080, H = 1920, line = Math.max(0, meta.lines.findLastIndex((l) => t >= l.start));
  g.fillStyle = '#0b0b10'; g.fillRect(0, 0, W, H);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.font = '900 104px Nunito'; g.fillStyle = '#fff'; g.fillText('WHY THE DENTS?', W / 2, 250);

  const cx = 420, cy = 900, r = 210, dimpled = line >= 2;
  const wake = line < 2 ? 230 : line === 2 ? 180 : 95; // half-height of the slow air behind the ball
  g.lineWidth = 8; g.setLineDash([46, 34]); g.lineDashOffset = -t * 420;
  for (const side of [-1, 1]) for (let k = 0; k < 3; k++) {
    const y = cy + side * (r + 35 + k * 65);
    g.strokeStyle = `rgba(255,255,255,${0.75 - k * 0.2})`;
    g.beginPath(); g.moveTo(40, cy + side * (110 + k * 100)); g.bezierCurveTo(200, y, cx - 60, y, cx + 60, y);
    g.bezierCurveTo(cx + 260, y, 760, cy + side * (wake + k * 60), W - 30, cy + side * (wake + k * 60)); g.stroke();
  }
  g.setLineDash([]); g.strokeStyle = '#ff8a2a'; g.lineWidth = 7;
  for (let i = 0; i < 9; i++) { // eddies in the wake
    const x = cx + r + 40 + ((t * 170 + i * 97) % 380), y = cy + Math.sin(i * 2.3) * wake * 0.65;
    g.beginPath(); g.arc(x, y, 14 + (i % 3) * 9, t * 6 + i, t * 6 + i + 4.6); g.stroke();
  }
  g.shadowColor = '#fff'; g.shadowBlur = 38; g.fillStyle = '#f4f4f4';
  g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill(); g.shadowBlur = 0;
  if (dimpled) {
    g.fillStyle = '#c4c4cc';
    for (let row = -4; row <= 4; row++) for (let col = -4; col <= 4; col++) {
      const x = col * 52 + (row % 2) * 26, y = row * 46;
      if (Math.hypot(x, y) < r - 28) { g.beginPath(); g.arc(cx + x, cy + y, 15, 0, 7); g.fill(); }
    }
  }
  g.font = '900 64px Nunito'; g.fillStyle = '#ff8a2a';
  g.fillText(['A GOLF BALL', 'SMOOTH: BIG WAKE', 'DIMPLES STIR THE AIR', 'SMALLER WAKE', 'ABOUT 2x AS FAR'][line], W / 2, 1310);

  // captions: four words at a time, the spoken one in orange
  const at = Math.max(0, meta.words.findLastIndex((w) => t >= w.s)), from = at - (at % 4), group = meta.words.slice(from, from + 4);
  g.font = '900 74px Nunito';
  const space = g.measureText(' ').width, total = group.reduce((n, w) => n + g.measureText(w.w).width, space * (group.length - 1));
  const fit = Math.min(1, 1000 / total);
  g.save(); g.translate(W / 2 - (total * fit) / 2, 1520); g.scale(fit, fit); g.textAlign = 'left';
  let x = 0;
  group.forEach((w, i) => {
    g.lineWidth = 16; g.strokeStyle = '#000'; g.strokeText(w.w, x, 0);
    g.fillStyle = from + i === at ? '#ff8a2a' : '#fff'; g.fillText(w.w, x, 0);
    x += g.measureText(w.w).width + space;
  });
  g.restore();
};
