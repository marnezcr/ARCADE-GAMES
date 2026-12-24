window.ArcadeRegistry.register({
  id: 'super-plumber',
  title: 'Super Plumber',
  category: 'CLASSIC',
  icon: '🍄',
  color: '#f72585',
  accent: '#fee440',
  isNew: true,
  desc: 'Platformer ala Mario Bros! Lompati pipa, pecahkan blok ?, injak musuh.',
  controls: 'lr-jump',
  controlsHint: 'Tombol Kiri/Kanan lari • Tombol ▲ lompat (tahan = lebih tinggi)',
  init(canvas, ctx, api) {
    let w = api.w, h = api.h, safeB = api.safeBottom;
    const T = 38;
    let score = 0, lives = 3, level = 1;
    let paused = false, over = false, animId = null, lastTime = 0;

    // 10 rows tall (10 * 38 = 380px virtual height scaled cleanly into playfield)
    const ROWS = 10;
    const RAW_LEVELS = [
      [
        '............................................................',
        '............................................................',
        '......................?...?.................................',
        '......................................................G.....',
        '..........?...?.......................................|.....',
        '......................===........?...?........==......|.....',
        '...............==.....................==......==......|.....',
        '........?.....PP..........==...PP............===......|.....',
        '.............=PP....E....===...PP...E...E...====..E...|.....',
        '#############.##..##########..##################.###########'
      ],
      [
        '................................................................',
        '................................................................',
        '............?...?......................?...?....................',
        '..........................................................G.....',
        '......?..............==.....?...?.........................|.....',
        '..............==...........====..............==....===....|.....',
        '........==...====...===..........==....===..====...===....|.....',
        '.......PP................PP...........PP...PP.............|.....',
        '..E....PP...E..E...E.....PP...E..E....PP...PP..E...E..E...|.....',
        '#########.######..####..####.######..####..####..####..#########'
      ],
      [
        '....................................................................',
        '....................................................................',
        '................?...?...................?...?.......................',
        '..............................................................G.....',
        '........?..................===.....?...?..........==..........|.....',
        '...............===...==...====............==.....====...===...|.....',
        '......==......====..===........===..===..====...=====...===...|.....',
        '.....PP..==....................PP...PP........................|.....',
        '.E...PP..==..E..E..E..E..===...PP...PP..E..E..E..E..E..E..E...|.....',
        '######..###.######..###.#####.####.####.#####..###..###..###.#######'
      ]
    ];

    let cols = 60, grid = [], enemies = [], coins = [], items = [], particles = [], popups = [], clouds = [];
    let goalX = 0, camX = 0, prevJump = false, clearTimer = 0;
    let player = {
      x: 72, y: 200, vx: 0, vy: 0, w: 24, h: 30,
      facing: 1, grounded: false, coyote: 0, jumpBuf: 0,
      shield: false, invuln: 0, anim: 0
    };

    for (let i = 0; i < 12; i++) {
      clouds.push({ x: Math.random() * 2400, y: 24 + Math.random() * 95, sz: 28 + Math.random() * 26 });
    }

    function parseLevel(lv) {
      const raw = RAW_LEVELS[(lv - 1) % RAW_LEVELS.length];
      cols = raw[0].length;
      grid = raw.map(r => r.split(''));
      enemies = []; coins = []; items = []; popups = [];
      clearTimer = 0;
      goalX = (cols - 5) * T;

      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < cols; c++) {
          const ch = grid[r][c];
          if (ch === 'E') {
            enemies.push({
              x: c * T + T / 2,
              y: (r + 1) * T - 13,
              vx: -(62 + lv * 12),
              r: 13, alive: true, squash: 0,
              type: (c + lv) % 3 === 0 ? 'shell' : 'slime'
            });
            grid[r][c] = '.';
          } else if (ch === 'G') {
            goalX = c * T + T / 2;
            grid[r][c] = '.';
          }
        }
      }
      // Scatter bonus floating coins above open ground/platforms
      for (let c = 6; c < cols - 8; c += 5) {
        for (let r = 2; r < ROWS - 2; r++) {
          if (grid[r][c] === '=' && grid[r - 1][c] === '.') {
            coins.push({ x: c * T + T / 2, y: (r - 1) * T + 18, taken: false, phase: Math.random() * 6 });
            break;
          }
        }
      }
      resetPlayer();
    }

    function resetPlayer() {
      player.x = 76;
      player.y = 6 * T;
      player.vx = 0;
      player.vy = 0;
      player.facing = 1;
      player.grounded = false;
      player.coyote = 0;
      player.jumpBuf = 0;
      player.invuln = 1.4;
      camX = 0;
    }

    function isSolid(c, r) {
      if (r < 0) return false;
      if (r >= ROWS) return false;
      if (c < 0 || c >= cols) return true;
      const ch = grid[r][c];
      return ch === '#' || ch === '=' || ch === '?' || ch === 'u' || ch === 'P';
    }

    function spawnBurst(x, y, color, count = 10) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = 60 + Math.random() * 170;
        particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40, life: 0.45, color });
      }
    }

    function addPopup(x, y, text, color) {
      popups.push({ x, y, text, color, life: 0.75 });
    }

    function hurtPlayer() {
      if (player.invuln > 0) return;
      if (player.shield) {
        player.shield = false;
        player.invuln = 1.8;
        player.vy = -260;
        api.sfx.play('hit');
        api.shake(5);
        api.vibrate(40);
        spawnBurst(player.x, player.y, '#00f5d4', 14);
        return;
      }
      lives--;
      api.sfx.play('explode');
      api.shake(9);
      api.vibrate(90);
      if (lives <= 0) {
        over = true;
        api.gameOver(score);
      } else {
        resetPlayer();
      }
    }

    function update(dt) {
      if (clearTimer > 0) {
        clearTimer -= dt;
        player.anim += dt * 10;
        for (let i = particles.length - 1; i >= 0; i--) {
          const p = particles[i]; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt; p.life -= dt;
          if (p.life <= 0) particles.splice(i, 1);
        }
        if (clearTimer <= 0) {
          level++;
          parseLevel(level);
        }
        return;
      }

      const inp = api.input;
      const moveDir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
      const jumpPressed = inp.jump && !prevJump;
      prevJump = inp.jump;

      const maxSpd = 215;
      if (moveDir !== 0) {
        player.vx += moveDir * 1450 * dt;
        if (Math.abs(player.vx) > maxSpd) player.vx = maxSpd * moveDir;
        player.facing = moveDir;
        player.anim += dt * 12;
      } else {
        player.vx *= Math.pow(0.001, dt);
        if (Math.abs(player.vx) < 8) player.vx = 0;
      }

      if (jumpPressed) player.jumpBuf = 0.12;
      else if (player.jumpBuf > 0) player.jumpBuf -= dt;

      if (player.grounded) player.coyote = 0.12;
      else if (player.coyote > 0) player.coyote -= dt;

      if (player.jumpBuf > 0 && player.coyote > 0) {
        player.vy = -515;
        player.grounded = false;
        player.coyote = 0;
        player.jumpBuf = 0;
        api.sfx.play('jump');
        api.vibrate(14);
      }

      // Variable jump height (short hop when released early)
      if (!inp.jump && player.vy < -210) {
        player.vy *= 0.86;
      }

      player.vy = Math.min(680, player.vy + 1280 * dt);
      if (player.invuln > 0) player.invuln -= dt;

      // Horizontal move + collision
      player.x += player.vx * dt;
      const halfW = player.w / 2;
      const topR = Math.floor((player.y - player.h / 2 + 2) / T);
      const botR = Math.floor((player.y + player.h / 2 - 2) / T);
      if (player.vx > 0) {
        const rightC = Math.floor((player.x + halfW) / T);
        for (let r = topR; r <= botR; r++) {
          if (isSolid(rightC, r)) { player.x = rightC * T - halfW - 0.1; player.vx = 0; break; }
        }
      } else if (player.vx < 0) {
        const leftC = Math.floor((player.x - halfW) / T);
        for (let r = topR; r <= botR; r++) {
          if (isSolid(leftC, r)) { player.x = (leftC + 1) * T + halfW + 0.1; player.vx = 0; break; }
        }
      }
      if (player.x < halfW + 6) { player.x = halfW + 6; player.vx = 0; }

      // Vertical move + collision
      player.y += player.vy * dt;
      player.grounded = false;
      const halfH = player.h / 2;
      const leftC = Math.floor((player.x - halfW + 3) / T);
      const rightC = Math.floor((player.x + halfW - 3) / T);

      if (player.vy >= 0) {
        const r = Math.floor((player.y + halfH) / T);
        for (let c = leftC; c <= rightC; c++) {
          if (isSolid(c, r)) {
            player.y = r * T - halfH;
            player.vy = 0;
            player.grounded = true;
            break;
          }
        }
      } else {
        const r = Math.floor((player.y - halfH) / T);
        for (let c = leftC; c <= rightC; c++) {
          if (isSolid(c, r)) {
            player.y = (r + 1) * T + halfH;
            player.vy = 20;
            const ch = grid[r][c];
            if (ch === '?') {
              grid[r][c] = 'u';
              api.sfx.play('coin');
              spawnBurst(c * T + T / 2, r * T, '#fee440', 10);
              if ((c + r) % 4 === 0 && !player.shield) {
                items.push({ x: c * T + T / 2, y: r * T - 14, vx: 65, vy: -140, type: 'SHIELD' });
                addPopup(c * T + T / 2, r * T - 10, 'SHIELD!', '#00f5d4');
              } else {
                score += 100;
                api.setScore(score);
                addPopup(c * T + T / 2, r * T - 10, '+100', '#fee440');
              }
            } else {
              api.sfx.play('hit');
            }
            break;
          }
        }
      }

      // Fell into pit
      if (player.y > ROWS * T + 50) {
        player.invuln = 0;
        player.shield = false;
        hurtPlayer();
        return;
      }

      // Coins
      for (const cn of coins) {
        if (cn.taken) continue;
        cn.phase += dt * 5;
        if (Math.hypot(player.x - cn.x, player.y - cn.y) < 22) {
          cn.taken = true;
          score += 50;
          api.setScore(score);
          api.sfx.play('coin');
          spawnBurst(cn.x, cn.y, '#fee440', 7);
        }
      }

      // Items (Shield Mushroom)
      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i];
        it.vy = Math.min(480, it.vy + 900 * dt);
        it.x += it.vx * dt;
        const ic = Math.floor((it.x + Math.sign(it.vx) * 10) / T);
        const ir = Math.floor(it.y / T);
        if (isSolid(ic, ir)) it.vx = -it.vx;
        it.y += it.vy * dt;
        const br = Math.floor((it.y + 11) / T);
        if (isSolid(Math.floor(it.x / T), br)) { it.y = br * T - 11; it.vy = 0; }
        if (Math.hypot(player.x - it.x, player.y - it.y) < 24) {
          player.shield = true;
          score += 200;
          api.setScore(score);
          api.sfx.play('powerup');
          api.vibrate(30);
          spawnBurst(it.x, it.y, '#00f5d4', 12);
          addPopup(it.x, it.y - 10, 'SHIELD +200', '#00f5d4');
          items.splice(i, 1);
        } else if (it.y > ROWS * T + 40) items.splice(i, 1);
      }

      // Enemies
      for (let i = enemies.length - 1; i >= 0; i--) {
        const en = enemies[i];
        if (!en.alive) {
          en.squash -= dt;
          if (en.squash <= 0) enemies.splice(i, 1);
          continue;
        }
        en.x += en.vx * dt;
        const ec = Math.floor((en.x + Math.sign(en.vx) * en.r) / T);
        const er = Math.floor(en.y / T);
        const belowR = Math.floor((en.y + en.r + 4) / T);
        if (isSolid(ec, er) || !isSolid(ec, belowR)) en.vx = -en.vx;

        const dx = Math.abs(player.x - en.x);
        const dy = player.y - en.y;
        if (dx < halfW + en.r - 3 && Math.abs(dy) < halfH + en.r - 2) {
          if (player.vy > 0 && dy < -4) {
            en.alive = false;
            en.squash = 0.4;
            player.vy = -345;
            score += 150;
            api.setScore(score);
            api.sfx.play('stomp');
            api.shake(3);
            api.vibrate(22);
            spawnBurst(en.x, en.y, en.type === 'shell' ? '#00bbf9' : '#f72585', 10);
            addPopup(en.x, en.y - 12, '+150', '#00f5d4');
          } else {
            hurtPlayer();
          }
        }
      }

      // Goal Flagpole
      if (player.x >= goalX - 18) {
        score += 500 * level;
        api.setScore(score);
        api.sfx.play('clear');
        api.vibrate(60);
        spawnBurst(goalX, 5 * T, '#fee440', 22);
        spawnBurst(goalX, 4 * T, '#00f5d4', 20);
        addPopup(goalX, 3 * T, `LEVEL ${level} CLEAR!`, '#fee440');
        clearTimer = 1.6;
      }

      // Particles & popups
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i]; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 380 * dt; p.life -= dt;
        if (p.life <= 0) particles.splice(i, 1);
      }
      for (let i = popups.length - 1; i >= 0; i--) {
        const pp = popups[i]; pp.y -= 34 * dt; pp.life -= dt;
        if (pp.life <= 0) popups.splice(i, 1);
      }

      // Camera smooth follow
      const playH = h - safeB;
      const scale = playH / (ROWS * T);
      const viewW = w / scale;
      const targetCam = Math.max(0, Math.min(cols * T - viewW, player.x - viewW * 0.36));
      camX += (targetCam - camX) * Math.min(1, dt * 8);
    }

    function draw() {
      const playH = h - safeB;
      const scale = playH / (ROWS * T);
      const viewW = w / scale;

      ctx.fillStyle = '#050814';
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      ctx.scale(scale, scale);

      // Sky Gradient
      const sky = ctx.createLinearGradient(0, 0, 0, ROWS * T);
      sky.addColorStop(0, '#0a0f2c');
      sky.addColorStop(0.55, '#191447');
      sky.addColorStop(1, '#2f1148');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, viewW, ROWS * T);

      // Parallax Stars & Hills
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      for (let i = 0; i < 32; i++) {
        const sx = ((i * 97 - camX * 0.1) % (viewW + 40) + viewW + 40) % (viewW + 40) - 20;
        const sy = (i * 41) % 160;
        ctx.fillRect(sx, sy, (i % 3 === 0) ? 2.5 : 1.5, (i % 3 === 0) ? 2.5 : 1.5);
      }

      // Clouds
      ctx.fillStyle = 'rgba(0, 245, 212, 0.11)';
      for (const cl of clouds) {
        const cx = ((cl.x - camX * 0.25) % (viewW + 300) + viewW + 300) % (viewW + 300) - 100;
        ctx.beginPath(); ctx.roundRect(cx, cl.y, cl.sz * 1.9, 16, 8); ctx.fill();
      }

      // Distant skyline silhouettes
      ctx.fillStyle = '#0e1330';
      for (let i = 0; i < 20; i++) {
        const bx = ((i * 75 - camX * 0.35) % (viewW + 150) + viewW + 150) % (viewW + 150) - 75;
        const bh = 70 + (i * 37 % 90);
        ctx.fillRect(bx, ROWS * T - bh, 52, bh);
        ctx.fillStyle = 'rgba(247,37,133,0.16)';
        ctx.fillRect(bx + 8, ROWS * T - bh + 10, 6, 6);
        ctx.fillRect(bx + 26, ROWS * T - bh + 22, 6, 6);
        ctx.fillStyle = '#0e1330';
      }

      // World space
      ctx.save();
      ctx.translate(-camX, 0);

      const startC = Math.max(0, Math.floor(camX / T) - 1);
      const endC = Math.min(cols - 1, Math.ceil((camX + viewW) / T) + 1);

      for (let r = 0; r < ROWS; r++) {
        for (let c = startC; c <= endC; c++) {
          const ch = grid[r][c];
          const tx = c * T, ty = r * T;
          if (ch === '#') {
            ctx.fillStyle = '#1b284d';
            ctx.fillRect(tx, ty, T, T);
            ctx.fillStyle = '#00f5d4';
            ctx.fillRect(tx, ty, T, 5);
            ctx.strokeStyle = 'rgba(0,245,212,0.22)';
            ctx.lineWidth = 1;
            ctx.strokeRect(tx + 0.5, ty + 0.5, T - 1, T - 1);
          } else if (ch === '=') {
            ctx.fillStyle = '#9d2d4e';
            ctx.beginPath(); ctx.roundRect(tx + 1, ty + 1, T - 2, T - 2, 4); ctx.fill();
            ctx.strokeStyle = '#ff6b9d';
            ctx.lineWidth = 1.5;
            ctx.strokeRect(tx + 2, ty + 2, T - 4, T - 4);
            ctx.fillStyle = 'rgba(255,255,255,0.18)';
            ctx.fillRect(tx + 4, ty + 4, T - 8, 5);
          } else if (ch === '?' || ch === 'u') {
            ctx.fillStyle = ch === '?' ? '#fee440' : '#334155';
            ctx.beginPath(); ctx.roundRect(tx + 1, ty + 1, T - 2, T - 2, 5); ctx.fill();
            ctx.strokeStyle = ch === '?' ? '#ffffff' : '#64748b';
            ctx.lineWidth = 2;
            ctx.strokeRect(tx + 2, ty + 2, T - 4, T - 4);
            if (ch === '?') {
              ctx.fillStyle = '#050811';
              ctx.font = 'bold 20px sans-serif';
              ctx.textAlign = 'center';
              ctx.fillText('?', tx + T / 2, ty + 26);
            }
          } else if (ch === 'P') {
            const isTop = r === 0 || grid[r - 1][c] !== 'P';
            const pg = ctx.createLinearGradient(tx, 0, tx + T, 0);
            pg.addColorStop(0, '#047857');
            pg.addColorStop(0.35, '#10b981');
            pg.addColorStop(1, '#065f46');
            ctx.fillStyle = pg;
            ctx.fillRect(tx + (isTop ? -2 : 2), ty, T + (isTop ? 4 : -4), T);
            if (isTop) {
              ctx.fillStyle = '#34d399';
              ctx.fillRect(tx - 3, ty, T + 6, 8);
            }
          } else if (ch === '|') {
            ctx.fillStyle = '#00f5d4';
            ctx.fillRect(tx + T / 2 - 3, ty, 6, T);
          }
        }
      }

      // Goal Flag
      ctx.fillStyle = '#f72585';
      ctx.beginPath();
      ctx.moveTo(goalX + 3, 3.2 * T);
      ctx.lineTo(goalX + 32, 3.8 * T);
      ctx.lineTo(goalX + 3, 4.4 * T);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fee440';
      ctx.beginPath(); ctx.arc(goalX, 3.1 * T, 8, 0, Math.PI * 2); ctx.fill();

      // Coins
      for (const cn of coins) {
        if (cn.taken) continue;
        const rx = 5 + Math.abs(Math.cos(cn.phase)) * 5;
        ctx.fillStyle = '#fee440';
        ctx.beginPath(); ctx.ellipse(cn.x, cn.y, rx, 10, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fffbeb';
        ctx.fillRect(cn.x - 1.5, cn.y - 5, 3, 10);
      }

      // Shield Items
      for (const it of items) {
        ctx.fillStyle = '#00f5d4';
        ctx.beginPath(); ctx.arc(it.x, it.y, 11, Math.PI, 0); ctx.fill();
        ctx.fillStyle = '#fef3c7';
        ctx.fillRect(it.x - 6, it.y, 12, 10);
      }

      // Enemies
      for (const en of enemies) {
        ctx.save();
        ctx.translate(en.x, en.y + (en.alive ? 0 : 7));
        if (!en.alive) ctx.scale(1.3, 0.35);
        ctx.fillStyle = en.type === 'shell' ? '#00bbf9' : '#e11d48';
        ctx.beginPath(); ctx.arc(0, 0, en.r, Math.PI, 0); ctx.lineTo(en.r, en.r * 0.7); ctx.lineTo(-en.r, en.r * 0.7); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-6, -4, 4, 5);
        ctx.fillRect(2, -4, 4, 5);
        ctx.fillStyle = '#050811';
        ctx.fillRect(-5, -2, 2, 3);
        ctx.fillRect(3, -2, 2, 3);
        ctx.restore();
      }

      // Player (Neon Plumber)
      if (!(player.invuln > 0 && Math.floor(player.invuln * 14) % 2 === 0)) {
        ctx.save();
        ctx.translate(player.x, player.y);
        if (player.shield) {
          ctx.strokeStyle = 'rgba(0, 245, 212, 0.8)';
          ctx.lineWidth = 2.5;
          ctx.beginPath(); ctx.arc(0, 0, 21, 0, Math.PI * 2); ctx.stroke();
        }
        ctx.scale(player.facing, 1);
        const legOff = Math.abs(player.vx) > 20 && player.grounded ? Math.sin(player.anim) * 4 : 0;
        // Boots
        ctx.fillStyle = '#78350f';
        ctx.fillRect(-8 + legOff, 10, 8, 5);
        ctx.fillRect(1 - legOff, 10, 8, 5);
        // Overalls
        ctx.fillStyle = '#2563eb';
        ctx.fillRect(-9, -2, 18, 13);
        // Shirt
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(-10, -7, 20, 7);
        // Head
        ctx.fillStyle = '#fcd34d';
        ctx.beginPath(); ctx.roundRect(-8, -16, 16, 11, 4); ctx.fill();
        // Eye & mustache
        ctx.fillStyle = '#050811';
        ctx.fillRect(2, -13, 2.5, 3.5);
        ctx.fillRect(1, -8, 6, 2.5);
        // Cap
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(-9, -18, 18, 5);
        ctx.fillRect(0, -16, 12, 3);
        ctx.restore();
      }

      // Particles & popups
      for (const p of particles) {
        ctx.globalAlpha = Math.max(0, p.life / 0.45);
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - 2.5, p.y - 2.5, 5, 5);
      }
      ctx.globalAlpha = 1;
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      for (const pp of popups) {
        ctx.globalAlpha = Math.max(0, pp.life / 0.75);
        ctx.fillStyle = pp.color;
        ctx.fillText(pp.text, pp.x, pp.y);
      }
      ctx.globalAlpha = 1;

      ctx.restore(); // cam
      ctx.restore(); // scale

      // HUD overlay
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`LV ${level}`, 12, 22);
      ctx.fillStyle = '#f72585';
      ctx.textAlign = 'right';
      ctx.fillText('♥'.repeat(Math.max(0, lives)), w - 12, 22);
    }

    function loop(ts) {
      if (!lastTime) lastTime = ts;
      const dt = Math.min(0.04, (ts - lastTime) / 1000);
      lastTime = ts;
      if (!paused && !over) { update(dt); draw(); }
      animId = requestAnimationFrame(loop);
    }

    parseLevel(1);
    animId = requestAnimationFrame(loop);

    return {
      pause() { paused = true; },
      resume() { paused = false; lastTime = performance.now(); },
      resize(nw, nh, sb) { w = nw; h = nh; safeB = sb || 0; },
      destroy() { cancelAnimationFrame(animId); }
    };
  }
});
