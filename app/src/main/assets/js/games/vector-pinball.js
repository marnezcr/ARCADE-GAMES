window.ArcadeRegistry.register({
  id: 'vector-pinball',
  title: 'Vector Pinball',
  category: 'REFLEX',
  icon: '🎯',
  color: '#00bbf9',
  accent: '#f72585',
  isNew: true,
  desc: 'Meja pinball neon 60FPS: 3 pop bumper, slingshot, lane M-C-R & multiplier.',
  controls: 'none',
  controlsHint: 'Tap Kiri / Kanan untuk Flipper • Tap tombol LUNCUR saat bola di kanan',
  init(canvas, ctx, api) {
    let w = api.w, h = api.h;
    const VW = 360, VH = 580;
    const GRAVITY = 560;
    const BALL_R = 9;
    let score = 0, ballsLeft = 3, mult = 1, saverTimer = 0;
    let paused = false, over = false, animId = null, lastTime = 0;

    // Rollover lanes at top
    const lanes = [
      { x: 108, y: 82, ch: 'M', lit: false },
      { x: 158, y: 74, ch: 'C', lit: false },
      { x: 208, y: 82, ch: 'R', lit: false }
    ];

    // Pop bumpers
    const bumpers = [
      { x: 112, y: 186, r: 23, color: '#f72585', flash: 0, pts: 150 },
      { x: 204, y: 186, r: 23, color: '#00f5d4', flash: 0, pts: 150 },
      { x: 158, y: 256, r: 25, color: '#fee440', flash: 0, pts: 250 }
    ];

    // Walls (line segments)
    const walls = [
      // Left outer wall
      { x1: 18, y1: 120, x2: 18, y2: 465 },
      // Right outer wall (shooter lane outer)
      { x1: 342, y1: 120, x2: 342, y2: 530 },
      // Shooter lane inner divider
      { x1: 306, y1: 155, x2: 306, y2: 530 },
      // Top curve arch (segmented)
      ...(() => {
        const segs = [];
        const cx = 180, cy = 128, rx = 162, ry = 104, N = 16;
        for (let i = 0; i < N; i++) {
          const a1 = Math.PI + (Math.PI * i) / N;
          const a2 = Math.PI + (Math.PI * (i + 1)) / N;
          segs.push({
            x1: cx + Math.cos(a1) * rx, y1: cy + Math.sin(a1) * ry,
            x2: cx + Math.cos(a2) * rx, y2: cy + Math.sin(a2) * ry
          });
        }
        return segs;
      })(),
      // Lower left funnel to left flipper
      { x1: 18, y1: 465, x2: 96, y2: 512 },
      // Lower right funnel to right flipper
      { x1: 306, y1: 465, x2: 220, y2: 512 },
      // Left slingshot triangle
      { x1: 58, y1: 386, x2: 58, y2: 446, kick: 360, color: '#00bbf9' },
      { x1: 58, y1: 446, x2: 102, y2: 466, kick: 340, color: '#00bbf9' },
      { x1: 58, y1: 386, x2: 102, y2: 466, kick: 440, color: '#00f5d4' },
      // Right slingshot triangle
      { x1: 258, y1: 386, x2: 258, y2: 446, kick: 360, color: '#00bbf9' },
      { x1: 258, y1: 446, x2: 214, y2: 466, kick: 340, color: '#00bbf9' },
      { x1: 258, y1: 386, x2: 214, y2: 466, kick: 440, color: '#f72585' },
      // Shooter bottom floor
      { x1: 306, y1: 530, x2: 342, y2: 530 }
    ];

    // Flippers
    const FLIP_LEN = 54;
    const leftFlip = { px: 96, py: 512, ang: 0.48, prevAng: 0.48, rest: 0.48, up: -0.58, pressed: false, dir: 1 };
    const rightFlip = { px: 220, py: 512, ang: Math.PI - 0.48, prevAng: Math.PI - 0.48, rest: Math.PI - 0.48, up: Math.PI + 0.58, pressed: false, dir: -1 };

    let ball = { x: 324, y: 500, vx: 0, vy: 0, inLane: true, trail: [] };
    let particles = [], popups = [], flashSlings = 0, launchFlash = 0;
    const activeTouches = new Map();

    function resetBall() {
      ball.x = 324; ball.y = 505;
      ball.vx = 0; ball.vy = 0;
      ball.inLane = true;
      ball.trail = [];
      saverTimer = 0;
    }

    function launchBall() {
      if (!ball.inLane || ball.x < 306 || ball.y < 460 || over) return;
      ball.vy = -(780 + Math.random() * 130);
      ball.vx = -8;
      saverTimer = 6.0;
      api.sfx.play('dash');
      api.vibrate(28);
    }

    function updateTouches() {
      let lp = false, rp = false;
      activeTouches.forEach(side => {
        if (side === 'L') lp = true;
        if (side === 'R') rp = true;
      });
      if (lp && !leftFlip.pressed) api.sfx.play('flipper');
      if (rp && !rightFlip.pressed) api.sfx.play('flipper');
      leftFlip.pressed = lp;
      rightFlip.pressed = rp;
    }

    function onTouchStart(e) {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        const rx = (t.clientX - rect.left) / rect.width;
        const ry = (t.clientY - rect.top) / rect.height;
        if (ball.inLane && rx > 0.62 && ry > 0.65) {
          launchBall();
        } else {
          activeTouches.set(t.identifier, rx < 0.5 ? 'L' : 'R');
        }
      }
      updateTouches();
    }
    function onTouchEnd(e) {
      for (let i = 0; i < e.changedTouches.length; i++) {
        activeTouches.delete(e.changedTouches[i].identifier);
      }
      updateTouches();
    }
    function onMouseDown(e) {
      const rect = canvas.getBoundingClientRect();
      const rx = (e.clientX - rect.left) / rect.width;
      const ry = (e.clientY - rect.top) / rect.height;
      if (ball.inLane && rx > 0.62 && ry > 0.65) {
        launchBall();
      } else {
        activeTouches.set('m', rx < 0.5 ? 'L' : 'R');
      }
      updateTouches();
    }
    function onMouseUp() { activeTouches.delete('m'); updateTouches(); }

    canvas.addEventListener('touchstart', onTouchStart, { passive: false });
    canvas.addEventListener('touchend', onTouchEnd, { passive: true });
    canvas.addEventListener('touchcancel', onTouchEnd, { passive: true });
    canvas.addEventListener('mousedown', onMouseDown);
    canvas.addEventListener('mouseup', onMouseUp);

    function spawnBurst(x, y, color, count = 10) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = 60 + Math.random() * 180;
        particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.35, color });
      }
    }

    function addScore(pts, x, y, color) {
      const total = pts * mult;
      score += total;
      api.setScore(score);
      popups.push({ x, y, text: `+${total}`, color, life: 0.65 });
    }

    function resolveSegment(x1, y1, x2, y2, restitution, kick = 0, extraVx = 0, extraVy = 0) {
      const dx = x2 - x1, dy = y2 - y1;
      const lenSq = dx * dx + dy * dy;
      if (lenSq < 1e-6) return false;
      const t = Math.max(0, Math.min(1, ((ball.x - x1) * dx + (ball.y - y1) * dy) / lenSq));
      const cx = x1 + t * dx, cy = y1 + t * dy;
      const nxRaw = ball.x - cx, nyRaw = ball.y - cy;
      const dist = Math.hypot(nxRaw, nyRaw);
      if (dist < BALL_R && dist > 1e-5) {
        const nx = nxRaw / dist, ny = nyRaw / dist;
        ball.x = cx + nx * BALL_R;
        ball.y = cy + ny * BALL_R;
        const rvx = ball.vx - extraVx, rvy = ball.vy - extraVy;
        const vn = rvx * nx + rvy * ny;
        if (vn < 0) {
          ball.vx -= (1 + restitution) * vn * nx;
          ball.vy -= (1 + restitution) * vn * ny;
          if (kick > 0) {
            ball.vx += nx * kick;
            ball.vy += ny * kick;
          }
          return true;
        }
      }
      return false;
    }

    function stepPhysics(dt) {
      // Flipper angular sweep
      [leftFlip, rightFlip].forEach(fl => {
        fl.prevAng = fl.ang;
        const target = fl.pressed ? fl.up : fl.rest;
        const diff = target - fl.ang;
        const maxDelta = (fl.pressed ? 21 : 12) * dt;
        if (Math.abs(diff) <= maxDelta) fl.ang = target;
        else fl.ang += Math.sign(diff) * maxDelta;
      });

      // Gravity
      ball.vy += GRAVITY * dt;
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;

      // Clamp max speed
      const spd = Math.hypot(ball.vx, ball.vy);
      if (spd > 920) {
        ball.vx *= 920 / spd;
        ball.vy *= 920 / spd;
      }

      // Leave shooter lane once ball crosses left past divider
      if (ball.inLane && ball.x < 294) {
        ball.inLane = false;
      }
      // One-way gate prevents ball re-entering shooter lane at top arch
      if (!ball.inLane && ball.x > 296 && ball.y < 155 && ball.y > 70 && ball.vx > 0) {
        ball.vx = -Math.abs(ball.vx) * 0.65;
        ball.x = 296;
      }

      // Walls & Slingshots
      for (const wl of walls) {
        if (resolveSegment(wl.x1, wl.y1, wl.x2, wl.y2, 0.55, wl.kick || 0)) {
          if (wl.kick) {
            flashSlings = 0.16;
            addScore(50, ball.x, ball.y - 10, wl.color || '#00f5d4');
            api.sfx.play('bumper');
            api.vibrate(14);
          }
        }
      }

      // Pop bumpers
      for (const b of bumpers) {
        const dx = ball.x - b.x, dy = ball.y - b.y;
        const dist = Math.hypot(dx, dy);
        if (dist < b.r + BALL_R && dist > 1e-4) {
          const nx = dx / dist, ny = dy / dist;
          ball.x = b.x + nx * (b.r + BALL_R);
          ball.y = b.y + ny * (b.r + BALL_R);
          ball.vx = nx * 410 + (Math.random() - 0.5) * 40;
          ball.vy = ny * 410;
          b.flash = 0.22;
          addScore(b.pts, b.x, b.y - b.r, b.color);
          spawnBurst(b.x + nx * b.r, b.y + ny * b.r, b.color, 9);
          api.sfx.play('bumper');
          api.shake(3.5);
          api.vibrate(18);
        }
      }

      // Flippers with tangential angular kick
      [leftFlip, rightFlip].forEach(fl => {
        const tipX = fl.px + Math.cos(fl.ang) * FLIP_LEN;
        const tipY = fl.py + Math.sin(fl.ang) * FLIP_LEN;
        const omega = (fl.ang - fl.prevAng) / dt;
        const rx = ball.x - fl.px, ry = ball.y - fl.py;
        const evx = -omega * ry * 0.95;
        const evy = omega * rx * 0.95;
        if (resolveSegment(fl.px, fl.py, tipX, tipY, 0.55, 0, evx, evy)) {
          // Ensure clean upward flip boost when flipper is rising
          if ((fl.dir === 1 && omega < -1.5) || (fl.dir === -1 && omega > 1.5)) {
            ball.vy -= 140;
            api.vibrate(16);
          }
        }
      });

      // Upper rollover lanes (M-C-R)
      for (const ln of lanes) {
        if (Math.hypot(ball.x - ln.x, ball.y - ln.y) < 16 && !ln.cd) {
          ln.lit = true;
          ln.cd = 0.8;
          api.sfx.play('coin');
          addScore(100, ln.x, ln.y - 10, '#fee440');
          if (lanes.every(l => l.lit)) {
            mult = Math.min(4, mult + 1);
            lanes.forEach(l => l.lit = false);
            api.sfx.play('clear');
            addScore(500, 158, 120, '#00f5d4');
            popups.push({ x: 158, y: 140, text: `MULTIPLIER ${mult}x!`, color: '#fee440', life: 1.0 });
          }
        }
      }
    }

    function update(dt) {
      launchFlash += dt * 4;
      if (saverTimer > 0) saverTimer -= dt;
      if (flashSlings > 0) flashSlings -= dt;
      bumpers.forEach(b => { if (b.flash > 0) b.flash -= dt; });
      lanes.forEach(l => { if (l.cd > 0) l.cd -= dt; });

      // Sub-stepped physics prevents tunneling!
      const SUB = 8;
      for (let s = 0; s < SUB; s++) {
        stepPhysics(dt / SUB);
      }

      // Keyboard Space launches ball if in lane
      if (ball.inLane && api.input.jump) launchBall();
      leftFlip.pressed = leftFlip.pressed || api.input.left;
      rightFlip.pressed = rightFlip.pressed || api.input.right;

      ball.trail.push({ x: ball.x, y: ball.y });
      if (ball.trail.length > 9) ball.trail.shift();

      // Drain check
      if (ball.y > VH + 18) {
        if (saverTimer > 0) {
          api.sfx.play('powerup');
          popups.push({ x: 158, y: 400, text: 'BALL SAVED!', color: '#00f5d4', life: 1.0 });
          resetBall();
          launchBall();
        } else {
          ballsLeft--;
          api.sfx.play('explode');
          api.shake(8);
          api.vibrate(70);
          if (ballsLeft <= 0) {
            over = true;
            api.gameOver(score);
          } else {
            mult = 1;
            resetBall();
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

    function draw() {
      const scale = Math.min(w / VW, h / VH);
      const ox = (w - VW * scale) / 2;
      const oy = (h - VH * scale) / 2;

      ctx.fillStyle = '#040610';
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      ctx.translate(ox, oy);
      ctx.scale(scale, scale);

      // Cabinet table bg
      const bg = ctx.createLinearGradient(0, 0, 0, VH);
      bg.addColorStop(0, '#0a1230');
      bg.addColorStop(1, '#070a1c');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, VW, VH);

      // Subtle grid motif
      ctx.strokeStyle = 'rgba(0, 245, 212, 0.05)';
      ctx.lineWidth = 1;
      for (let y = 40; y < VH; y += 36) {
        ctx.beginPath(); ctx.moveTo(18, y); ctx.lineTo(306, y); ctx.stroke();
      }

      // Multiplier + Ball Saver Badge
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.font = 'bold 40px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${mult}x`, 158, 360);
      if (saverTimer > 0) {
        ctx.fillStyle = Math.floor(launchFlash * 2) % 2 === 0 ? '#00f5d4' : '#fee440';
        ctx.font = 'bold 11px sans-serif';
        ctx.fillText('● SAVE AKTIF ●', 158, 430);
      }

      // Rollover lanes (M-C-R)
      for (const ln of lanes) {
        ctx.fillStyle = ln.lit ? '#fee440' : 'rgba(255,255,255,0.14)';
        ctx.beginPath(); ctx.arc(ln.x, ln.y, 13, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = ln.lit ? '#050811' : '#94a3b8';
        ctx.font = 'bold 12px sans-serif';
        ctx.fillText(ln.ch, ln.x, ln.y + 4);
      }

      // Walls & Slingshots
      ctx.lineCap = 'round';
      for (const wl of walls) {
        ctx.strokeStyle = wl.kick ? (flashSlings > 0 ? '#fee440' : (wl.color || '#00f5d4')) : '#00bbf9';
        ctx.lineWidth = wl.kick ? 3.5 : 3;
        ctx.beginPath(); ctx.moveTo(wl.x1, wl.y1); ctx.lineTo(wl.x2, wl.y2); ctx.stroke();
      }

      // Pop bumpers
      for (const b of bumpers) {
        const boost = b.flash > 0 ? 5 : 0;
        ctx.fillStyle = b.color + (b.flash > 0 ? '88' : '30');
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r + 7 + boost, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = b.flash > 0 ? '#ffffff' : '#0f172a';
        ctx.strokeStyle = b.color;
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r + boost * 0.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = b.color;
        ctx.font = 'bold 10px sans-serif';
        ctx.fillText(String(b.pts), b.x, b.y + 3.5);
      }

      // Flippers
      [leftFlip, rightFlip].forEach(fl => {
        const tipX = fl.px + Math.cos(fl.ang) * FLIP_LEN;
        const tipY = fl.py + Math.sin(fl.ang) * FLIP_LEN;
        ctx.strokeStyle = 'rgba(0,245,212,0.35)';
        ctx.lineWidth = 18;
        ctx.beginPath(); ctx.moveTo(fl.px, fl.py); ctx.lineTo(tipX, tipY); ctx.stroke();
        ctx.strokeStyle = '#00f5d4';
        ctx.lineWidth = 11;
        ctx.beginPath(); ctx.moveTo(fl.px, fl.py); ctx.lineTo(tipX, tipY); ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(fl.px, fl.py, 5.5, 0, Math.PI * 2); ctx.fill();
      });

      // Plunger cue if ball in shooter lane
      if (ball.inLane) {
        ctx.fillStyle = `rgba(247, 37, 133, ${0.55 + Math.sin(launchFlash) * 0.3})`;
        ctx.beginPath(); ctx.roundRect(245, 458, 92, 42, 12); ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 12px sans-serif';
        ctx.fillText('LUNCUR ▲', 291, 483);
      }

      // Ball & motion trail
      for (let i = 0; i < ball.trail.length; i++) {
        const pt = ball.trail[i];
        ctx.fillStyle = `rgba(0,245,212,${(i / ball.trail.length) * 0.32})`;
        ctx.beginPath(); ctx.arc(pt.x, pt.y, BALL_R * (i / ball.trail.length), 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath(); ctx.arc(ball.x, ball.y, BALL_R, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(ball.x - 2.5, ball.y - 2.5, 3, 0, Math.PI * 2); ctx.fill();

      // Balls left indicator
      ctx.fillStyle = '#00f5d4';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`BOLA: ${'●'.repeat(Math.max(0, ballsLeft))}`, 24, 558);
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(148,163,184,0.6)';
      ctx.fillText('L FLIP | R FLIP', 294, 558);

      for (const p of particles) {
        ctx.globalAlpha = Math.max(0, p.life / 0.35);
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
      }
      ctx.globalAlpha = 1;
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      for (const pp of popups) {
        ctx.globalAlpha = Math.max(0, pp.life / 0.65);
        ctx.fillStyle = pp.color;
        ctx.fillText(pp.text, pp.x, pp.y);
      }
      ctx.globalAlpha = 1;

      ctx.restore();
    }

    function loop(ts) {
      if (!lastTime) lastTime = ts;
      const dt = Math.min(0.035, (ts - lastTime) / 1000);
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
        canvas.removeEventListener('touchcancel', onTouchEnd);
        canvas.removeEventListener('mousedown', onMouseDown);
        canvas.removeEventListener('mouseup', onMouseUp);
      }
    };
  }
});
