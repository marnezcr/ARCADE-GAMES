(function () {
  const hubView = document.getElementById('hubView');
  const gameView = document.getElementById('gameView');
  const gamesGrid = document.getElementById('gamesGrid');
  const filterTabs = document.getElementById('filterTabs');
  const totalScoreVal = document.getElementById('totalScoreVal');
  const gameCountVal = document.getElementById('gameCountVal');
  const btnSound = document.getElementById('btnSound');

  const gameCanvas = document.getElementById('gameCanvas');
  const gameCtx = gameCanvas.getContext('2d');
  const hudGameTitle = document.getElementById('hudGameTitle');
  const hudScore = document.getElementById('hudScore');
  const hudBest = document.getElementById('hudBest');
  const controlsHint = document.getElementById('controlsHint');

  const gameOverlay = document.getElementById('gameOverlay');
  const overlayBadge = document.getElementById('overlayBadge');
  const overlayTitle = document.getElementById('overlayTitle');
  const overlayScoreText = document.getElementById('overlayScoreText');
  const overlayBestText = document.getElementById('overlayBestText');
  const btnResume = document.getElementById('btnResume');

  let activeGameDef = null;
  let activeInstance = null;
  let currentCategory = 'ALL';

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
        <div class="card-banner" style="background: radial-gradient(circle at center, ${g.color}33, ${g.accent}18, #070913);">
          <span class="card-cat" style="color:${g.color}">${g.category}</span>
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
    const wrap = gameCanvas.parentElement;
    if (!wrap) return;
    gameCanvas.width = wrap.clientWidth;
    gameCanvas.height = wrap.clientHeight;
    if (activeInstance && activeInstance.resize) {
      activeInstance.resize(gameCanvas.width, gameCanvas.height);
    }
  }

  function launchGame(id) {
    const def = window.ArcadeRegistry.getById(id);
    if (!def) return;

    if (activeInstance && activeInstance.destroy) {
      activeInstance.destroy();
    }

    activeGameDef = def;
    hubView.classList.remove('active');
    gameView.classList.add('active');
    gameOverlay.classList.add('hidden');

    hudGameTitle.textContent = def.title.toUpperCase();
    hudScore.textContent = '0';
    hudBest.textContent = String(getBest(def.id));
    controlsHint.textContent = def.controlsHint || '';
    controlsHint.style.opacity = '1';
    setTimeout(() => { controlsHint.style.opacity = '0'; }, 4000);

    resizeGameCanvas();

    const api = {
      sfx: window.ArcadeAudio,
      vibrate(ms) {
        if (window.AndroidBridge && window.AndroidBridge.vibrate) {
          window.AndroidBridge.vibrate(ms);
        }
      },
      setScore(sc) {
        hudScore.textContent = String(sc);
        const best = setBest(def.id, sc);
        hudBest.textContent = String(best);
      },
      getHighScore() {
        return getBest(def.id);
      },
      gameOver(finalScore) {
        const best = setBest(def.id, finalScore);
        overlayBadge.textContent = 'GAME OVER';
        overlayTitle.textContent = def.title;
        overlayScoreText.textContent = `SKOR AKHIR: ${finalScore}`;
        overlayBestText.textContent = `REKOR TERBAIK: ${best}`;
        btnResume.style.display = 'none';
        gameOverlay.classList.remove('hidden');
        updateGlobalStats();
      }
    };

    activeInstance = def.init(gameCanvas, gameCtx, api);
  }

  function returnToHub() {
    if (activeInstance && activeInstance.destroy) {
      activeInstance.destroy();
      activeInstance = null;
    }
    activeGameDef = null;
    gameOverlay.classList.add('hidden');
    gameView.classList.remove('active');
    hubView.classList.add('active');
    updateGlobalStats();
    renderGrid();
  }

  function pauseGame() {
    if (!activeGameDef || !gameOverlay.classList.contains('hidden')) return;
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

  window.addEventListener('resize', resizeGameCanvas);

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
    bgCanvas.width = window.innerWidth;
    bgCanvas.height = window.innerHeight;
    dots = Array.from({ length: 28 }, () => ({
      x: Math.random() * bgCanvas.width,
      y: Math.random() * bgCanvas.height,
      vx: (Math.random() - 0.5) * 0.4,
      vy: (Math.random() - 0.5) * 0.4,
      r: 1.5 + Math.random() * 2,
      c: Math.random() < 0.5 ? '#00f5d4' : '#f72585'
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
