window.ArcadeAudio = (function () {
  let ctx = null;
  let muted = localStorage.getItem('arcade_muted') === '1';
  let wakaToggle = false;

  function ensureCtx() {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) ctx = new AudioCtx();
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  function tone(freq, endFreq, duration, type = 'sine', vol = 0.12, delay = 0) {
    if (muted) return;
    ensureCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq && endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(25, endFreq), now + duration);
      }
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.01);
    } catch (_) {}
  }

  return {
    isMuted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      localStorage.setItem('arcade_muted', muted ? '1' : '0');
      if (!muted) this.play('click');
      return muted;
    },
    play(name) {
      switch (name) {
        case 'click':
          tone(520, 780, 0.055, 'triangle', 0.1);
          break;
        case 'hit':
          tone(340, 560, 0.065, 'square', 0.08);
          break;
        case 'score':
          tone(580, 980, 0.1, 'sine', 0.12);
          break;
        case 'coin':
          tone(988, 988, 0.07, 'square', 0.08, 0);
          tone(1319, 1319, 0.18, 'square', 0.08, 0.065);
          break;
        case 'stomp':
          tone(280, 95, 0.11, 'triangle', 0.16, 0);
          tone(420, 620, 0.06, 'sine', 0.1, 0.05);
          break;
        case 'hammer':
          tone(190, 720, 0.08, 'sawtooth', 0.14, 0);
          tone(520, 140, 0.14, 'square', 0.09, 0.04);
          break;
        case 'pellet':
          wakaToggle = !wakaToggle;
          tone(wakaToggle ? 460 : 340, wakaToggle ? 620 : 480, 0.055, 'triangle', 0.08);
          break;
        case 'eatghost':
          tone(380, 1180, 0.22, 'sawtooth', 0.11, 0);
          tone(640, 1480, 0.15, 'sine', 0.1, 0.1);
          break;
        case 'bumper':
          tone(680, 1080, 0.08, 'triangle', 0.14, 0);
          tone(1020, 1520, 0.12, 'sine', 0.1, 0.02);
          break;
        case 'flipper':
          tone(220, 420, 0.045, 'square', 0.08);
          break;
        case 'dash':
          tone(280, 1100, 0.18, 'sawtooth', 0.1, 0);
          tone(120, 50, 0.24, 'triangle', 0.14, 0.02);
          break;
        case 'combo':
          tone(523, 523, 0.08, 'triangle', 0.11, 0);
          tone(659, 659, 0.08, 'triangle', 0.11, 0.06);
          tone(784, 1046, 0.14, 'sine', 0.12, 0.12);
          break;
        case 'clear':
          tone(523, 523, 0.1, 'square', 0.08, 0);
          tone(659, 659, 0.1, 'square', 0.08, 0.09);
          tone(784, 784, 0.1, 'square', 0.08, 0.18);
          tone(1047, 1047, 0.28, 'triangle', 0.14, 0.28);
          break;
        case 'powerup':
          tone(420, 840, 0.13, 'triangle', 0.13, 0);
          tone(640, 1280, 0.16, 'sine', 0.13, 0.07);
          break;
        case 'jump':
          tone(260, 680, 0.13, 'sine', 0.12);
          break;
        case 'shoot':
          tone(760, 220, 0.055, 'sawtooth', 0.065);
          break;
        case 'explode':
          tone(160, 38, 0.22, 'sawtooth', 0.15);
          break;
        case 'gameover':
          tone(380, 180, 0.22, 'sawtooth', 0.14, 0);
          tone(240, 90, 0.34, 'sawtooth', 0.14, 0.16);
          break;
      }
    }
  };
})();
