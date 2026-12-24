(function () {
  // Polyfill roundRect for older Android WebView versions
  if (typeof CanvasRenderingContext2D !== 'undefined' && !CanvasRenderingContext2D.prototype.roundRect) {
    CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
      if (w < 0) { x += w; w = -w; }
      if (h < 0) { y += h; h = -h; }
      const rad = Array.isArray(r) ? r[0] : (r || 0);
      const cr = Math.min(Math.max(0, rad), w / 2, h / 2);
      this.moveTo(x + cr, y);
      this.arcTo(x + w, y, x + w, y + h, cr);
      this.arcTo(x + w, y + h, x, y + h, cr);
      this.arcTo(x, y + h, x, y, cr);
      this.arcTo(x, y, x + w, y, cr);
      this.closePath();
      return this;
    };
  }

  const hubView = document.getElementById('hubView');
  const gameView = document.getElementById('gameView');
  const gamesGrid = document.getElementById('gamesGrid');
  const filterTabs = document.getElementById('filterTabs');
  const totalScoreVal = document.getElementById('totalScoreVal');
  const gameCountVal = document.getElementById('gameCountVal');
  const btnSound = document.getElementById('btnSound');

  const canvasWrap = document.getElementById('canvasWrap');
  const gameCanvas = document.getElementById('gameCanvas');
  const gameCtx = gameCanvas.getContext('2d');
  const hudGameTitle = document.getElementById('hudGameTitle');
  const hudScore = document.getElementById('hudScore');
  const hudBest = document.getElementById('hudBest');
  const controlsHint = document.getElementById('controlsHint');

  const virtualControls = document.getElementById('virtualControls');
  const vJumpBtn = document.getElementById('vJumpBtn');
  const vButtons = Array.from(virtualControls.querySelectorAll('.v-btn'));

  const gameOverlay = document.getElementById('gameOverlay');
  const overlayBadge = document.getElementById('overlayBadge');
  const overlayTitle = document.getElementById('overlayTitle');
  const overlayScoreText = document.getElementById('overlayScoreText');
  const overlayBestText = document.getElementById('overlayBestText');
  const btnResume = document.getElementById('btnResume');

  let activeGameDef = null;
  let activeInstance = null;
  let currentCategory = 'ALL';
  let hintTimer = null;
  let shakeTimeout = null;
  let dpr = 1;
  let logicalW = 360;
  let logicalH = 640;
  let currentSafeBottom = 0;

  // Shared multi-touch + keyboard input state
  const inputState = { left: false, right: false, up: false, down: false, jump: false };
  const touchKeyMap = new Map();
  const keyHeldSet = new Set();

  function refreshInputState() {
    const counts = { left: 0, right: 0, up: 0, down: 0, jump: 0 };
    touchKeyMap.forEach(k => { if (k in counts) counts[k]++; });
    keyHeldSet.forEach(k => { if (k in counts) counts[k]++; });

    Object.keys(counts).forEach(k => {
      inputState[k] = counts[k] > 0;
    });
    vButtons.forEach(btn => {
      const k = btn.dataset.key;
      btn.classList.toggle('pressed', !!inputState[k]);
    });
  }

  function clearAllInputs() {
    touchKeyMap.clear();
    keyHeldSet.clear();
    refreshInputState();
  }

  function getBtnKeyFromPoint(clientX, clientY) {
    const el = document.elementFromPoint(clientX, clientY);
    if (!el) return null;
    const btn = el.closest('.v-btn');
    return btn ? btn.dataset.key : null;
  }

  function onVCTouchStart(e) {
    e.preventDefault();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      const k = getBtnKeyFromPoint(t.clientX, t.clientY);
      if (k) {
        touchKeyMap.set(t.identifier, k);
        if (window.AndroidBridge && window.AndroidBridge.vibrate) {
          window.AndroidBridge.vibrate(10);
        }
      }
    }
    refreshInputState();
  }

  function onVCTouchMove(e) {
    e.preventDefault();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      const k = getBtnKeyFromPoint(t.clientX, t.clientY);
      if (k) touchKeyMap.set(t.identifier, k);
      else touchKeyMap.delete(t.identifier);
    }
    refreshInputState();
  }

  function onVCTouchEnd(e) {
    for (let i = 0; i < e.changedTouches.length; i++) {
      touchKeyMap.delete(e.changedTouches[i].identifier);
    }
    refreshInputState();
  }

  virtualControls.addEventListener('touchstart', onVCTouchStart, { passive: false });
  virtualControls.addEventListener('touchmove', onVCTouchMove, { passive: false });
  virtualControls.addEventListener('touchend', onVCTouchEnd, { passive: false });
  virtualControls.addEventListener('touchcancel', onVCTouchEnd, { passive: false });

  // Mouse support on virtual buttons for desktop testing
  vButtons.forEach(btn => {
    const k = btn.dataset.key;
    btn.addEventListener('mousedown', (e) => {
      e.preventDefault();
      touchKeyMap.set('mouse_' + k, k);
      refreshInputState();
    });
    btn.addEventListener('mouseup', () => {
      touchKeyMap.delete('mouse_' + k);
      refreshInputState();
    });
    btn.addEventListener('mouseleave', () => {
      touchKeyMap.delete('mouse_' + k);
      refreshInputState();
    });
  });

  // Keyboard fallback
  const KEY_BIND = {
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    Space: 'jump', KeyZ: 'jump'
  };
  window.addEventListener('keydown', (e) => {
    const k = KEY_BIND[e.code];
    if (k && activeGameDef) {
      e.preventDefault();
      keyHeldSet.add(k);
      refreshInputState();
    }
  });
  window.addEventListener('keyup', (e) => {
    const k = KEY_BIND[e.code];
    if (k) {
      keyHeldSet.delete(k);
      refreshInputState();
    }
  });

  function applyControlsMode(mode) {
    virtualControls.className = 'v-controls';
    if (!mode || mode === 'none') {
      virtualControls.classList.add('hidden');
      currentSafeBottom = 0;
    } else {
      virtualControls.classList.add('mode-' + mode);
      currentSafeBottom = mode === 'dpad-only' ? 136 : 148;
      if (vJumpBtn) vJumpBtn.textContent = mode === 'lr-jump' ? '▲' : 'A';
    }
  }

  function triggerShake(intensity = 6) {
    const dx = (Math.random() - 0.5) * intensity * 2;
    const dy = (Math.random() - 0.5) * intensity * 2;
    gameCanvas.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
    clearTimeout(shakeTimeout);
    shakeTimeout = setTimeout(() => {
      gameCanvas.style.transform = '';
    }, 65);
  }

  function getBest(id) {
    return parseInt(localStorage.getItem('best_' + id) || '0', 10);
  }

  function setBest(id, score) {
    const prev = getBest(id);
    if (score > prev) {
      localStorage.setItem('best_' + id, String(score));
      return score;
    }
    return prev;
  }

  function updateGlobalStats() {
    const all = window.ArcadeRegistry.getAll();
    const total = all.reduce((acc, g) => acc + getBest(g.id), 0);
    totalScoreVal.textContent = total.toLocaleString('id-ID');
    gameCountVal.textContent = `${all.length} GAME`;
  }

  function renderGrid() {
    const all = window.ArcadeRegistry.getAll();
    const list = currentCategory === 'ALL' ? all : all.filter(g => g.category === currentCategory);
    gamesGrid.innerHTML = '';

    list.forEach(g => {
      const best = getBest(g.id);
      const card = document.createElement('div');
      card.className = 'game-card';
      card.innerHTML = `
        <div class="card-banner" style="background: radial-gradient(circle at 50% 35%, ${g.color}55, ${g.accent}25 55%, #070913 100%);">
          <div class="card-grid-bg"></div>
          <span class="card-cat" style="color:${g.color}">${g.category}</span>
          ${g.isNew ? '<span class="card-new">BARU</span>' : ''}
          <span class="card-icon">${g.icon}</span>
        </div>
        <div class="card-body">
          <div class="card-title">${g.title}</div>
          <div class="card-desc">${g.desc}</div>
          <div class="card-footer">
            <span class="best-tag">★ ${best}</span>
            <span class="play-pill">MAIN</span>
          </div>
        </div>
      `;
      card.addEventListener('click', () => {
        window.ArcadeAudio.play('click');
        launchGame(g.id);
      });
      gamesGrid.appendChild(card);
    });
  }

  function resizeGameCanvas() {
    if (!canvasWrap) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    logicalW = Math.max(240, canvasWrap.clientWidth || window.innerWidth);
    logicalH = Math.max(320, canvasWrap.clientHeight || window.innerHeight - 52);
    gameCanvas.width = Math.round(logicalW * dpr);
    gameCanvas.height = Math.round(logicalH * dpr);
    gameCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (activeInstance && activeInstance.resize) {
      activeInstance.resize(logicalW, logicalH, currentSafeBottom);
    }
  }

  function launchGame(id) {
    const def = window.ArcadeRegistry.getById(id);
    if (!def) return;

    if (activeInstance && activeInstance.destroy) {
      activeInstance.destroy();
      activeInstance = null;
    }

    clearAllInputs();
    clearTimeout(hintTimer);
    gameCanvas.style.transform = '';

    activeGameDef = def;
    hubView.classList.remove('active');
    gameView.classList.add('active');
    gameOverlay.classList.add('hidden');

    applyControlsMode(def.controls || 'none');

    hudGameTitle.textContent = def.title.toUpperCase();
    hudScore.textContent = '0';
    hudBest.textContent = String(getBest(def.id));
    controlsHint.textContent = def.controlsHint || '';
    controlsHint.style.opacity = def.controlsHint ? '1' : '0';
    if (def.controlsHint) {
      hintTimer = setTimeout(() => { controlsHint.style.opacity = '0'; }, 4200);
    }

    resizeGameCanvas();

    const api = {
      get w() { return logicalW; },
      get h() { return logicalH; },
      get safeBottom() { return currentSafeBottom; },
      input: inputState,
      sfx: window.ArcadeAudio,
      shake: triggerShake,
      vibrate(ms) {
        if (window.AndroidBridge && window.AndroidBridge.vibrate) {
          window.AndroidBridge.vibrate(ms);
        }
      },
      setScore(sc) {
        const val = Math.floor(sc);
        hudScore.textContent = String(val);
        const best = setBest(def.id, val);
        hudBest.textContent = String(best);
      },
      getHighScore() {
        return getBest(def.id);
      },
      gameOver(finalScore) {
        const val = Math.floor(finalScore);
        const best = setBest(def.id, val);
        clearAllInputs();
        overlayBadge.textContent = 'GAME OVER';
        overlayTitle.textContent = def.title;
        overlayScoreText.textContent = `SKOR AKHIR: ${val}`;
        overlayBestText.textContent = `REKOR TERBAIK: ${best}`;
        btnResume.style.display = 'none';
        gameOverlay.classList.remove('hidden');
        updateGlobalStats();
      }
    };

    activeInstance = def.init(gameCanvas, gameCtx, api);
  }

  function returnToHub() {
    clearTimeout(hintTimer);
    clearAllInputs();
    if (activeInstance && activeInstance.destroy) {
      activeInstance.destroy();
      activeInstance = null;
    }
    activeGameDef = null;
    applyControlsMode('none');
    gameCanvas.style.transform = '';
    gameOverlay.classList.add('hidden');
    gameView.classList.remove('active');
    hubView.classList.add('active');
    updateGlobalStats();
    renderGrid();
  }

  function pauseGame() {
    if (!activeGameDef || !gameOverlay.classList.contains('hidden')) return;
    clearAllInputs();
    if (activeInstance && activeInstance.pause) activeInstance.pause();
    overlayBadge.textContent = 'PAUSED';
    overlayTitle.textContent = activeGameDef.title;
    overlayScoreText.textContent = `SKOR SAAT INI: ${hudScore.textContent}`;
    overlayBestText.textContent = `REKOR TERBAIK: ${hudBest.textContent}`;
    btnResume.style.display = 'block';
    gameOverlay.classList.remove('hidden');
  }

  // Filter tabs
  filterTabs.addEventListener('click', (e) => {
    const btn = e.target.closest('.tab');
    if (!btn) return;
    window.ArcadeAudio.play('click');
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    btn.classList.add('active');
    currentCategory = btn.dataset.cat;
    renderGrid();
  });

  // Sound toggle
  btnSound.textContent = window.ArcadeAudio.isMuted() ? '🔇' : '🔊';
  btnSound.addEventListener('click', () => {
    const muted = window.ArcadeAudio.toggleMute();
    btnSound.textContent = muted ? '🔇' : '🔊';
  });

  // Game HUD & Overlay buttons
  document.getElementById('btnBackHub').addEventListener('click', () => {
    window.ArcadeAudio.play('click');
    returnToHub();
  });

  document.getElementById('btnPauseGame').addEventListener('click', () => {
    window.ArcadeAudio.play('click');
    pauseGame();
  });

  btnResume.addEventListener('click', () => {
    window.ArcadeAudio.play('click');
    gameOverlay.classList.add('hidden');
    if (activeInstance && activeInstance.resume) activeInstance.resume();
  });

  document.getElementById('btnRestart').addEventListener('click', () => {
    window.ArcadeAudio.play('click');
    if (activeGameDef) launchGame(activeGameDef.id);
  });

  document.getElementById('btnOverlayHome').addEventListener('click', () => {
    window.ArcadeAudio.play('click');
    returnToHub();
  });

  window.addEventListener('resize', () => {
    resizeGameCanvas();
    initBg();
  });

  // Android Native Hooks
  window.__pauseActiveGame = pauseGame;
  window.__handleAndroidBack = function () {
    if (activeGameDef) {
      returnToHub();
      return true;
    }
    return false;
  };

  // Ambient Neon Particle Background on Hub
  const bgCanvas = document.getElementById('bgCanvas');
  const bgCtx = bgCanvas.getContext('2d');
  let dots = [];

  function initBg() {
    const bw = window.innerWidth;
    const bh = window.innerHeight;
    bgCanvas.width = bw;
    bgCanvas.height = bh;
    dots = Array.from({ length: 26 }, () => ({
      x: Math.random() * bw,
      y: Math.random() * bh,
      vx: (Math.random() - 0.5) * 0.45,
      vy: (Math.random() - 0.5) * 0.45,
      r: 1.5 + Math.random() * 2.2,
      c: ['#00f5d4', '#f72585', '#fee440'][Math.floor(Math.random() * 3)]
    }));
  }

  function animateBg() {
    if (hubView.classList.contains('active')) {
      bgCtx.clearRect(0, 0, bgCanvas.width, bgCanvas.height);
      for (const d of dots) {
        d.x += d.vx; d.y += d.vy;
        if (d.x < 0 || d.x > bgCanvas.width) d.vx *= -1;
        if (d.y < 0 || d.y > bgCanvas.height) d.vy *= -1;
        bgCtx.fillStyle = d.c;
        bgCtx.globalAlpha = 0.28;
        bgCtx.beginPath();
        bgCtx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        bgCtx.fill();
      }
      bgCtx.globalAlpha = 1;
    }
    requestAnimationFrame(animateBg);
  }

  initBg();
  animateBg();
  updateGlobalStats();
  renderGrid();
})();
