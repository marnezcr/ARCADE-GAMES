window.ArcadeRegistry.register({
  id: 'hexa-stack',
  title: 'Hexa Stack',
  category: 'PUZZLE',
  icon: '⬡',
  color: '#9b5de5',
  accent: '#fee440',
  isNew: true,
  desc: 'Putar hexagon neon & cocokkan 3+ blok sewarna untuk kombo berantai!',
  controls: 'none',
  controlsHint: 'Tap Kiri / Kanan untuk memutar hexagon 60°',
  init(canvas, ctx, api) {
    let w = api.w, h = api.h;
    const SIDES = 6;
    const MAX_STACK = 7;
    const BLOCK_H = 17;
    const HEX_R = 46;
    const COLORS = ['#00f5d4', '#f72585', '#fee440', '#00bbf9'];

    let lanes = Array.from({ length: SIDES }, () => []);
    let falling = [];
    let rotSteps = 0, visualRot = 0;
    let score = 0, combo = 0, spawnTimer = 0.8, fallSpeed = 72, pulse = 0;
    let particles = [], popups = [];
    let paused = false, over = false, animId = null, lastTime = 0;

    function rotateHex(delta) {
      rotSteps = (rotSteps + delta + SIDES) % SIDES;
      api.sfx.play('click');
      api.vibrate(10);
    }

    function onTap(e) {
      if (paused || over) return;
      const rect = canvas.getBoundingClientRect();
      const t = e.touches ? e.touches[0] : e;
      const rx = (t.clientX - rect.left) / rect.width;
      rotateHex(rx < 0.5 ? -1 : 1);
    }

    canvas.addEventListener('touchstart', onTap, { passive: true });
    canvas.addEventListener('mousedown', onTap);

    function spawnBurst(x, y, color, count = 8) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = 50 + Math.random() * 160;
        particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.4, color });
      }
    }

    function checkMatches() {
      const visited = new Set();
      let totalCleared = 0;
      const toRemove = [];

      for (let s = 0; s < SIDES; s++) {
        for (let d = 0; d < lanes[s].length; d++) {
          const key = `${s},${d}`;
          if (visited.has(key)) continue;
          const color = lanes[s][d];
          const stack = [[s, d]];
          const group = [];
          visited.add(key);

          while (stack.length) {
            const [cs, cd] = stack.pop();
            group.push([cs, cd]);
            const neigh = [
              [cs, cd - 1], [cs, cd + 1],
              [(cs + 1) % SIDES, cd], [(cs + SIDES - 1) % SIDES, cd]
            ];
            for (const [ns, nd] of neigh) {
              const nk = `${ns},${nd}`;
              if (!visited.has(nk) && nd >= 0 && nd < lanes[ns].length && lanes[ns][nd] === color) {
                visited.add(nk);
                stack.push([ns, nd]);
              }
            }
          }

          if (group.length >= 3) {
            toRemove.push({ group, color });
          }
        }
      }

      if (toRemove.length > 0) {
        combo++;
        const mark = new Set();
        const cx = w / 2, cy = h / 2;
        toRemove.forEach(({ group, color }) => {
          group.forEach(([s, d]) => {
            mark.add(`${s},${d}`);
            const ang = (s + visualRot) * (Math.PI * 2 / SIDES) - Math.PI / 2;
            const rr = HEX_R + d * BLOCK_H + BLOCK_H / 2;
            spawnBurst(cx + Math.cos(ang) * rr, cy + Math.sin(ang) * rr, color, 5);
          });
          totalCleared += group.length;
        });

        for (let s = 0; s < SIDES; s++) {
          lanes[s] = lanes[s].filter((_, d) => !mark.has(`${s},${d}`));
        }
        const pts = totalCleared * 30 * combo;
        score += pts;
        api.setScore(score);
        api.sfx.play(combo > 1 ? 'combo' : 'score');
        api.shake(3 + Math.min(4, combo));
        api.vibrate(28);
        popups.push({ x: cx, y: cy, text: combo > 1 ? `${combo}x +${pts}` : `+${pts}`, color: '#fee440', life: 0.7 });
        fallSpeed = Math.min(155, fallSpeed + 3);
        // Chain reaction check!
        checkMatches();
      } else {
        combo = 0;
      }
    }

    function update(dt) {
      pulse += dt * 4;
      // Smooth shortest-arc rotation toward rotSteps
      let diff = rotSteps - visualRot;
      if (diff > SIDES / 2) diff -= SIDES;
      if (diff < -SIDES / 2) diff += SIDES;
      visualRot = (visualRot + diff * Math.min(1, dt * 18) + SIDES) % SIDES;

      const worldMaxR = Math.min(w, h) * 0.46;
      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        spawnTimer = Math.max(0.75, 1.45 - score * 0.00025);
        const worldSide = Math.floor(Math.random() * SIDES);
        const color = COLORS[Math.floor(Math.random() * COLORS.length)];
        falling.push({ worldSide, dist: worldMaxR, color });
      }

      for (let i = falling.length - 1; i >= 0; i--) {
        const fb = falling[i];
        fb.dist -= fallSpeed * dt;
        const laneIdx = (fb.worldSide - rotSteps + SIDES) % SIDES;
        const stackR = HEX_R + lanes[laneIdx].length * BLOCK_H;

        if (fb.dist <= stackR + BLOCK_H / 2) {
          lanes[laneIdx].push(fb.color);
          falling.splice(i, 1);
          api.sfx.play('hit');
          checkMatches();

          if (lanes[laneIdx].length > MAX_STACK) {
            api.sfx.play('explode');
            api.shake(9);
            api.vibrate(90);
            over = true;
            api.gameOver(score);
            return;
          }
        }
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i]; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
        if (p.life <= 0) particles.splice(i, 1);
      }
      for (let i = popups.length - 1; i >= 0; i--) {
        const pp = popups[i]; pp.y -= 28 * dt; pp.life -= dt;
        if (pp.life <= 0) popups.splice(i, 1);
      }
    }

    function drawTrap(cx, cy, angCenter, rInner, rOuter, color) {
      const half = Math.PI / SIDES - 0.04;
      const a1 = angCenter - half, a2 = angCenter + half;
      const ri = rInner / Math.cos(Math.PI / SIDES);
      const ro = rOuter / Math.cos(Math.PI / SIDES);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a1) * ri, cy + Math.sin(a1) * ri);
      ctx.lineTo(cx + Math.cos(a1) * ro, cy + Math.sin(a1) * ro);
      ctx.lineTo(cx + Math.cos(a2) * ro, cy + Math.sin(a2) * ro);
      ctx.lineTo(cx + Math.cos(a2) * ri, cy + Math.sin(a2) * ri);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    function draw() {
      const cx = w / 2, cy = h / 2;
      const bg = ctx.createRadialGradient(cx, cy, 20, cx, cy, Math.max(w, h) * 0.65);
      bg.addColorStop(0, '#161136');
      bg.addColorStop(1, '#050711');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Outer danger ring
      const maxStackH = Math.max(...lanes.map(l => l.length));
      const dangerR = HEX_R + MAX_STACK * BLOCK_H + 8;
      ctx.strokeStyle = maxStackH >= MAX_STACK - 1 ? `rgba(247,37,133,${0.45 + Math.sin(pulse * 2) * 0.3})` : 'rgba(255,255,255,0.09)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < SIDES; i++) {
        const a = (i + visualRot) * (Math.PI * 2 / SIDES) - Math.PI / 2 - Math.PI / SIDES;
        const rr = dangerR / Math.cos(Math.PI / SIDES);
        if (i === 0) ctx.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
        else ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.stroke();

      // Stacked blocks
      for (let s = 0; s < SIDES; s++) {
        const angCenter = (s + visualRot) * (Math.PI * 2 / SIDES) - Math.PI / 2;
        for (let d = 0; d < lanes[s].length; d++) {
          drawTrap(cx, cy, angCenter, HEX_R + d * BLOCK_H + 1, HEX_R + (d + 1) * BLOCK_H - 1, lanes[s][d]);
        }
      }

      // Falling blocks
      for (const fb of falling) {
        const angCenter = fb.worldSide * (Math.PI * 2 / SIDES) - Math.PI / 2;
        drawTrap(cx, cy, angCenter, fb.dist - BLOCK_H / 2, fb.dist + BLOCK_H / 2, fb.color);
      }

      // Central Hexagon core
      const coreR = HEX_R / Math.cos(Math.PI / SIDES);
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#9b5de5';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      for (let i = 0; i < SIDES; i++) {
        const a = (i + visualRot) * (Math.PI * 2 / SIDES) - Math.PI / 2 - Math.PI / SIDES;
        if (i === 0) ctx.moveTo(cx + Math.cos(a) * coreR, cy + Math.sin(a) * coreR);
        else ctx.lineTo(cx + Math.cos(a) * coreR, cy + Math.sin(a) * coreR);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fff';
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(score), cx, cy + 5);

      // Rotation hints
      ctx.fillStyle = 'rgba(148,163,184,0.5)';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText('↺ PUTAR', w * 0.25, h - 32);
      ctx.fillText('PUTAR ↻', w * 0.75, h - 32);

      for (const p of particles) {
        ctx.globalAlpha = Math.max(0, p.life / 0.4);
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - 2.5, p.y - 2.5, 5, 5);
      }
      ctx.globalAlpha = 1;
      for (const pp of popups) {
        ctx.globalAlpha = Math.max(0, pp.life / 0.7);
        ctx.fillStyle = pp.color;
        ctx.font = 'bold 16px sans-serif';
        ctx.fillText(pp.text, pp.x, pp.y);
      }
      ctx.globalAlpha = 1;
    }

    function loop(ts) {
      if (!lastTime) lastTime = ts;
      const dt = Math.min(0.04, (ts - lastTime) / 1000);
      lastTime = ts;
      if (!paused && !over) { update(dt); draw(); }
      animId = requestAnimationFrame(loop);
    }

    animId = requestAnimationFrame(loop);

    return {
      pause() { paused = true; },
      resume() { paused = false; lastTime = performance.now(); },
      resize(nw, nh) { w = nw; h = nh; },
      destroy() {
        cancelAnimationFrame(animId);
        canvas.removeEventListener('touchstart', onTap);
        canvas.removeEventListener('mousedown', onTap);
      }
    };
  }
});
