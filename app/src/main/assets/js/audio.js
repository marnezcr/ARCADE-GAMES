window.ArcadeAudio = (function () {
  let ctx = null;
  let muted = localStorage.getItem('arcade_muted') === '1';

  function ensureCtx() {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) ctx = new AudioCtx();
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  function tone(freq, endFreq, duration, type = 'sine', vol = 0.14) {
    if (muted) return;
    ensureCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq && endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
      }
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration);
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
          tone(520, 780, 0.06, 'triangle', 0.12);
          break;
        case 'hit':
          tone(340, 560, 0.07, 'square', 0.1);
          break;
        case 'score':
          tone(580, 980, 0.11, 'sine', 0.14);
          break;
        case 'powerup':
          tone(420, 840, 0.14, 'triangle', 0.15);
          setTimeout(() => tone(640, 1240, 0.16, 'sine', 0.14), 70);
          break;
        case 'jump':
          tone(240, 620, 0.13, 'sine', 0.13);
          break;
        case 'shoot':
          tone(760, 220, 0.06, 'sawtooth', 0.08);
          break;
        case 'explode':
          tone(160, 38, 0.24, 'sawtooth', 0.18);
          break;
        case 'gameover':
          tone(380, 180, 0.22, 'sawtooth', 0.16);
          setTimeout(() => tone(240, 90, 0.32, 'sawtooth', 0.16), 160);
          break;
      }
    }
  };
})();
