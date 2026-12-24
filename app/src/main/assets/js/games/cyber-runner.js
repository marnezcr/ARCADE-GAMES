window.ArcadeRegistry.register({
  id: 'cyber-runner',
  title: 'Cyber Runner 3D',
  category: 'ACTION',
  icon: '🏎️',
  color: '#fee440',
  accent: '#f72585',
  desc: 'Lari 3 jalur perspektif 3D synthwave, hindari laser & kumpulkan orb.',
  controls: 'none',
  controlsHint: 'Swipe Kiri / Kanan pindah jalur • Swipe Atas / Tap Tengah lompat',
  init(canvas, ctx, api) {
    let w = api.w, h = api.h;
    let lane = 0, visualLane = 0, jumpY = 0, jumpVel = 0;
    let speed = 1.15, score = 0, dist = 0, gridOffset = 0;
    let objects = [], spawnTimer = 0, touchStart = null;
    let paused = false, over = false, animId = null, lastTime = 0;

    function switchLane(dir) {
      lane = Math.max(-1, Math.min(1, lane + dir));
      api.sfx.play('click');
      api.vibrate(12);
    }

    function doJump() {
      if (jumpY <= 0.01) {
        jumpVel = 4.6;
        api.sfx.play('jump');
        api.vibrate(18);
      }
    }

    function onTouchStart(e) {
      const t = e.touches ? e.touches[0] : e;
      touchStart = { x: t.clientX, y: t.clientY };
    }

    function onTouchEnd(e) {
      if (!touchStart) return;
      const t = e.changedTouches ? e.changedTouches[0] : e;
      const dx = t.clientX - touchStart.x;
      const dy = t.clientY - touchStart.y;
      if (Math.abs(dx) > 26 && Math.abs(dx) > Math.abs(dy)) {
        switchLane(dx > 0 ? 1 : -1);
      } else if (dy < -24) {
        doJump();
      } else {
        const rect = canvas.getBoundingClientRect();
        const relX = (t.clientX - rect.left) / rect.width;
        if (relX < 0.35) switchLane(-1);
        else if (relX > 0.65) switchLane(1);
        else doJump();
      }
      touchStart = null;
    }

    canvas.addEventListener('touchstart', onTouchStart, { passive: true });
    canvas.addEventListener('touchend', onTouchEnd, { passive: true });
    canvas.addEventListener('mousedown', onTouchStart);
    canvas.addEventListener('mouseup', onTouchEnd);

    function project(lanePos, z, yOffset = 0) {
      const horizonY = h * 0.34;
      const groundH = h - horizonY;
      const persp = 0.14 / Math.max(0.06, z);
      const sy = horizonY + groundH * persp - yOffset * persp * 65;
      const roadHalfW = w * 0.44 * persp;
      const sx = w / 2 + lanePos * (roadHalfW * 0.62);
      return { x: sx, y: sy, scale: persp };
    }

    function update(dt) {
      speed = Math.min(2.4, speed + dt * 0.025);
      dist += speed * dt * 100;
      score = Math.floor(dist);
      api.setScore(score);

      visualLane += (lane - visualLane) * Math.min(1, dt * 16);
      if (jumpY > 0 || jumpVel !== 0) {
        jumpY += jumpVel * dt;
        jumpVel -= 13.5 * dt;
        if (jumpY <= 0) { jumpY = 0; jumpVel = 0; }
      }

      gridOffset = (gridOffset + speed * dt * 1.6) % 0.1;

      spawnTimer -= dt * speed;
      if (spawnTimer <= 0) {
        spawnTimer = 0.62;
        const l = [-1, 0, 1][Math.floor(Math.random() * 3)];
        const isOrb = Math.random() < 0.45;
        objects.push({ lane: l, z: 1.0, type: isOrb ? 'ORB' : 'WALL' });
      }

      for (let i = objects.length - 1; i >= 0; i--) {
        const obj = objects[i];
        obj.z -= speed * dt * 0.72;

        if (obj.z <= 0.18 && obj.z >= 0.11 && Math.abs(obj.lane - visualLane) < 0.42) {
          if (obj.type === 'ORB') {
            dist += 75;
            api.sfx.play('coin');
            api.vibrate(20);
            objects.splice(i, 1);
            continue;
          } else if (obj.type === 'WALL' && jumpY < 0.55) {
            api.sfx.play('explode');
            api.shake(9);
            api.vibrate(80);
            over = true;
            api.gameOver(Math.floor(dist));
            return;
          }
        }
        if (obj.z < 0.06) objects.splice(i, 1);
      }
    }

    function draw() {
      const horizonY = h * 0.34;
      const sky = ctx.createLinearGradient(0, 0, 0, horizonY);
      sky.addColorStop(0, '#070913');
      sky.addColorStop(1, '#310b47');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Synthwave Sun with retro horizontal cuts
      const sunGrad = ctx.createLinearGradient(0, horizonY - 75, 0, horizonY);
      sunGrad.addColorStop(0, '#fee440');
      sunGrad.addColorStop(1, '#f72585');
      ctx.fillStyle = sunGrad;
      ctx.beginPath();
      ctx.arc(w / 2, horizonY - 8, 62, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#240b36';
      for (let sy = horizonY - 12; sy > horizonY - 56; sy -= 9) {
        ctx.fillRect(w / 2 - 66, sy, 132, 2.5);
      }

      // Ground
      ctx.fillStyle = '#090d1f';
      ctx.fillRect(0, horizonY, w, h - horizonY);

      ctx.strokeStyle = '#00f5d4';
      ctx.lineWidth = 2;
      [-1.5, -0.5, 0.5, 1.5].forEach(edge => {
        const far = project(edge, 1.0);
        const near = project(edge, 0.14);
        ctx.beginPath(); ctx.moveTo(far.x, far.y); ctx.lineTo(near.x, near.y); ctx.stroke();
      });

      ctx.strokeStyle = 'rgba(247, 37, 133, 0.35)';
      ctx.lineWidth = 1.2;
      for (let gz = 0.14 + gridOffset; gz <= 1.0; gz += 0.1) {
        const left = project(-1.5, gz);
        const right = project(1.5, gz);
        ctx.beginPath(); ctx.moveTo(left.x, left.y); ctx.lineTo(right.x, right.y); ctx.stroke();
      }

      const sorted = [...objects].sort((a, b) => b.z - a.z);
      for (const obj of sorted) {
        const p = project(obj.lane, obj.z, obj.type === 'ORB' ? 0.25 : 0);
        const size = 44 * p.scale;
        if (obj.type === 'WALL') {
          ctx.fillStyle = 'rgba(247,37,133,0.32)';
          ctx.fillRect(p.x - size * 0.78, p.y - size * 0.92, size * 1.56, size * 0.95);
          ctx.fillStyle = '#f72585';
          ctx.fillRect(p.x - size * 0.7, p.y - size * 0.85, size * 1.4, size * 0.85);
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(p.x - size * 0.7, p.y - size * 0.85, size * 1.4, size * 0.85);
        } else {
          ctx.fillStyle = 'rgba(254,228,64,0.3)';
          ctx.beginPath(); ctx.arc(p.x, p.y - size * 0.3, size * 0.5, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#fee440';
          ctx.beginPath(); ctx.arc(p.x, p.y - size * 0.3, size * 0.34, 0, Math.PI * 2); ctx.fill();
        }
      }

      const plShadow = project(visualLane, 0.15, 0);
      ctx.fillStyle = 'rgba(0, 245, 212, 0.2)';
      ctx.beginPath(); ctx.ellipse(plShadow.x, plShadow.y, 26, 7, 0, 0, Math.PI * 2); ctx.fill();

      const pl = project(visualLane, 0.15, jumpY);
      const pSize = 36 * pl.scale;
      ctx.fillStyle = 'rgba(0,245,212,0.3)';
      ctx.beginPath(); ctx.roundRect(pl.x - pSize * 0.75, pl.y - pSize * 0.8, pSize * 1.5, pSize * 0.9, 8); ctx.fill();
      ctx.fillStyle = '#00f5d4';
      ctx.beginPath(); ctx.roundRect(pl.x - pSize * 0.65, pl.y - pSize * 0.7, pSize * 1.3, pSize * 0.7, 6); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(pl.x - pSize * 0.45, pl.y - pSize * 0.56, pSize * 0.9, pSize * 0.14);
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
        canvas.removeEventListener('touchstart', onTouchStart);
        canvas.removeEventListener('touchend', onTouchEnd);
        canvas.removeEventListener('mousedown', onTouchStart);
        canvas.removeEventListener('mouseup', onTouchEnd);
      }
    };
  }
});
