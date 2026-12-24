window.ArcadeRegistry.register({
  id: 'neon-breaker',
  title: 'Neon Breaker',
  category: 'ACTION',
  icon: '🧱',
  color: '#00f5d4',
  accent: '#f72585',
  desc: 'Hancurkan blok neon bercahaya dengan power-up multi-ball & laser.',
  controlsHint: 'Geser jari untuk menggerakkan paddle • Tap untuk tembak laser',
  init(canvas, ctx, api) {
    let w = canvas.width, h = canvas.height;
    let score = 0, level = 1, lives = 3;
    let paddle = { x: w / 2, y: h - 55, w: 96, h: 14, laserTimer: 0 };
    let balls = [];
    let bricks = [];
    let powerups = [];
    let lasers = [];
    let particles = [];
    let pointerX = w / 2;
    let paused = false, over = false, animId = null, lastTime = 0;

    const COLORS = ['#00f5d4', '#f72585', '#fee440', '#00bbf9', '#9b5de5'];

    function spawnBall(x, y, vx, vy) {
      balls.push({ x, y, vx, vy, r: 7, trail: [] });
    }

    function buildLevel(lv) {
      bricks = [];
      const cols = 7;
      const rows = Math.min(4 + lv, 8);
      const pad = 8;
      const marginX = 16;
      const brickW = (w - marginX * 2 - pad * (cols - 1)) / cols;
      const brickH = 22;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const hp = (r === 0 && lv > 1) || (lv >= 3 && (r + c) % 4 === 0) ? 2 : 1;
          bricks.push({
            x: marginX + c * (brickW + pad),
            y: 44 + r * (brickH + pad),
            w: brickW,
            h: brickH,
            hp,
            maxHp: hp,
            color: COLORS[(r + lv) % COLORS.length]
          });
        }
      }
      balls = [];
      const speed = 340 + lv * 22;
      spawnBall(paddle.x, paddle.y - 16, speed * 0.65, -speed * 0.76);
    }

    function addParticles(x, y, color, count = 12) {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 60 + Math.random() * 180;
        particles.push({
          x, y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          life: 0.45 + Math.random() * 0.25,
          maxLife: 0.7,
          color
        });
      }
    }

    function onPointerMove(e) {
      const rect = canvas.getBoundingClientRect();
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      pointerX = ((clientX - rect.left) / rect.width) * w;
    }

    function onPointerDown(e) {
      onPointerMove(e);
      if (paddle.laserTimer > 0 && !paused && !over) {
        lasers.push({ x: paddle.x - paddle.w * 0.35, y: paddle.y - 10 });
        lasers.push({ x: paddle.x + paddle.w * 0.35, y: paddle.y - 10 });
        api.sfx.play('shoot');
      }
    }

    canvas.addEventListener('touchmove', onPointerMove, { passive: true });
    canvas.addEventListener('touchstart', onPointerDown, { passive: true });
    canvas.addEventListener('mousemove', onPointerMove);
    canvas.addEventListener('mousedown', onPointerDown);

    function update(dt) {
      paddle.x += (pointerX - paddle.x) * Math.min(1, dt * 18);
      paddle.x = Math.max(paddle.w / 2 + 8, Math.min(w - paddle.w / 2 - 8, paddle.x));
      if (paddle.laserTimer > 0) paddle.laserTimer -= dt;

      // Lasers
      for (let i = lasers.length - 1; i >= 0; i--) {
        const l = lasers[i];
        l.y -= 620 * dt;
        if (l.y < 0) { lasers.splice(i, 1); continue; }
        for (let j = bricks.length - 1; j >= 0; j--) {
          const b = bricks[j];
          if (l.x >= b.x && l.x <= b.x + b.w && l.y >= b.y && l.y <= b.y + b.h) {
            lasers.splice(i, 1);
            hitBrick(j);
            break;
          }
        }
      }

      // Balls
      for (let i = balls.length - 1; i >= 0; i--) {
        const b = balls[i];
        b.trail.push({ x: b.x, y: b.y });
        if (b.trail.length > 8) b.trail.shift();

        b.x += b.vx * dt;
        b.y += b.vy * dt;

        if (b.x - b.r < 6) { b.x = 6 + b.r; b.vx = Math.abs(b.vx); api.sfx.play('hit'); }
        if (b.x + b.r > w - 6) { b.x = w - 6 - b.r; b.vx = -Math.abs(b.vx); api.sfx.play('hit'); }
        if (b.y - b.r < 6) { b.y = 6 + b.r; b.vy = Math.abs(b.vy); api.sfx.play('hit'); }

        // Paddle collision
        if (
          b.vy > 0 &&
          b.y + b.r >= paddle.y - paddle.h / 2 &&
          b.y - b.r <= paddle.y + paddle.h / 2 &&
          b.x >= paddle.x - paddle.w / 2 - b.r &&
          b.x <= paddle.x + paddle.w / 2 + b.r
        ) {
          const hitOffset = (b.x - paddle.x) / (paddle.w / 2);
          const speed = Math.hypot(b.vx, b.vy);
          const angle = hitOffset * (Math.PI / 3);
          b.vx = speed * Math.sin(angle);
          b.vy = -Math.abs(speed * Math.cos(angle));
          b.y = paddle.y - paddle.h / 2 - b.r;
          api.sfx.play('hit');
          api.vibrate(15);
        }

        // Brick collisions
        for (let j = bricks.length - 1; j >= 0; j--) {
          const br = bricks[j];
          if (
            b.x + b.r > br.x &&
            b.x - b.r < br.x + br.w &&
            b.y + b.r > br.y &&
            b.y - b.r < br.y + br.h
          ) {
            const overlapLeft = b.x + b.r - br.x;
            const overlapRight = br.x + br.w - (b.x - b.r);
            const overlapTop = b.y + b.r - br.y;
            const overlapBottom = br.y + br.h - (b.y - b.r);
            const minOverlap = Math.min(overlapLeft, overlapRight, overlapTop, overlapBottom);
            if (minOverlap === overlapLeft || minOverlap === overlapRight) b.vx = -b.vx;
            else b.vy = -b.vy;
            hitBrick(j);
            break;
          }
        }

        if (b.y - b.r > h) {
          balls.splice(i, 1);
        }
      }

      if (balls.length === 0) {
        lives--;
        api.sfx.play('explode');
        api.vibrate(60);
        if (lives <= 0) {
          over = true;
          api.gameOver(score);
          return;
        } else {
          paddle.w = 96;
          paddle.laserTimer = 0;
          const speed = 340 + level * 22;
          spawnBall(paddle.x, paddle.y - 18, speed * 0.6, -speed * 0.8);
        }
      }

      // Powerups
      for (let i = powerups.length - 1; i >= 0; i--) {
        const p = powerups[i];
        p.y += 170 * dt;
        if (
          Math.abs(p.x - paddle.x) < paddle.w / 2 + 14 &&
          Math.abs(p.y - paddle.y) < paddle.h / 2 + 14
        ) {
          applyPowerup(p.type);
          powerups.splice(i, 1);
        } else if (p.y > h + 20) {
          powerups.splice(i, 1);
        }
      }

      // Particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.life -= dt;
        if (pt.life <= 0) particles.splice(i, 1);
      }

      if (bricks.length === 0) {
        level++;
        score += 250;
        api.setScore(score);
        api.sfx.play('powerup');
        buildLevel(level);
      }
    }

    function hitBrick(idx) {
      const br = bricks[idx];
      br.hp--;
      addParticles(br.x + br.w / 2, br.y + br.h / 2, br.color, br.hp <= 0 ? 14 : 6);
      if (br.hp <= 0) {
        score += 25 * level;
        api.setScore(score);
        api.sfx.play('score');
        api.vibrate(20);
        if (Math.random() < 0.22) {
          const types = ['MULTI', 'WIDE', 'LASER'];
          powerups.push({
            x: br.x + br.w / 2,
            y: br.y + br.h / 2,
            type: types[Math.floor(Math.random() * types.length)]
          });
        }
        bricks.splice(idx, 1);
      } else {
        api.sfx.play('hit');
      }
    }

    function applyPowerup(type) {
      api.sfx.play('powerup');
      api.vibrate(35);
      score += 50;
      api.setScore(score);
      if (type === 'WIDE') {
        paddle.w = Math.min(156, paddle.w + 32);
      } else if (type === 'LASER') {
        paddle.laserTimer = 8;
      } else if (type === 'MULTI' && balls.length > 0 && balls.length < 6) {
        const base = balls[0];
        spawnBall(base.x, base.y, -base.vx, base.vy);
        spawnBall(base.x, base.y, base.vx * 0.7, -Math.abs(base.vy));
      }
    }

    function draw() {
      ctx.fillStyle = '#060914';
      ctx.fillRect(0, 0, w, h);

      // Subtle grid
      ctx.strokeStyle = 'rgba(0, 245, 212, 0.05)';
      ctx.lineWidth = 1;
      for (let gx = 0; gx < w; gx += 32) {
        ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke();
      }

      // Top HUD inside canvas (Lives & Level)
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(`LEVEL ${level}`, 16, 24);
      ctx.fillStyle = '#f72585';
      ctx.fillText('♥'.repeat(Math.max(0, lives)), w - 64, 24);

      // Bricks
      for (const br of bricks) {
        ctx.save();
        ctx.shadowBlur = 10;
        ctx.shadowColor = br.color;
        ctx.fillStyle = br.hp > 1 ? '#ffffff' : br.color;
        ctx.beginPath();
        ctx.roundRect(br.x, br.y, br.w, br.h, 5);
        ctx.fill();
        if (br.hp > 1) {
          ctx.strokeStyle = br.color;
          ctx.lineWidth = 2.5;
          ctx.stroke();
        }
        ctx.restore();
      }

      // Powerups
      for (const p of powerups) {
        ctx.save();
        ctx.shadowBlur = 12;
        ctx.shadowColor = '#fee440';
        ctx.fillStyle = '#fee440';
        ctx.beginPath();
        ctx.roundRect(p.x - 22, p.y - 10, 44, 20, 10);
        ctx.fill();
        ctx.fillStyle = '#050811';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(p.type, p.x, p.y + 3.5);
        ctx.restore();
      }

      // Lasers
      ctx.fillStyle = '#f72585';
      for (const l of lasers) {
        ctx.fillRect(l.x - 2, l.y - 10, 4, 14);
      }

      // Paddle
      ctx.save();
      ctx.shadowBlur = 16;
      ctx.shadowColor = paddle.laserTimer > 0 ? '#f72585' : '#00f5d4';
      ctx.fillStyle = paddle.laserTimer > 0 ? '#f72585' : '#00f5d4';
      ctx.beginPath();
      ctx.roundRect(paddle.x - paddle.w / 2, paddle.y - paddle.h / 2, paddle.w, paddle.h, 8);
      ctx.fill();
      ctx.restore();

      // Balls & Trails
      for (const b of balls) {
        for (let t = 0; t < b.trail.length; t++) {
          const pt = b.trail[t];
          ctx.fillStyle = `rgba(0, 245, 212, ${(t / b.trail.length) * 0.35})`;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, b.r * (t / b.trail.length), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.save();
        ctx.shadowBlur = 14;
        ctx.shadowColor = '#ffffff';
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Particles
      for (const pt of particles) {
        ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
        ctx.fillStyle = pt.color;
        ctx.fillRect(pt.x - 2.5, pt.y - 2.5, 5, 5);
      }
      ctx.globalAlpha = 1;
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

    buildLevel(1);
    animId = requestAnimationFrame(loop);

    return {
      pause() { paused = true; },
      resume() { paused = false; lastTime = performance.now(); },
      resize(nw, nh) { w = nw; h = nh; paddle.y = h - 55; },
      destroy() {
        cancelAnimationFrame(animId);
        canvas.removeEventListener('touchmove', onPointerMove);
        canvas.removeEventListener('touchstart', onPointerDown);
        canvas.removeEventListener('mousemove', onPointerMove);
        canvas.removeEventListener('mousedown', onPointerDown);
      }
    };
  }
});
