window.ArcadeRegistry.register({
  id: 'neon-kong',
  title: 'Neon Kong',
  category: 'CLASSIC',
  icon: '🦍',
  color: '#ff9f1c',
  accent: '#f72585',
  isNew: true,
  desc: 'Panjat menara besi ala Donkey Kong, hindari tong plasma & ambil palu!',
  controls: 'dpad-jump',
  controlsHint: 'D-Pad: Jalan / Panjat tangga • Tombol A: Lompati tong',
  init(canvas, ctx, api) {
    let w = api.w, h = api.h, safeB = api.safeBottom;
    const VW = 360, VH = 440;
    let score = 0, lives = 3, level = 1;
    let paused = false, over = false, animId = null, lastTime = 0;

    // 5 main girders (alternating slant) + crown top platform (tier 5)
    // slope = (yRight - yLeft) / VW
    const TIERS = [
      { leftX: 10, rightX: 350, leftY: 410, rightY: 394, rollDir: -1 }, // 0 bottom: slopes down-left to oil drum
      { leftX: 36, rightX: 350, leftY: 344, rightY: 328, rollDir: -1 }, // 1 slopes down-left (drops off x=36 onto T0)
      { leftX: 10, rightX: 326, leftY: 256, rightY: 274, rollDir:  1 }, // 2 slopes down-right (drops off x=326 onto T1)
      { leftX: 36, rightX: 350, leftY: 204, rightY: 186, rollDir: -1 }, // 3 slopes down-left (drops off x=36 onto T2)
      { leftX: 10, rightX: 326, leftY: 120, rightY: 120, rollDir:  1 }, // 4 Kong flat deck (rolls right off x=326 onto T3)
      { leftX: 132, rightX: 228, leftY: 66, rightY: 66,  rollDir:  0 }  // 5 Crown alcove
    ];

    const LADDERS = [
      { x: 280, from: 0, to: 1 },
      { x: 150, from: 0, to: 1 },
      { x: 75,  from: 1, to: 2 },
      { x: 220, from: 1, to: 2 },
      { x: 295, from: 2, to: 3 },
      { x: 145, from: 2, to: 3 },
      { x: 72,  from: 3, to: 4 },
      { x: 255, from: 3, to: 4 },
      { x: 180, from: 4, to: 5 }
    ];

    function girderY(ti, x) {
      const t = TIERS[ti];
      const frac = Math.max(0, Math.min(1, (x - t.leftX) / (t.rightX - t.leftX)));
      return t.leftY + (t.rightY - t.leftY) * frac;
    }

    let player = {
      x: 56, y: 390, tier: 0, vx: 0, vy: 0,
      onLadder: false, grounded: true, facing: 1,
      hammerTimer: 0, anim: 0, invuln: 0
    };
    let hammerPickup = { x: 205, y: 242, active: true };
    let barrels = [], particles = [], popups = [];
    let spawnTimer = 1.4, kongAnim = 0, prevJump = false, clearTimer = 0;

    function resetStage() {
      player.x = 58;
      player.tier = 0;
      player.y = girderY(0, 58) - 12;
      player.vx = 0;
      player.vy = 0;
      player.onLadder = false;
      player.grounded = true;
      player.hammerTimer = 0;
      player.invuln = 1.2;
      barrels = [];
      hammerPickup.active = true;
      spawnTimer = 1.1;
      clearTimer = 0;
    }

    function spawnBurst(x, y, color, count = 12) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = 45 + Math.random() * 140;
        particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.45, color });
      }
    }

    function addPopup(x, y, text, color) {
      popups.push({ x, y, text, color, life: 0.75 });
    }

    function hurt() {
      if (player.invuln > 0) return;
      lives--;
      api.sfx.play('explode');
      api.shake(8);
      api.vibrate(85);
      if (lives <= 0) {
        over = true;
        api.gameOver(score);
      } else {
        resetStage();
      }
    }

    function update(dt) {
      kongAnim += dt * 4;

      if (clearTimer > 0) {
        clearTimer -= dt;
        for (let i = particles.length - 1; i >= 0; i--) {
          const p = particles[i]; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
          if (p.life <= 0) particles.splice(i, 1);
        }
        if (clearTimer <= 0) {
          level++;
          resetStage();
        }
        return;
      }

      const inp = api.input;
      const moveX = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
      const moveY = (inp.down ? 1 : 0) - (inp.up ? 1 : 0);
      const jumpPressed = inp.jump && !prevJump;
      prevJump = inp.jump;

      if (player.invuln > 0) player.invuln -= dt;
      if (player.hammerTimer > 0) player.hammerTimer -= dt;

      // Ladder detection
      let activeLad = null;
      for (const ld of LADDERS) {
        if (Math.abs(player.x - ld.x) < 16) {
          const topY = girderY(ld.to, ld.x) - 12;
          const botY = girderY(ld.from, ld.x) - 12;
          if (player.y >= topY - 8 && player.y <= botY + 8) {
            activeLad = { ld, topY, botY };
            break;
          }
        }
      }

      if (activeLad && moveY !== 0 && player.grounded) {
        player.onLadder = true;
        player.x = activeLad.ld.x;
        player.vy = 0;
      } else if (activeLad && moveY !== 0 && player.onLadder) {
        player.x = activeLad.ld.x;
      } else if (!activeLad) {
        player.onLadder = false;
      }

      if (player.onLadder && activeLad) {
        player.y += moveY * 108 * dt;
        player.anim += Math.abs(moveY) * dt * 12;
        if (player.y <= activeLad.topY + 2 && moveY < 0) {
          player.y = activeLad.topY;
          player.tier = activeLad.ld.to;
          player.onLadder = false;
          player.grounded = true;
        } else if (player.y >= activeLad.botY - 2 && moveY > 0) {
          player.y = activeLad.botY;
          player.tier = activeLad.ld.from;
          player.onLadder = false;
          player.grounded = true;
        }
        // Jump off ladder
        if (jumpPressed) {
          player.onLadder = false;
          player.grounded = false;
          player.vy = -210;
          api.sfx.play('jump');
        }
      } else {
        // Walking on girder or airborne
        const t = TIERS[player.tier];
        player.x += moveX * 118 * dt;
        if (moveX !== 0) { player.facing = moveX; player.anim += dt * 12; }
        player.x = Math.max(t.leftX + 10, Math.min(t.rightX - 10, player.x));

        const surfY = girderY(player.tier, player.x) - 12;
        if (player.grounded) {
          player.y = surfY;
          if (jumpPressed) {
            player.grounded = false;
            player.vy = -255;
            api.sfx.play('jump');
            api.vibrate(14);
          }
        } else {
          player.vy += 690 * dt;
          player.y += player.vy * dt;
          if (player.y >= surfY) {
            player.y = surfY;
            player.vy = 0;
            player.grounded = true;
          }
        }
      }

      // Hammer pickup
      if (hammerPickup.active && Math.hypot(player.x - hammerPickup.x, player.y - hammerPickup.y) < 22) {
        hammerPickup.active = false;
        player.hammerTimer = 7.5;
        score += 150;
        api.setScore(score);
        api.sfx.play('powerup');
        api.vibrate(30);
        addPopup(hammerPickup.x, hammerPickup.y - 14, 'HAMMER!', '#fee440');
      }

      // Spawn barrels from Kong
      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        spawnTimer = Math.max(1.35, 2.7 - level * 0.25);
        barrels.push({
          x: 78, y: 110, tier: 4, dir: 1,
          falling: false, ladTarget: null, jumped: false, rot: 0
        });
      }

      // Update barrels
      const bSpeed = 94 + level * 16;
      for (let i = barrels.length - 1; i >= 0; i--) {
        const b = barrels[i];
        b.rot += b.dir * dt * 8;

        if (b.falling && b.ladTarget) {
          b.y += 125 * dt;
          const destY = girderY(b.ladTarget.from, b.x) - 9;
          if (b.y >= destY) {
            b.y = destY;
            b.tier = b.ladTarget.from;
            b.falling = false;
            b.ladTarget = null;
            b.dir = TIERS[b.tier].rollDir || -1; // exact downhill direction
          }
        } else {
          b.x += b.dir * bSpeed * dt;
          const t = TIERS[b.tier];
          if (b.tier > 0 && ((b.dir > 0 && b.x > t.rightX) || (b.dir < 0 && b.x < t.leftX))) {
            // Roll off edge onto lower tier within its span
            b.tier--;
            const nt = TIERS[b.tier];
            b.x = Math.max(nt.leftX + 4, Math.min(nt.rightX - 4, b.x));
            b.y = girderY(b.tier, b.x) - 9;
            b.dir = nt.rollDir || -1;
          } else {
            b.y = girderY(b.tier, b.x) - 9;
            // Chance to drop down a ladder
            if (b.tier > 0 && b.tier <= 3) {
              for (const ld of LADDERS) {
                if (ld.to === b.tier && Math.abs(b.x - ld.x) < 4 && Math.random() < 0.085) {
                  b.falling = true;
                  b.ladTarget = ld;
                  b.x = ld.x;
                  break;
                }
              }
            }
          }
        }

        // Oil drum despawn at bottom-left
        if (b.tier === 0 && b.x <= 26) {
          spawnBurst(24, girderY(0, 24) - 10, '#ff9f1c', 6);
          barrels.splice(i, 1);
          continue;
        }

        // Collision with player
        const dist = Math.hypot(player.x - b.x, player.y - b.y);
        if (player.hammerTimer > 0 && dist < 34) {
          score += 300;
          api.setScore(score);
          api.sfx.play('hammer');
          api.shake(5);
          api.vibrate(32);
          spawnBurst(b.x, b.y, '#fee440', 14);
          addPopup(b.x, b.y - 12, 'SMASH +300', '#fee440');
          barrels.splice(i, 1);
          continue;
        }
        if (dist < 17) {
          barrels.splice(i, 1);
          hurt();
          continue;
        }
        // Jump-over bonus!
        if (!b.jumped && !player.grounded && !player.onLadder &&
            Math.abs(player.x - b.x) < 12 && b.y > player.y && b.y - player.y < 52) {
          b.jumped = true;
          score += 100;
          api.setScore(score);
          api.sfx.play('coin');
          addPopup(player.x, player.y - 20, '+100', '#00f5d4');
        }
      }

      // Goal: reach Crown alcove (tier 5)
      if (player.tier === 5 && Math.abs(player.x - 180) < 34) {
        score += 600 * level;
        api.setScore(score);
        api.sfx.play('clear');
        api.vibrate(70);
        spawnBurst(180, 48, '#fee440', 24);
        addPopup(180, 38, `TOWER ${level} CLEAR!`, '#fee440');
        clearTimer = 1.6;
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

    function drawGirder(t) {
      const steps = 16;
      ctx.strokeStyle = '#f72585';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(t.leftX, t.leftY); ctx.lineTo(t.rightX, t.rightY); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(t.leftX, t.leftY + 12); ctx.lineTo(t.rightX, t.rightY + 12); ctx.stroke();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(247, 37, 133, 0.75)';
      for (let i = 0; i < steps; i++) {
        const x1 = t.leftX + (t.rightX - t.leftX) * (i / steps);
        const y1 = t.leftY + (t.rightY - t.leftY) * (i / steps);
        const x2 = t.leftX + (t.rightX - t.leftX) * ((i + 1) / steps);
        const y2 = t.leftY + (t.rightY - t.leftY) * ((i + 1) / steps);
        ctx.beginPath();
        ctx.moveTo(x1, y1 + 12);
        ctx.lineTo((x1 + x2) / 2, (y1 + y2) / 2);
        ctx.lineTo(x2, y2 + 12);
        ctx.stroke();
      }
    }

    function draw() {
      const playH = h - safeB;
      const scale = Math.min(w / VW, playH / VH);
      const ox = (w - VW * scale) / 2;
      const oy = (playH - VH * scale) / 2;

      ctx.fillStyle = '#050712';
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      ctx.translate(ox, oy);
      ctx.scale(scale, scale);

      // Subtle steel background frame
      ctx.fillStyle = '#0a0f24';
      ctx.fillRect(0, 0, VW, VH);
      ctx.strokeStyle = 'rgba(0,245,212,0.12)';
      ctx.lineWidth = 1;
      for (let gx = 0; gx <= VW; gx += 30) {
        ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, VH); ctx.stroke();
      }

      // Ladders
      for (const ld of LADDERS) {
        const ty = girderY(ld.to, ld.x);
        const by = girderY(ld.from, ld.x);
        ctx.strokeStyle = '#00f5d4';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(ld.x - 8, ty); ctx.lineTo(ld.x - 8, by);
        ctx.moveTo(ld.x + 8, ty); ctx.lineTo(ld.x + 8, by);
        ctx.stroke();
        ctx.lineWidth = 1.8;
        for (let ry = ty + 8; ry < by; ry += 10) {
          ctx.beginPath(); ctx.moveTo(ld.x - 8, ry); ctx.lineTo(ld.x + 8, ry); ctx.stroke();
        }
      }

      // Girders
      for (const t of TIERS) drawGirder(t);

      // Oil Drum bottom-left
      ctx.fillStyle = '#00bbf9';
      ctx.fillRect(14, 384, 22, 26);
      ctx.fillStyle = '#ff9f1c';
      ctx.beginPath(); ctx.arc(25, 380, 7 + Math.sin(kongAnim * 2) * 2, 0, Math.PI * 2); ctx.fill();

      // Crown Rescue Goal
      ctx.fillStyle = '#fee440';
      ctx.beginPath();
      ctx.moveTo(166, 56); ctx.lineTo(170, 42); ctx.lineTo(180, 50); ctx.lineTo(190, 42); ctx.lineTo(194, 56); ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(254,228,64,0.28)';
      ctx.beginPath(); ctx.arc(180, 50, 18 + Math.sin(kongAnim) * 3, 0, Math.PI * 2); ctx.fill();

      // Cyber Kong Boss
      const kBounce = Math.abs(Math.sin(kongAnim)) * 3;
      ctx.save();
      ctx.translate(48, 94 - kBounce);
      ctx.fillStyle = '#7c2d12';
      ctx.beginPath(); ctx.roundRect(-22, -20, 44, 38, 12); ctx.fill();
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(-13, -4, 26, 16);
      // Glowing Visor Eyes
      ctx.fillStyle = '#00f5d4';
      ctx.fillRect(-10, -13, 8, 4);
      ctx.fillRect(2, -13, 8, 4);
      ctx.restore();

      // Hammer Pickup
      if (hammerPickup.active) {
        const hy = hammerPickup.y + Math.sin(kongAnim) * 3;
        ctx.fillStyle = '#78350f';
        ctx.fillRect(hammerPickup.x - 2, hy - 2, 4, 16);
        ctx.fillStyle = '#fee440';
        ctx.beginPath(); ctx.roundRect(hammerPickup.x - 9, hy - 10, 18, 10, 3); ctx.fill();
      }

      // Barrels
      for (const b of barrels) {
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.rot);
        ctx.fillStyle = 'rgba(255,159,28,0.3)';
        ctx.beginPath(); ctx.arc(0, 0, 12, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ff9f1c';
        ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#7c2d12';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-7, 0); ctx.lineTo(7, 0); ctx.stroke();
        ctx.restore();
      }

      // Player
      if (!(player.invuln > 0 && Math.floor(player.invuln * 14) % 2 === 0)) {
        ctx.save();
        ctx.translate(player.x, player.y);
        if (player.hammerTimer > 0) {
          ctx.strokeStyle = '#fee440';
          ctx.lineWidth = 3;
          const sw = Math.sin(kongAnim * 5) * 0.9;
          ctx.save(); ctx.rotate(sw * player.facing);
          ctx.fillStyle = '#fee440';
          ctx.fillRect(player.facing * 12 - 5, -18, 12, 10);
          ctx.restore();
        }
        ctx.scale(player.facing, 1);
        ctx.fillStyle = '#2563eb'; ctx.fillRect(-6, -2, 12, 12);
        ctx.fillStyle = '#f72585'; ctx.fillRect(-7, -7, 14, 6);
        ctx.fillStyle = '#fde68a'; ctx.beginPath(); ctx.arc(0, -10, 6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#00f5d4'; ctx.fillRect(-6, -15, 13, 3);
        ctx.restore();
      }

      for (const p of particles) {
        ctx.globalAlpha = Math.max(0, p.life / 0.45);
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
      }
      ctx.globalAlpha = 1;
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      for (const pp of popups) {
        ctx.globalAlpha = Math.max(0, pp.life / 0.75);
        ctx.fillStyle = pp.color;
        ctx.fillText(pp.text, pp.x, pp.y);
      }
      ctx.globalAlpha = 1;

      ctx.restore();

      ctx.fillStyle = '#fff';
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

    resetStage();
    animId = requestAnimationFrame(loop);

    return {
      pause() { paused = true; },
      resume() { paused = false; lastTime = performance.now(); },
      resize(nw, nh, sb) { w = nw; h = nh; safeB = sb || 0; },
      destroy() { cancelAnimationFrame(animId); }
    };
  }
});
