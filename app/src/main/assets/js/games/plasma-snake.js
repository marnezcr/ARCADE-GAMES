window.ArcadeRegistry.register({
  id: 'plasma-snake',
  title: 'Plasma Serpent',
  category: 'ACTION',
  icon: '🐍',
  color: '#00bbf9',
  accent: '#00f5d4',
  desc: 'Ular plasma neon dengan jejak cahaya dan portal dinding.',
  controlsHint: 'Swipe ke arah mana saja untuk berbelok',
  init(canvas, ctx, api) {
    let w = canvas.width, h = canvas.height;
    const cell = 20;
    let cols = Math.floor(w / cell), rows = Math.floor(h / cell);
    let snake = [{ x: Math.floor(cols / 2), y: Math.floor(rows / 2) }];
    let dir = { x: 1, y: 0 }, nextDir = { x: 1, y: 0 };
    let food = { x: 5, y: 5 };
    let bonus = null;
    let score = 0, stepTimer = 0, stepInterval = 0.11;
    let touchStart = null;
    let paused = false, over = false, animId = null, lastTime = 0;

    function spawnFood() {
      food = {
        x: 1 + Math.floor(Math.random() * (cols - 2)),
        y: 1 + Math.floor(Math.random() * (rows - 2))
      };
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
      if (Math.abs(dx) > 18 || Math.abs(dy) > 18) {
        if (Math.abs(dx) > Math.abs(dy)) {
          const nd = { x: dx > 0 ? 1 : -1, y: 0 };
          if (nd.x !== -dir.x) nextDir = nd;
        } else {
          const nd = { x: 0, y: dy > 0 ? 1 : -1 };
          if (nd.y !== -dir.y) nextDir = nd;
        }
        api.sfx.play('click');
      }
      touchStart = null;
    }

    canvas.addEventListener('touchstart', onTouchStart, { passive: true });
    canvas.addEventListener('touchend', onTouchEnd, { passive: true });
    canvas.addEventListener('mousedown', onTouchStart);
    canvas.addEventListener('mouseup', onTouchEnd);

    function step() {
      dir = nextDir;
      const head = {
        x: (snake[0].x + dir.x + cols) % cols,
        y: (snake[0].y + dir.y + rows) % rows
      };

      // Self collision
      for (let i = 0; i < snake.length; i++) {
        if (snake[i].x === head.x && snake[i].y === head.y) {
          api.sfx.play('explode');
          api.vibrate(80);
          over = true;
          api.gameOver(score);
          return;
        }
      }

      snake.unshift(head);

      if (head.x === food.x && head.y === food.y) {
        score += 20;
        api.setScore(score);
        api.sfx.play('score');
        api.vibrate(20);
        stepInterval = Math.max(0.06, stepInterval - 0.002);
        spawnFood();
        if (score % 100 === 0 && !bonus) {
          bonus = {
            x: 1 + Math.floor(Math.random() * (cols - 2)),
            y: 1 + Math.floor(Math.random() * (rows - 2)),
            ttl: 7
          };
        }
      } else if (bonus && head.x === bonus.x && head.y === bonus.y) {
        score += 80;
        api.setScore(score);
        api.sfx.play('powerup');
        api.vibrate(35);
        bonus = null;
      } else {
        snake.pop();
      }
    }

    function update(dt) {
      stepTimer += dt;
      if (bonus) {
        bonus.ttl -= dt;
        if (bonus.ttl <= 0) bonus = null;
      }
      while (stepTimer >= stepInterval && !over) {
        stepTimer -= stepInterval;
        step();
      }
    }

    function draw() {
      ctx.fillStyle = '#060813';
      ctx.fillRect(0, 0, w, h);

      // Grid dots
      ctx.fillStyle = 'rgba(0, 187, 249, 0.08)';
      for (let gx = 0; gx < cols; gx++) {
        for (let gy = 0; gy < rows; gy++) {
          ctx.fillRect(gx * cell + cell / 2, gy * cell + cell / 2, 1.5, 1.5);
        }
      }

      // Food orb
      ctx.save();
      ctx.shadowBlur = 14;
      ctx.shadowColor = '#f72585';
      ctx.fillStyle = '#f72585';
      ctx.beginPath();
      ctx.arc(food.x * cell + cell / 2, food.y * cell + cell / 2, cell * 0.36, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Bonus orb
      if (bonus) {
        ctx.save();
        ctx.shadowBlur = 16;
        ctx.shadowColor = '#fee440';
        ctx.fillStyle = '#fee440';
        ctx.beginPath();
        ctx.arc(bonus.x * cell + cell / 2, bonus.y * cell + cell / 2, cell * 0.44, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Snake body
      for (let i = snake.length - 1; i >= 0; i--) {
        const s = snake[i];
        const ratio = 1 - i / Math.max(1, snake.length);
        ctx.save();
        ctx.shadowBlur = i === 0 ? 16 : 8;
        ctx.shadowColor = '#00f5d4';
        ctx.fillStyle = i === 0 ? '#ffffff' : `rgba(0, 245, 212, ${0.35 + ratio * 0.65})`;
        ctx.beginPath();
        ctx.roundRect(s.x * cell + 2, s.y * cell + 2, cell - 4, cell - 4, 6);
        ctx.fill();
        ctx.restore();
      }
    }

    function loop(ts) {
      if (!lastTime) lastTime = ts;
      const dt = Math.min(0.05, (ts - lastTime) / 1000);
      lastTime = ts;
      if (!paused && !over) {
        update(dt);
        draw();
      }
      animId = requestAnimationFrame(loop);
    }

    spawnFood();
    animId = requestAnimationFrame(loop);

    return {
      pause() { paused = true; },
      resume() { paused = false; lastTime = performance.now(); },
      resize(nw, nh) { w = nw; h = nh; cols = Math.floor(w / cell); rows = Math.floor(h / cell); },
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
