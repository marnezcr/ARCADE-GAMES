window.ArcadeRegistry.register({
  id: 'astro-blaster',
  title: 'Astro Blaster',
  category: 'SHOOTER',
  icon: '☄️',
  color: '#00f5d4',
  accent: '#ff9f1c',
  isNew: true,
  desc: 'Twin-stick neon survival! Pecahkan asteroid, drone & ledakkan EMP Blast.',
  controls: 'none',
  controlsHint: 'Drag layar untuk terbang 360° (Auto-Aim) • Tap tombol EMP saat penuh',
  init(canvas, ctx, api) {
    let w = api.w, h = api.h;
    let score = 0, wave = 1, shields = 3, weaponLv = 1;
    let paused = false, over = false, animId = null, lastTime = 0;

    let ship = { x: w / 2, y: h / 2, vx: 0, vy: 0, ang: -Math.PI / 2, invuln: 1.5, fireCd: 0 };
    let rocks = [], drones = [], bullets = [], gems = [], particles = [], shockwaves = [], stars = [];
    let spawnTimer = 0.8, empCharge = 100, stick = null;

    for (let i = 0; i < 45; i++) {
      stars.push({ x: Math.random() * w, y: Math.random() * h, sz: 1 + Math.random() * 1.8 });
    }

    function empBtnPos() { return { x: w - 50, y: h - 56, r: 30 }; }

    function triggerEMP() {
      if (empCharge < 100 || over) return;
      empCharge = 0;
      shockwaves.push({ x: ship.x, y: ship.y, r: 10, maxR: Math.max(w, h) * 0.72, life: 0.55 });
      api.sfx.play('dash');
      api.shake(10);
      api.vibrate(75);
      // Destroy nearby drones & split big rocks
      let hits = 0;
      for (let i = drones.length - 1; i >= 0; i--) {
        const d = drones[i];
        boom(d.x, d.y, '#f72585', 10);
        drones.splice(i, 1);
        hits++;
      }
      for (let i = rocks.length - 1; i >= 0; i--) {
        const r = rocks[i];
        boom(r.x, r.y, '#00bbf9', 8);
        rocks.splice(i, 1);
        hits++;
      }
      score += hits * 60;
      api.setScore(score);
    }

    function onTouchStart(e) {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        const px = ((t.clientX - rect.left) / rect.width) * w;
        const py = ((t.clientY - rect.top) / rect.height) * h;
        const eb = empBtnPos();
        if (Math.hypot(px - eb.x, py - eb.y) < eb.r + 14) {
          triggerEMP();
          continue;
        }
        if (!stick) {
          stick = { id: t.identifier, sx: px, sy: py, cx: px, cy: py };
        }
      }
    }
    function onTouchMove(e) {
      if (!stick) return;
      const rect = canvas.getBoundingClientRect();
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (t.identifier === stick.id) {
          stick.cx = ((t.clientX - rect.left) / rect.width) * w;
          stick.cy = ((t.clientY - rect.top) / rect.height) * h;
        }
      }
    }
    function onTouchEnd(e) {
      if (!stick) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === stick.id) stick = null;
      }
    }
    function onMouseDown(e) {
      const rect = canvas.getBoundingClientRect();
      const px = ((e.clientX - rect.left) / rect.width) * w;
      const py = ((e.clientY - rect.top) / rect.height) * h;
      const eb = empBtnPos();
      if (Math.hypot(px - eb.x, py - eb.y) < eb.r + 14) { triggerEMP(); return; }
      stick = { id: 'm', sx: px, sy: py, cx: px, cy: py };
    }
    function onMouseMove(e) {
      if (!stick || stick.id !== 'm') return;
      const rect = canvas.getBoundingClientRect();
      stick.cx = ((e.clientX - rect.left) / rect.width) * w;
      stick.cy = ((e.clientY - rect.top) / rect.height) * h;
    }
    function onMouseUp() { if (stick && stick.id === 'm') stick = null; }

    canvas.addEventListener('touchstart', onTouchStart, { passive: false });
    canvas.addEventListener('touchmove', onTouchMove, { passive: true });
    canvas.addEventListener('touchend', onTouchEnd, { passive: true });
    canvas.addEventListener('touchcancel', onTouchEnd, { passive: true });
    canvas.addEventListener('mousedown', onMouseDown);
    canvas.addEventListener('mousemove', onMouseMove);
    canvas.addEventListener('mouseup', onMouseUp);

    function boom(x, y, color, count = 12) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = 55 + Math.random() * 195;
        particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.42, color });
      }
    }

    function spawnRock(size = 2, x = null, y = null) {
      if (x === null) {
        const edge = Math.floor(Math.random() * 4);
        if (edge === 0) { x = Math.random() * w; y = -28; }
        else if (edge === 1) { x = w + 28; y = Math.random() * h; }
        else if (edge === 2) { x = Math.random() * w; y = h + 28; }
        else { x = -28; y = Math.random() * h; }
      }
      const r = size === 2 ? 26 : (size === 1 ? 16 : 10);
      const ang = Math.atan2(ship.y - y, ship.x - x) + (Math.random() - 0.5) * 1.1;
      const spd = (size === 2 ? 52 : (size === 1 ? 84 : 118)) + wave * 6;
      const verts = Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2;
        const rad = r * (0.76 + Math.random() * 0.34);
        return { x: Math.cos(a) * rad, y: Math.sin(a) * rad };
      });
      rocks.push({ x, y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, r, size, rot: 0, vr: (Math.random() - 0.5) * 2.5, verts });
    }

    function spawnDrone() {
      const edge = Math.floor(Math.random() * 4);
      const x = edge % 2 === 0 ? Math.random() * w : (edge === 1 ? w + 20 : -20);
      const y = edge % 2 === 1 ? Math.random() * h : (edge === 0 ? -20 : h + 20);
      drones.push({ x, y, r: 13, spd: 86 + wave * 8, rot: 0 });
    }

    function hurtShip() {
      if (ship.invuln > 0) return;
      shields--;
      ship.invuln = 1.9;
      api.sfx.play('explode');
      api.shake(10);
      api.vibrate(90);
      boom(ship.x, ship.y, '#00f5d4', 20);
      if (shields <= 0) {
        over = true;
        api.gameOver(score);
      }
    }

    function update(dt) {
      if (ship.invuln > 0) ship.invuln -= dt;
      empCharge = Math.min(100, empCharge + dt * 7.5);

      // Steering from virtual floating joystick or keyboard
      let ax = 0, ay = 0;
      if (stick) {
        const dx = stick.cx - stick.sx, dy = stick.cy - stick.sy;
        const len = Math.hypot(dx, dy);
        if (len > 6) {
          const clamp = Math.min(1, len / 48);
          ax = (dx / len) * clamp;
          ay = (dy / len) * clamp;
        }
      } else {
        ax = (api.input.right ? 1 : 0) - (api.input.left ? 1 : 0);
        ay = (api.input.down ? 1 : 0) - (api.input.up ? 1 : 0);
      }
      if (api.input.jump) triggerEMP();

      ship.vx += ax * 820 * dt;
      ship.vy += ay * 820 * dt;
      ship.vx *= Math.pow(0.06, dt);
      ship.vy *= Math.pow(0.06, dt);
      ship.x = Math.max(18, Math.min(w - 18, ship.x + ship.vx * dt));
      ship.y = Math.max(24, Math.min(h - 24, ship.y + ship.vy * dt));

      // Auto-aim nearest enemy
      let nearest = null, bestD = Infinity;
      for (const d of drones) { const dd = Math.hypot(d.x - ship.x, d.y - ship.y); if (dd < bestD) { bestD = dd; nearest = d; } }
      for (const r of rocks) { const dd = Math.hypot(r.x - ship.x, r.y - ship.y); if (dd < bestD) { bestD = dd; nearest = r; } }

      if (nearest) {
        ship.ang = Math.atan2(nearest.y - ship.y, nearest.x - ship.x);
      } else if (Math.hypot(ship.vx, ship.vy) > 15) {
        ship.ang = Math.atan2(ship.vy, ship.vx);
      }

      // Auto-fire plasma
      ship.fireCd -= dt;
      if (nearest && ship.fireCd <= 0) {
        ship.fireCd = weaponLv >= 2 ? 0.14 : 0.18;
        const spd = 590;
        const angles = weaponLv >= 3 ? [ship.ang - 0.18, ship.ang, ship.ang + 0.18] : (weaponLv === 2 ? [ship.ang - 0.08, ship.ang + 0.08] : [ship.ang]);
        for (const a of angles) {
          bullets.push({ x: ship.x + Math.cos(a) * 16, y: ship.y + Math.sin(a) * 16, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, life: 1.0 });
        }
        api.sfx.play('shoot');
      }

      // Waves spawning
      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        spawnTimer = Math.max(0.85, 1.9 - wave * 0.1);
        if (rocks.length < 7 + wave) spawnRock(2);
        if (drones.length < 2 + Math.floor(wave / 2)) spawnDrone();
        if (score >= wave * 900) wave++;
      }

      // Bullets
      for (let i = bullets.length - 1; i >= 0; i--) {
        const b = bullets[i];
        b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
        if (b.life <= 0 || b.x < -10 || b.x > w + 10 || b.y < -10 || b.y > h + 10) {
          bullets.splice(i, 1); continue;
        }
        let hit = false;
        for (let j = rocks.length - 1; j >= 0; j--) {
          const r = rocks[j];
          if (Math.hypot(b.x - r.x, b.y - r.y) < r.r + 4) {
            boom(r.x, r.y, '#00bbf9', 9);
            api.sfx.play('hit');
            score += (3 - r.size) * 25 + 25;
            api.setScore(score);
            empCharge = Math.min(100, empCharge + 4);
            if (r.size > 0) {
              spawnRock(r.size - 1, r.x + 6, r.y);
              spawnRock(r.size - 1, r.x - 6, r.y);
            } else if (Math.random() < 0.35) {
              gems.push({ x: r.x, y: r.y, ttl: 8 });
            }
            rocks.splice(j, 1);
            hit = true;
            break;
          }
        }
        if (hit) { bullets.splice(i, 1); continue; }
        for (let j = drones.length - 1; j >= 0; j--) {
          const d = drones[j];
          if (Math.hypot(b.x - d.x, b.y - d.y) < d.r + 5) {
            boom(d.x, d.y, '#f72585', 14);
            api.sfx.play('explode');
            api.shake(2.5);
            score += 90;
            api.setScore(score);
            empCharge = Math.min(100, empCharge + 8);
            if (Math.random() < 0.35) gems.push({ x: d.x, y: d.y, ttl: 8 });
            drones.splice(j, 1);
            hit = true;
            break;
          }
        }
        if (hit) bullets.splice(i, 1);
      }

      // Rocks
      for (let i = rocks.length - 1; i >= 0; i--) {
        const r = rocks[i];
        r.x += r.vx * dt; r.y += r.vy * dt; r.rot += r.vr * dt;
        if (r.x < -60) r.x = w + 50; if (r.x > w + 60) r.x = -50;
        if (r.y < -60) r.y = h + 50; if (r.y > h + 60) r.y = -50;
        if (Math.hypot(r.x - ship.x, r.y - ship.y) < r.r + 10) hurtShip();
      }

      // Chasing Drones
      for (const d of drones) {
        const ang = Math.atan2(ship.y - d.y, ship.x - d.x);
        d.x += Math.cos(ang) * d.spd * dt;
        d.y += Math.sin(ang) * d.spd * dt;
        d.rot += dt * 4;
        if (Math.hypot(d.x - ship.x, d.y - ship.y) < d.r + 10) hurtShip();
      }

      // Gems
      for (let i = gems.length - 1; i >= 0; i--) {
        const g = gems[i];
        g.ttl -= dt;
        if (Math.hypot(g.x - ship.x, g.y - ship.y) < 28) {
          score += 120;
          api.setScore(score);
          empCharge = Math.min(100, empCharge + 18);
          if (score > 1400) weaponLv = 3;
          else if (score > 450) weaponLv = 2;
          api.sfx.play('coin');
          gems.splice(i, 1);
        } else if (g.ttl <= 0) gems.splice(i, 1);
      }

      for (let i = shockwaves.length - 1; i >= 0; i--) {
        const sw = shockwaves[i];
        sw.r += (sw.maxR / 0.55) * dt;
        sw.life -= dt;
        if (sw.life <= 0) shockwaves.splice(i, 1);
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i]; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
        if (p.life <= 0) particles.splice(i, 1);
      }
    }

    function draw() {
      ctx.fillStyle = '#040611';
      ctx.fillRect(0, 0, w, h);

      // Geometry-wars neon background grid
      ctx.strokeStyle = 'rgba(0, 187, 249, 0.08)';
      ctx.lineWidth = 1;
      for (let gx = 0; gx < w; gx += 36) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke(); }
      for (let gy = 0; gy < h; gy += 36) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke(); }
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      for (const s of stars) ctx.fillRect(s.x, s.y, s.sz, s.sz);

      // Shockwaves
      for (const sw of shockwaves) {
        ctx.strokeStyle = `rgba(0, 245, 212, ${Math.max(0, sw.life / 0.55)})`;
        ctx.lineWidth = 6;
        ctx.beginPath(); ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2); ctx.stroke();
      }

      // Rocks
      for (const r of rocks) {
        ctx.save();
        ctx.translate(r.x, r.y);
        ctx.rotate(r.rot);
        ctx.fillStyle = 'rgba(0, 187, 249, 0.16)';
        ctx.strokeStyle = '#00bbf9';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        r.verts.forEach((v, idx) => idx === 0 ? ctx.moveTo(v.x, v.y) : ctx.lineTo(v.x, v.y));
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Drones
      for (const d of drones) {
        ctx.save();
        ctx.translate(d.x, d.y);
        ctx.rotate(d.rot);
        ctx.fillStyle = 'rgba(247,37,133,0.28)';
        ctx.strokeStyle = '#f72585';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(0, -d.r); ctx.lineTo(d.r, 0); ctx.lineTo(0, d.r); ctx.lineTo(-d.r, 0); ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.restore();
      }

      // Gems
      for (const g of gems) {
        ctx.fillStyle = '#fee440';
        ctx.beginPath(); ctx.arc(g.x, g.y, 5.5, 0, Math.PI * 2); ctx.fill();
      }

      // Bullets
      ctx.fillStyle = '#fee440';
      for (const b of bullets) {
        ctx.beginPath(); ctx.arc(b.x, b.y, 3.2, 0, Math.PI * 2); ctx.fill();
      }

      // Player Ship
      if (!(ship.invuln > 0 && Math.floor(ship.invuln * 14) % 2 === 0)) {
        ctx.save();
        ctx.translate(ship.x, ship.y);
        ctx.rotate(ship.ang);
        ctx.fillStyle = 'rgba(0,245,212,0.25)';
        ctx.beginPath(); ctx.arc(0, 0, 20, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#00f5d4';
        ctx.beginPath();
        ctx.moveTo(16, 0); ctx.lineTo(-12, 11); ctx.lineTo(-6, 0); ctx.lineTo(-12, -11); ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(2, 0, 3.2, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }

      for (const p of particles) {
        ctx.globalAlpha = Math.max(0, p.life / 0.42);
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
      }
      ctx.globalAlpha = 1;

      // Floating joystick visual
      if (stick) {
        ctx.strokeStyle = 'rgba(0,245,212,0.35)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(stick.sx, stick.sy, 42, 0, Math.PI * 2); ctx.stroke();
        const dx = stick.cx - stick.sx, dy = stick.cy - stick.sy;
        const len = Math.hypot(dx, dy);
        const cx = len > 42 ? stick.sx + (dx / len) * 42 : stick.cx;
        const cy = len > 42 ? stick.sy + (dy / len) * 42 : stick.cy;
        ctx.fillStyle = 'rgba(0,245,212,0.45)';
        ctx.beginPath(); ctx.arc(cx, cy, 18, 0, Math.PI * 2); ctx.fill();
      }

      // EMP Blast button
      const eb = empBtnPos();
      ctx.fillStyle = empCharge >= 100 ? 'rgba(0,245,212,0.3)' : 'rgba(15,23,42,0.75)';
      ctx.beginPath(); ctx.arc(eb.x, eb.y, eb.r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(eb.x, eb.y, eb.r, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = empCharge >= 100 ? '#00f5d4' : '#9b5de5';
      ctx.beginPath(); ctx.arc(eb.x, eb.y, eb.r, -Math.PI / 2, -Math.PI / 2 + (empCharge / 100) * Math.PI * 2); ctx.stroke();
      ctx.fillStyle = empCharge >= 100 ? '#fff' : '#94a3b8';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('EMP', eb.x, eb.y + 4);

      // HUD
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`WAVE ${wave}  LV${weaponLv}`, 14, 22);
      ctx.fillStyle = '#00f5d4';
      ctx.textAlign = 'right';
      ctx.fillText('◆'.repeat(Math.max(0, shields)), w - 14, 22);
    }

    function loop(ts) {
      if (!lastTime) lastTime = ts;
      const dt = Math.min(0.04, (ts - lastTime) / 1000);
      lastTime = ts;
      if (!paused && !over) { update(dt); draw(); }
      animId = requestAnimationFrame(loop);
    }

    spawnRock(2); spawnRock(2); spawnRock(2); spawnDrone();
    animId = requestAnimationFrame(loop);

    return {
      pause() { paused = true; },
      resume() { paused = false; lastTime = performance.now(); },
      resize(nw, nh) { w = nw; h = nh; },
      destroy() {
        cancelAnimationFrame(animId);
        canvas.removeEventListener('touchstart', onTouchStart);
        canvas.removeEventListener('touchmove', onTouchMove);
        canvas.removeEventListener('touchend', onTouchEnd);
        canvas.removeEventListener('touchcancel', onTouchEnd);
        canvas.removeEventListener('mousedown', onMouseDown);
        canvas.removeEventListener('mousemove', onMouseMove);
        canvas.removeEventListener('mouseup', onMouseUp);
      }
    };
  }
});
