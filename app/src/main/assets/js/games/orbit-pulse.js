window.ArcadeRegistry.register({
  id: 'orbit-pulse',
  title: 'Orbit Pulse',
  category: 'REFLEX',
  icon: '💠',
  color: '#9b5de5',
  accent: '#00f5d4',
  desc: 'Balik arah orbit & lompat cincin untuk menghindari dinding laser.',
  controlsHint: 'Tap Kiri/Kanan untuk balik arah • Tap cepat untuk pindah cincin',
  init(canvas, ctx, api) {
    let w = canvas.width, h = canvas.height;
    let angle = 0, dir = 1, ringIdx = 0; // 0 = inner, 1 = outer
    let currentRadius = 56;
    let barriers = []; // { radius, startAng, gapSize, speed }
    let score = 0, spawnCd = 0, pulse = 0;
    let paused = false, over = false, animId = null, lastTime = 0;

    function onTap(e) {
      if (paused || over) return;
      const rect = canvas.getBoundingClientRect();
      const t = e.touches ? e.touches[0] : e;
      const rx = (t.clientX - rect.left) / rect.width;
      if (rx < 0.5) {
        dir = -dir;
        api.sfx.play('click');
      } else {
        ringIdx = ringIdx === 0 ? 1 : 0;
        api.sfx.play('jump');
      }
      api.vibrate(14);
    }

    canvas.addEventListener('touchstart', onTap, { passive: true });
    canvas.addEventListener('mousedown', onTap);

    function normalizeAngle(a) {
      while (a < 0) a += Math.PI * 2;
      while (a >= Math.PI * 2) a -= Math.PI * 2;
      return a;
    }

    function update(dt) {
      score += dt * 35;
      api.setScore(Math.floor(score));
      pulse = (pulse + dt * 5) % (Math.PI * 2);

      angle = normalizeAngle(angle + dir * dt * 2.9);
      const targetR = ringIdx === 0 ? 54 : 88;
      currentRadius += (targetR - currentRadius) * Math.min(1, dt * 16);

      spawnCd -= dt;
      if (spawnCd <= 0) {
        spawnCd = Math.max(0.85, 1.45 - score * 0.0005);
        barriers.push({
          radius: Math.max(w, h) * 0.65,
          gapCenter: Math.random() * Math.PI * 2,
          gapWidth: 1.35,
          speed: 135 + Math.min(110, score * 0.12),
          passed: false
        });
      }

      for (let i = barriers.length - 1; i >= 0; i--) {
        const b = barriers[i];
        b.radius -= b.speed * dt;

        if (!b.passed && b.radius < currentRadius - 8) {
          b.passed = true;
          score += 25;
          api.sfx.play('score');
        }

        if (Math.abs(b.radius - currentRadius) < 9) {
          let diff = Math.abs(normalizeAngle(angle - b.gapCenter));
          if (diff > Math.PI) diff = Math.PI * 2 - diff;
          if (diff > b.gapWidth / 2) {
            api.sfx.play('explode');
            api.vibrate(80);
            over = true;
            api.gameOver(Math.floor(score));
            return;
          }
        }

        if (b.radius < 22) barriers.splice(i, 1);
      }
    }

    function draw() {
      ctx.fillStyle = '#070815';
      ctx.fillRect(0, 0, w, h);

      const cx = w / 2, cy = h / 2;

      // Guide rings
      ctx.strokeStyle = 'rgba(255,255,255,0.09)';
      ctx.lineWidth = 1.5;
      [54, 88].forEach(r => {
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
      });

      // Pulsing Core
      const coreR = 22 + Math.sin(pulse) * 3;
      ctx.save();
      ctx.shadowBlur = 20;
      ctx.shadowColor = '#9b5de5';
      ctx.fillStyle = '#9b5de5';
      ctx.beginPath(); ctx.arc(cx, cy, coreR, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      // Incoming Laser Arcs
      for (const b of barriers) {
        ctx.save();
        ctx.shadowBlur = 12;
        ctx.shadowColor = '#f72585';
        ctx.strokeStyle = '#f72585';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.arc(cx, cy, b.radius, b.gapCenter + b.gapWidth / 2, b.gapCenter + Math.PI * 2 - b.gapWidth / 2);
        ctx.stroke();
        ctx.restore();
      }

      // Player Orbiter
      const px = cx + Math.cos(angle) * currentRadius;
      const py = cy + Math.sin(angle) * currentRadius;
      ctx.save();
      ctx.shadowBlur = 16;
      ctx.shadowColor = '#00f5d4';
      ctx.fillStyle = '#00f5d4';
      ctx.beginPath(); ctx.arc(px, py, 8.5, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      // Touch zone labels at bottom
      ctx.fillStyle = 'rgba(148, 163, 184, 0.45)';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('↺ BALIK ARAH', w * 0.25, h - 42);
      ctx.fillText('◎ PINDAH CINCIN', w * 0.75, h - 42);
    }

    function loop(ts) {
      if (!lastTime) lastTime = ts;
      const dt = Math.min(0.04, (ts - lastTime) / 1000);
      lastTime = ts;
      if (!paused && !over) {
        update(dt);
        draw();
      }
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
