window.ArcadeRegistry.register({
  id: 'pac-maze',
  title: 'Neon Pac-Maze',
  category: 'CLASSIC',
  icon: '🟡',
  color: '#fee440',
  accent: '#00bbf9',
  isNew: true,
  desc: 'Makan semua orb bercahaya & kejar ghost biru saat Power Orb aktif!',
  controls: 'dpad-only',
  controlsHint: 'D-Pad bawah atau Swipe layar untuk berbelok',
  init(canvas, ctx, api) {
    let w = api.w, h = api.h, safeB = api.safeBottom;
    // 15 cols x 17 rows symmetric maze (verified 100% BFS reachable!)
    const BASE_MAP = [
      '###############',
      '#o.....#.....o#',
      '#.##.#.#.#.##.#',
      '#.............#',
      '#.##.#.#.#.##.#',
      '#....#...#....#',
      '####.## ##.####',
      '#...  GGG  ...#',
      ' ... #G G# ... ',
      '####.#####.####',
      '#......#......#',
      '#.##.#.#.#.##.#',
      '#..#.......#..#',
      '##.#.##.##.#.##',
      '#o...#...#...o#',
      '#.####.#.####.#',
      '###############'
    ];
    const ROWS = BASE_MAP.length, COLS = BASE_MAP[0].length;
    let map = [], dotsLeft = 0, score = 0, lives = 3, level = 1;
    let frightenedTimer = 0, ghostCombo = 0, mouthAnim = 0, touchStart = null;
    let paused = false, over = false, animId = null, lastTime = 0, fruit = null, fruitTimer = 10;

    let pac = { x: 7, y: 12, dir: { x: 1, y: 0 }, nextDir: { x: 1, y: 0 }, speed: 5.2 };
    let ghosts = [];

    function resetEntities() {
      pac.x = 7; pac.y = 12;
      pac.dir = { x: -1, y: 0 };
      pac.nextDir = { x: -1, y: 0 };
      frightenedTimer = 0;
      ghosts = [
        { x: 7, y: 6, color: '#f72585', dir: { x: -1, y: 0 }, wait: 0, home: false, mode: 'chase' },
        { x: 6, y: 8, color: '#00f5d4', dir: { x: 1, y: 0 }, wait: 2.2, home: true, mode: 'ambush' },
        { x: 7, y: 8, color: '#ff9f1c', dir: { x: 0, y: -1 }, wait: 4.0, home: true, mode: 'wander' },
        { x: 8, y: 8, color: '#9b5de5', dir: { x: -1, y: 0 }, wait: 6.0, home: true, mode: 'chase' }
      ];
    }

    function loadLevel() {
      map = BASE_MAP.map(r => r.split(''));
      dotsLeft = 0;
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          if (map[r][c] === '.' || map[r][c] === 'o') dotsLeft++;
        }
      }
      fruit = null;
      fruitTimer = 9;
      resetEntities();
    }

    function isWall(c, r) {
      if (r < 0 || r >= ROWS) return true;
      if (c < 0 || c >= COLS) return r !== 8; // warp tunnel row 8
      return map[r][c] === '#';
    }

    function queueDir(dx, dy) {
      pac.nextDir = { x: dx, y: dy };
    }

    function onTouchStart(e) {
      const t = e.touches ? e.touches[0] : e;
      touchStart = { x: t.clientX, y: t.clientY };
    }
    function onTouchEnd(e) {
      if (!touchStart) return;
      const t = e.changedTouches ? e.changedTouches[0] : e;
      const dx = t.clientX - touchStart.x, dy = t.clientY - touchStart.y;
      if (Math.abs(dx) > 16 || Math.abs(dy) > 16) {
        if (Math.abs(dx) > Math.abs(dy)) queueDir(dx > 0 ? 1 : -1, 0);
        else queueDir(0, dy > 0 ? 1 : -1);
      }
      touchStart = null;
    }
    canvas.addEventListener('touchstart', onTouchStart, { passive: true });
    canvas.addEventListener('touchend', onTouchEnd, { passive: true });

    let prevInput = { left: false, right: false, up: false, down: false };

    function moveEntityOnGrid(ent, spd, dt, isGhost) {
      ent.x += ent.dir.x * spd * dt;
      ent.y += ent.dir.y * spd * dt;

      // Warp tunnel
      if (ent.x < -0.45) ent.x = COLS - 0.55;
      if (ent.x > COLS - 0.55) ent.x = -0.45;

      const cx = Math.round(ent.x), cy = Math.round(ent.y);
      const tx = cx + ent.dir.x, ty = cy + ent.dir.y;

      // Snap/stop at wall
      if (isWall(tx, ty)) {
        if (ent.dir.x > 0 && ent.x > cx) ent.x = cx;
        if (ent.dir.x < 0 && ent.x < cx) ent.x = cx;
        if (ent.dir.y > 0 && ent.y > cy) ent.y = cy;
        if (ent.dir.y < 0 && ent.y < cy) ent.y = cy;
      }
      if (!isGhost) {
        const rx = Math.round(ent.x), ry = Math.round(ent.y);
        if (Math.abs(ent.x - rx) < 0.22 && Math.abs(ent.y - ry) < 0.22) {
          if (!isWall(rx + ent.nextDir.x, ry + ent.nextDir.y)) {
            if (ent.nextDir.x !== ent.dir.x || ent.nextDir.y !== ent.dir.y) {
              ent.dir = { ...ent.nextDir };
              if (ent.dir.x !== 0) ent.y = ry;
              if (ent.dir.y !== 0) ent.x = rx;
            }
          }
        }
      }
    }

    function update(dt) {
      mouthAnim += dt * 13;

      const inp = api.input;
      if (inp.left && !prevInput.left) queueDir(-1, 0);
      if (inp.right && !prevInput.right) queueDir(1, 0);
      if (inp.up && !prevInput.up) queueDir(0, -1);
      if (inp.down && !prevInput.down) queueDir(0, 1);
      // Also continuous hold sets nextDir nicely
      if (inp.left) pac.nextDir = { x: -1, y: 0 };
      else if (inp.right) pac.nextDir = { x: 1, y: 0 };
      else if (inp.up) pac.nextDir = { x: 0, y: -1 };
      else if (inp.down) pac.nextDir = { x: 0, y: 1 };
      prevInput = { left: inp.left, right: inp.right, up: inp.up, down: inp.down };

      if (frightenedTimer > 0) frightenedTimer -= dt;

      // Move Pac
      moveEntityOnGrid(pac, 5.2 + Math.min(1.0, (level - 1) * 0.2), dt, false);

      // Eat pellets
      const pr = Math.round(pac.y), pc = Math.round(pac.x);
      if (pr >= 0 && pr < ROWS && pc >= 0 && pc < COLS) {
        const cell = map[pr][pc];
        if (cell === '.') {
          map[pr][pc] = ' ';
          dotsLeft--;
          score += 10;
          api.setScore(score);
          api.sfx.play('pellet');
        } else if (cell === 'o') {
          map[pr][pc] = ' ';
          dotsLeft--;
          score += 50;
          api.setScore(score);
          frightenedTimer = Math.max(4.5, 7.5 - level * 0.4);
          ghostCombo = 0;
          api.sfx.play('powerup');
          api.vibrate(35);
          // Reverse ghosts
          for (const g of ghosts) {
            if (!g.home) { g.dir = { x: -g.dir.x, y: -g.dir.y }; g.lastTile = ''; }
          }
        }
      }

      // Bonus fruit
      if (!fruit) {
        fruitTimer -= dt;
        if (fruitTimer <= 0) {
          fruit = { x: 7, y: 10, ttl: 9 };
          fruitTimer = 18;
        }
      } else {
        fruit.ttl -= dt;
        if (Math.hypot(pac.x - fruit.x, pac.y - fruit.y) < 0.7) {
          score += 300;
          api.setScore(score);
          api.sfx.play('combo');
          api.vibrate(30);
          fruit = null;
        } else if (fruit.ttl <= 0) {
          fruit = null;
        }
      }

      // Ghosts AI
      for (const g of ghosts) {
        if (g.home) {
          g.wait -= dt;
          if (g.wait <= 0) {
            g.x = 7; g.y = 6; g.dir = { x: Math.random() < 0.5 ? -1 : 1, y: 0 };
            g.home = false;
          }
          continue;
        }

        const gSpd = frightenedTimer > 0 ? 2.6 : (3.3 + Math.min(1.6, (level - 1) * 0.25));
        const gx = Math.round(g.x), gy = Math.round(g.y);
        const nearCenter = Math.abs(g.x - gx) < 0.14 && Math.abs(g.y - gy) < 0.14;
        if (nearCenter && g.lastTile !== `${gx},${gy}`) {
          g.lastTile = `${gx},${gy}`;
          const dirs = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }]
            .filter(d => !isWall(gx + d.x, gy + d.y) && !(d.x === -g.dir.x && d.y === -g.dir.y));
          if (dirs.length === 0) {
            g.dir = { x: -g.dir.x, y: -g.dir.y };
          } else {
            let targetX = pac.x, targetY = pac.y;
            if (g.mode === 'ambush') { targetX += pac.dir.x * 3; targetY += pac.dir.y * 3; }
            else if (g.mode === 'wander' && Math.random() < 0.6) { targetX = Math.random() * COLS; targetY = Math.random() * ROWS; }
            if (frightenedTimer > 0) {
              // Flee away from Pac
              dirs.sort((a, b) => Math.hypot(gx + b.x - pac.x, gy + b.y - pac.y) - Math.hypot(gx + a.x - pac.x, gy + a.y - pac.y));
            } else {
              dirs.sort((a, b) => Math.hypot(gx + a.x - targetX, gy + a.y - targetY) - Math.hypot(gx + b.x - targetX, gy + b.y - targetY));
            }
            g.dir = dirs[0];
          }
        }

        moveEntityOnGrid(g, gSpd, dt, true);

        // Collision with Pac
        if (Math.hypot(pac.x - g.x, pac.y - g.y) < 0.68) {
          if (frightenedTimer > 0) {
            ghostCombo++;
            const pts = 200 * Math.pow(2, ghostCombo - 1);
            score += pts;
            api.setScore(score);
            api.sfx.play('eatghost');
            api.shake(4);
            api.vibrate(35);
            g.home = true; g.x = 7; g.y = 8; g.wait = 3.0; g.lastTile = '';
          } else {
            lives--;
            api.sfx.play('explode');
            api.shake(9);
            api.vibrate(90);
            if (lives <= 0) {
              over = true;
              api.gameOver(score);
            } else {
              resetEntities();
            }
            return;
          }
        }
      }

      if (dotsLeft <= 0) {
        level++;
        score += 500;
        api.setScore(score);
        api.sfx.play('clear');
        loadLevel();
      }
    }

    function draw() {
      const playH = h - safeB;
      const cell = Math.floor(Math.min((w - 16) / COLS, (playH - 36) / ROWS));
      const bw = cell * COLS, bh = cell * ROWS;
      const ox = Math.floor((w - bw) / 2);
      const oy = Math.floor((playH - bh) / 2) + 8;

      ctx.fillStyle = '#040611';
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = '#fff';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`LV ${level}`, ox, oy - 10);
      ctx.fillStyle = '#fee440';
      ctx.textAlign = 'right';
      ctx.fillText('●'.repeat(Math.max(0, lives)), ox + bw, oy - 10);

      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const ch = map[r][c];
          const x = ox + c * cell, y = oy + r * cell;
          if (ch === '#') {
            ctx.fillStyle = 'rgba(0, 187, 249, 0.22)';
            ctx.beginPath(); ctx.roundRect(x + 1, y + 1, cell - 2, cell - 2, 5); ctx.fill();
            ctx.strokeStyle = '#00bbf9';
            ctx.lineWidth = 1.6;
            ctx.beginPath(); ctx.roundRect(x + 2, y + 2, cell - 4, cell - 4, 4); ctx.stroke();
          } else if (ch === '.') {
            ctx.fillStyle = '#fde68a';
            ctx.beginPath(); ctx.arc(x + cell / 2, y + cell / 2, Math.max(2, cell * 0.13), 0, Math.PI * 2); ctx.fill();
          } else if (ch === 'o') {
            const p = 0.25 + Math.sin(mouthAnim * 0.5) * 0.08;
            ctx.fillStyle = 'rgba(0,245,212,0.35)';
            ctx.beginPath(); ctx.arc(x + cell / 2, y + cell / 2, cell * (p + 0.12), 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#00f5d4';
            ctx.beginPath(); ctx.arc(x + cell / 2, y + cell / 2, cell * p, 0, Math.PI * 2); ctx.fill();
          }
        }
      }

      if (fruit) {
        const fx = ox + (fruit.x + 0.5) * cell, fy = oy + (fruit.y + 0.5) * cell;
        ctx.fillStyle = '#f72585';
        ctx.beginPath(); ctx.arc(fx, fy, cell * 0.28, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#00f5d4';
        ctx.fillRect(fx - 1, fy - cell * 0.42, 2, cell * 0.22);
      }

      // Pac-Man
      const px = ox + (pac.x + 0.5) * cell, py = oy + (pac.y + 0.5) * cell;
      const baseAng = Math.atan2(pac.dir.y, pac.dir.x);
      const bite = 0.1 + Math.abs(Math.sin(mouthAnim)) * 0.45;
      ctx.fillStyle = 'rgba(254,228,64,0.28)';
      ctx.beginPath(); ctx.arc(px, py, cell * 0.52, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fee440';
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.arc(px, py, cell * 0.4, baseAng + bite, baseAng + Math.PI * 2 - bite);
      ctx.closePath();
      ctx.fill();

      // Ghosts
      for (const g of ghosts) {
        const gx = ox + (g.x + 0.5) * cell, gy = oy + (g.y + 0.5) * cell;
        const gr = cell * 0.39;
        const isFright = frightenedTimer > 0 && !g.home;
        const blink = isFright && frightenedTimer < 2 && Math.floor(frightenedTimer * 8) % 2 === 0;
        const col = isFright ? (blink ? '#f8fafc' : '#2563eb') : g.color;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(gx, gy - gr * 0.1, gr, Math.PI, 0);
        ctx.lineTo(gx + gr, gy + gr * 0.85);
        ctx.lineTo(gx + gr * 0.35, gy + gr * 0.55);
        ctx.lineTo(gx, gy + gr * 0.85);
        ctx.lineTo(gx - gr * 0.35, gy + gr * 0.55);
        ctx.lineTo(gx - gr, gy + gr * 0.85);
        ctx.closePath();
        ctx.fill();

        // Eyes
        ctx.fillStyle = isFright ? '#fee440' : '#ffffff';
        ctx.beginPath(); ctx.arc(gx - gr * 0.34, gy - gr * 0.16, gr * 0.22, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(gx + gr * 0.34, gy - gr * 0.16, gr * 0.22, 0, Math.PI * 2); ctx.fill();
        if (!isFright) {
          ctx.fillStyle = '#050811';
          ctx.beginPath(); ctx.arc(gx - gr * 0.34 + g.dir.x * 2, gy - gr * 0.16 + g.dir.y * 2, gr * 0.11, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(gx + gr * 0.34 + g.dir.x * 2, gy - gr * 0.16 + g.dir.y * 2, gr * 0.11, 0, Math.PI * 2); ctx.fill();
        }
      }
    }

    function loop(ts) {
      if (!lastTime) lastTime = ts;
      const dt = Math.min(0.04, (ts - lastTime) / 1000);
      lastTime = ts;
      if (!paused && !over) { update(dt); draw(); }
      animId = requestAnimationFrame(loop);
    }

    loadLevel();
    animId = requestAnimationFrame(loop);

    return {
      pause() { paused = true; },
      resume() { paused = false; lastTime = performance.now(); },
      resize(nw, nh, sb) { w = nw; h = nh; safeB = sb || 0; },
      destroy() {
        cancelAnimationFrame(animId);
        canvas.removeEventListener('touchstart', onTouchStart);
        canvas.removeEventListener('touchend', onTouchEnd);
      }
    };
  }
});
