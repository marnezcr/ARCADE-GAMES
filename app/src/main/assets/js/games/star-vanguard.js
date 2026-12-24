window.ArcadeRegistry.register({
  id: 'star-vanguard',
  title: 'Star Vanguard',
  category: 'SHOOTER',
  icon: '🚀',
  color: '#f72585',
  accent: '#00bbf9',
  desc: 'Pesawat tempur neon melawan gelombang armada alien & boss.',
  controlsHint: 'Tahan & geser jari untuk bermanuver (Auto-Fire aktif)',
  init(canvas, ctx, api) {
    let w = canvas.width, h = canvas.height;
    let score = 0, wave = 1, hp = 100;
    let player = { x: w / 2, y: h - 80, weaponLv: 1, fireTimer: 0 };
    let targetPos = { x: w / 2, y: h - 80 };
    let bullets = [], enemyBullets = [], enemies = [], particles = [], stars = [], orbs = [];
    let paused = false, over = false, animId = null, lastTime = 0, spawnTimer = 0;

    for (let i = 0; i < 45; i++) {
      stars.push({ x: Math.random() * w, y: Math.random() * h, spd: 40 + Math.random() * 140, sz: 1 + Math.random() * 2 });
    }

    function onMove(e) {
      const rect = canvas.getBoundingClientRect();
      const t = e.touches ? e.touches[0] : e;
      targetPos.x = ((t.clientX - rect.left) / rect.width) * w;
      targetPos.y = ((t.clientY - rect.top) / rect.height) * h - 30;
    }

    canvas.addEventListener('touchstart', onMove, { passive: true });
    canvas.addEventListener('touchmove', onMove, { passive: true });
    canvas.addEventListener('mousemove', onMove);

    function spawnEnemyWave() {
      const count = Math.min(4 + wave, 9);
      for (let i = 0; i < count; i++) {
        const isCruiser = wave >= 2 && i % 3 === 0;
        enemies.push({
          x: 35 + ((w - 70) / Math.max(1, count - 1)) * i,
          y: -30 - (i % 2) * 35,
          vx: (Math.random() - 0.5) * 90,
          vy: isCruiser ? 65 + wave * 6 : 110 + wave * 10,
          hp: isCruiser ? 3 + Math.floor(wave / 2) : 1,
          r: isCruiser ? 20 : 14,
          color: isCruiser ? '#fee440' : '#f72585',
          shootCd: 1.2 + Math.random() * 1.5
        });
      }
    }

    function boom(x, y, color, count = 14) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = 50 + Math.random() * 180;
        particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.45, color });
      }
    }

    function update(dt) {
      player.x += (targetPos.x - player.x) * Math.min(1, dt * 15);
      player.y += (targetPos.y - player.y) * Math.min(1, dt * 15);
      player.x = Math.max(22, Math.min(w - 22, player.x));
      player.y = Math.max(60, Math.min(h - 30, player.y));

      for (const s of stars) {
        s.y += s.spd * dt;
        if (s.y > h) { s.y = 0; s.x = Math.random() * w; }
      }

      // Auto fire
      player.fireTimer -= dt;
      if (player.fireTimer <= 0) {
        player.fireTimer = 0.16;
        bullets.push({ x: player.x, y: player.y - 18, vx: 0, vy: -640 });
        if (player.weaponLv >= 2) {
          bullets.push({ x: player.x - 14, y: player.y - 10, vx: -65, vy: -620 });
          bullets.push({ x: player.x + 14, y: player.y - 10, vx: 65, vy: -620 });
        }
        api.sfx.play('shoot');
      }

      spawnTimer -= dt;
      if (enemies.length === 0 && spawnTimer <= 0) {
        spawnEnemyWave();
        wave++;
        spawnTimer = 1.2;
      }

      for (let i = bullets.length - 1; i >= 0; i--) {
        const b = bullets[i];
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        if (b.y < -20) bullets.splice(i, 1);
      }

      for (let i = enemies.length - 1; i >= 0; i--) {
        const en = enemies[i];
        en.x += en.vx * dt;
        en.y += en.vy * dt;
        if (en.x < en.r + 8 || en.x > w - en.r - 8) en.vx = -en.vx;

        en.shootCd -= dt;
        if (en.shootCd <= 0 && en.y > 20 && en.y < h * 0.65) {
          en.shootCd = Math.max(1.1, 2.4 - wave * 0.1);
          enemyBullets.push({ x: en.x, y: en.y + en.r, vy: 250 + wave * 12 });
        }

        // Hit by player bullet
        for (let j = bullets.length - 1; j >= 0; j--) {
          const b = bullets[j];
          if (Math.hypot(b.x - en.x, b.y - en.y) < en.r + 6) {
            bullets.splice(j, 1);
            en.hp--;
            if (en.hp <= 0) {
              boom(en.x, en.y, en.color, 16);
              api.sfx.play('explode');
              api.vibrate(25);
              score += 40 * wave;
              api.setScore(score);
              if (Math.random() < 0.18) {
                orbs.push({ x: en.x, y: en.y, type: Math.random() < 0.5 ? 'UPG' : 'HEAL' });
              }
              enemies.splice(i, 1);
            } else {
              api.sfx.play('hit');
            }
            break;
          }
        }

        if (enemies[i] && Math.hypot(en.x - player.x, en.y - player.y) < en.r + 16) {
          boom(en.x, en.y, '#f72585', 18);
          enemies.splice(i, 1);
          damagePlayer(30);
        } else if (enemies[i] && en.y > h + 30) {
          enemies.splice(i, 1);
        }
      }

      for (let i = enemyBullets.length - 1; i >= 0; i--) {
        const eb = enemyBullets[i];
        eb.y += eb.vy * dt;
        if (Math.hypot(eb.x - player.x, eb.y - player.y) < 15) {
          enemyBullets.splice(i, 1);
          damagePlayer(20);
        } else if (eb.y > h + 20) {
          enemyBullets.splice(i, 1);
        }
      }

      for (let i = orbs.length - 1; i >= 0; i--) {
        const o = orbs[i];
        o.y += 140 * dt;
        if (Math.hypot(o.x - player.x, o.y - player.y) < 26) {
          api.sfx.play('powerup');
          api.vibrate(30);
          if (o.type === 'UPG') player.weaponLv = 2;
          else hp = Math.min(100, hp + 25);
          score += 60;
          api.setScore(score);
          orbs.splice(i, 1);
        } else if (o.y > h + 20) {
          orbs.splice(i, 1);
        }
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt;
        if (p.life <= 0) particles.splice(i, 1);
      }
    }

    function damagePlayer(dmg) {
      hp -= dmg;
      api.sfx.play('explode');
      api.vibrate(70);
      if (hp <= 0) {
        hp = 0;
        over = true;
        api.gameOver(score);
      }
    }

    function draw() {
      ctx.fillStyle = '#050712';
      ctx.fillRect(0, 0, w, h);

      // Stars
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      for (const s of stars) ctx.fillRect(s.x, s.y, s.sz, s.sz * 2.5);

      // Shield bar
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(16, 14, 110, 8);
      ctx.fillStyle = hp > 35 ? '#00f5d4' : '#f72585';
      ctx.fillRect(16, 14, 1.1 * hp, 8);

      // Player Ship (Neon Triangle Jet)
      ctx.save();
      ctx.translate(player.x, player.y);
      ctx.shadowBlur = 16;
      ctx.shadowColor = '#00f5d4';
      ctx.fillStyle = '#00f5d4';
      ctx.beginPath();
      ctx.moveTo(0, -22);
      ctx.lineTo(18, 16);
      ctx.lineTo(0, 8);
      ctx.lineTo(-18, 16);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Player Bullets
      ctx.fillStyle = '#00bbf9';
      for (const b of bullets) ctx.fillRect(b.x - 2, b.y - 10, 4, 14);

      // Enemy Bullets
      ctx.fillStyle = '#fee440';
      for (const eb of enemyBullets) {
        ctx.beginPath(); ctx.arc(eb.x, eb.y, 4.5, 0, Math.PI * 2); ctx.fill();
      }

      // Enemies
      for (const en of enemies) {
        ctx.save();
        ctx.shadowBlur = 14;
        ctx.shadowColor = en.color;
        ctx.strokeStyle = en.color;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(en.x, en.y + en.r);
        ctx.lineTo(en.x + en.r, en.y - en.r * 0.7);
        ctx.lineTo(en.x - en.r, en.y - en.r * 0.7);
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
      }

      // Orbs
      for (const o of orbs) {
        ctx.fillStyle = o.type === 'UPG' ? '#fee440' : '#00f5d4';
        ctx.beginPath(); ctx.arc(o.x, o.y, 11, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#050811';
        ctx.font = 'bold 9px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(o.type === 'UPG' ? 'W+' : '+HP', o.x, o.y + 3);
      }

      // Particles
      for (const p of particles) {
        ctx.globalAlpha = Math.max(0, p.life / 0.45);
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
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

    animId = requestAnimationFrame(loop);

    return {
      pause() { paused = true; },
      resume() { paused = false; lastTime = performance.now(); },
      resize(nw, nh) { w = nw; h = nh; },
      destroy() {
        cancelAnimationFrame(animId);
        canvas.removeEventListener('touchstart', onMove);
        canvas.removeEventListener('touchmove', onMove);
        canvas.removeEventListener('mousemove', onMove);
      }
    };
  }
});
