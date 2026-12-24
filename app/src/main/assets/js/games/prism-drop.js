window.ArcadeRegistry.register({
  id: 'prism-drop',
  title: 'Prism Drop',
  category: 'PUZZLE',
  icon: '🔷',
  color: '#00f5d4',
  accent: '#fee440',
  desc: 'Susun balok prisma neon bercahaya & ledakkan baris penuh.',
  controlsHint: 'Tap: Putar • Swipe Kiri/Kanan: Geser • Swipe Bawah: Jatuhkan',
  init(canvas, ctx, api) {
    let w = canvas.width, h = canvas.height;
    const COLS = 10, ROWS = 18;
    let board = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
    const SHAPES = [
      { m: [[1,1,1,1]], c: '#00f5d4' },
      { m: [[1,1],[1,1]], c: '#fee440' },
      { m: [[0,1,0],[1,1,1]], c: '#9b5de5' },
      { m: [[1,0,0],[1,1,1]], c: '#00bbf9' },
      { m: [[0,0,1],[1,1,1]], c: '#f72585' },
      { m: [[0,1,1],[1,1,0]], c: '#06d6a0' },
      { m: [[1,1,0],[0,1,1]], c: '#ff9f1c' }
    ];

    let cur = null, score = 0, dropTimer = 0, dropInterval = 0.55;
    let touchStart = null;
    let paused = false, over = false, animId = null, lastTime = 0;

    function spawnPiece() {
      const s = SHAPES[Math.floor(Math.random() * SHAPES.length)];
      cur = {
        m: s.m.map(r => [...r]),
        c: s.c,
        x: Math.floor((COLS - s.m[0].length) / 2),
        y: 0
      };
      if (collides(cur.x, cur.y, cur.m)) {
        api.sfx.play('explode');
        api.vibrate(80);
        over = true;
        api.gameOver(score);
      }
    }

    function collides(nx, ny, mat) {
      for (let r = 0; r < mat.length; r++) {
        for (let c = 0; c < mat[r].length; c++) {
          if (!mat[r][c]) continue;
          const bx = nx + c, by = ny + r;
          if (bx < 0 || bx >= COLS || by >= ROWS) return true;
          if (by >= 0 && board[by][bx]) return true;
        }
      }
      return false;
    }

    function rotate() {
      if (!cur) return;
      const rot = cur.m[0].map((_, idx) => cur.m.map(row => row[idx]).reverse());
      if (!collides(cur.x, cur.y, rot)) {
        cur.m = rot;
        api.sfx.play('click');
      }
    }

    function move(dx) {
      if (!cur) return;
      if (!collides(cur.x + dx, cur.y, cur.m)) {
        cur.x += dx;
        api.sfx.play('click');
      }
    }

    function hardDrop() {
      if (!cur) return;
      while (!collides(cur.x, cur.y + 1, cur.m)) cur.y++;
      lockPiece();
    }

    function lockPiece() {
      for (let r = 0; r < cur.m.length; r++) {
        for (let c = 0; c < cur.m[r].length; c++) {
          if (cur.m[r][c] && cur.y + r >= 0) {
            board[cur.y + r][cur.x + c] = cur.c;
          }
        }
      }
      api.sfx.play('hit');
      api.vibrate(18);

      let cleared = 0;
      for (let r = ROWS - 1; r >= 0; r--) {
        if (board[r].every(cell => cell !== null)) {
          board.splice(r, 1);
          board.unshift(Array(COLS).fill(null));
          cleared++;
          r++;
        }
      }
      if (cleared > 0) {
        score += [0, 100, 300, 500, 800][cleared] || 1000;
        api.setScore(score);
        api.sfx.play('powerup');
        api.vibrate(40);
        dropInterval = Math.max(0.2, dropInterval - 0.02);
      }
      spawnPiece();
    }

    function onTouchStart(e) {
      const t = e.touches ? e.touches[0] : e;
      touchStart = { x: t.clientX, y: t.clientY };
    }

    function onTouchEnd(e) {
      if (!touchStart || paused || over) return;
      const t = e.changedTouches ? e.changedTouches[0] : e;
      const dx = t.clientX - touchStart.x;
      const dy = t.clientY - touchStart.y;
      if (Math.abs(dx) < 16 && Math.abs(dy) < 16) {
        rotate();
      } else if (Math.abs(dx) > Math.abs(dy)) {
        move(dx > 0 ? 1 : -1);
      } else if (dy > 28) {
        hardDrop();
      }
      touchStart = null;
    }

    canvas.addEventListener('touchstart', onTouchStart, { passive: true });
    canvas.addEventListener('touchend', onTouchEnd, { passive: true });
    canvas.addEventListener('mousedown', onTouchStart);
    canvas.addEventListener('mouseup', onTouchEnd);

    function update(dt) {
      dropTimer += dt;
      if (dropTimer >= dropInterval) {
        dropTimer = 0;
        if (!collides(cur.x, cur.y + 1, cur.m)) cur.y++;
        else lockPiece();
      }
    }

    function draw() {
      ctx.fillStyle = '#060914';
      ctx.fillRect(0, 0, w, h);

      const cell = Math.min(Math.floor((w - 32) / COLS), Math.floor((h - 60) / ROWS));
      const boardW = cell * COLS;
      const boardH = cell * ROWS;
      const ox = Math.floor((w - boardW) / 2);
      const oy = Math.floor((h - boardH) / 2) - 8;

      // Board border & grid
      ctx.strokeStyle = 'rgba(0, 245, 212, 0.35)';
      ctx.lineWidth = 2;
      ctx.strokeRect(ox - 2, oy - 2, boardW + 4, boardH + 4);

      ctx.strokeStyle = 'rgba(255,255,255,0.04)';
      ctx.lineWidth = 1;
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          ctx.strokeRect(ox + c * cell, oy + r * cell, cell, cell);
          if (board[r][c]) {
            drawBlock(ox + c * cell, oy + r * cell, cell, board[r][c]);
          }
        }
      }

      if (cur) {
        // Ghost preview
        let gy = cur.y;
        while (!collides(cur.x, gy + 1, cur.m)) gy++;
        ctx.globalAlpha = 0.22;
        for (let r = 0; r < cur.m.length; r++) {
          for (let c = 0; c < cur.m[r].length; c++) {
            if (cur.m[r][c]) drawBlock(ox + (cur.x + c) * cell, oy + (gy + r) * cell, cell, cur.c);
          }
        }
        ctx.globalAlpha = 1;

        // Active piece
        for (let r = 0; r < cur.m.length; r++) {
          for (let c = 0; c < cur.m[r].length; c++) {
            if (cur.m[r][c]) drawBlock(ox + (cur.x + c) * cell, oy + (cur.y + r) * cell, cell, cur.c);
          }
        }
      }
    }

    function drawBlock(x, y, sz, color) {
      ctx.save();
      ctx.shadowBlur = 8;
      ctx.shadowColor = color;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(x + 1.5, y + 1.5, sz - 3, sz - 3, 4);
      ctx.fill();
      ctx.restore();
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

    spawnPiece();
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
