// Emberwood Survival — synthesized WebAudio only. No audio files, no network:
// every sound is an oscillator/noise burst built at runtime. M toggles mute.
export function createAudio() {
  const audio = { ctx: null, muted: false, crackleTimer: 0, master: null };
  audio.ensure = () => {
    if (audio.ctx) { if (audio.ctx.state === 'suspended') audio.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    audio.ctx = new AC();
    audio.master = audio.ctx.createGain();
    audio.master.gain.value = 0.45;
    audio.master.connect(audio.ctx.destination);
  };
  audio.setMuted = (m) => { audio.muted = m; if (audio.master) audio.master.gain.value = m ? 0 : 0.5; };
  function tone(freq, dur, type, vol, slideTo) {
    if (!audio.ctx || audio.muted) return;
    const t = audio.ctx.currentTime;
    const o = audio.ctx.createOscillator(); const g = audio.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(audio.master); o.start(t); o.stop(t + dur);
  }
  function noise(dur, vol, low) {
    if (!audio.ctx || audio.muted) return;
    const t = audio.ctx.currentTime;
    const len = Math.floor(audio.ctx.sampleRate * dur);
    const buf = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = audio.ctx.createBufferSource(); src.buffer = buf;
    const f = audio.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = low || 900;
    const g = audio.ctx.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(audio.master); src.start(t);
  }
  audio.play = (name) => {
    audio.ensure();
    if (!audio.ctx || audio.muted) return;
    switch (name) {
      case 'chop': noise(0.09, 0.5, 500); tone(120, 0.1, 'triangle', 0.35, 60); break;
      case 'mine': tone(320, 0.07, 'square', 0.18, 180); noise(0.05, 0.25, 2400); break;
      case 'pick': tone(660, 0.12, 'sine', 0.3, 990); break;
      case 'swing': noise(0.12, 0.22, 1600); break;
      case 'spear': noise(0.14, 0.3, 2200); tone(180, 0.12, 'sawtooth', 0.12, 90); break;
      case 'hit': tone(220, 0.1, 'square', 0.28, 110); noise(0.08, 0.3, 800); break;
      case 'bite': tone(140, 0.18, 'sawtooth', 0.35, 70); noise(0.1, 0.3, 600); break;
      case 'wolfdown': tone(300, 0.4, 'sawtooth', 0.2, 60); break;
      case 'growl': tone(90, 0.5, 'sawtooth', 0.22, 55); break;
      case 'craft': tone(520, 0.1, 'sine', 0.3); setTimeout(() => tone(780, 0.14, 'sine', 0.3), 90); break;
      case 'eat': tone(440, 0.08, 'sine', 0.25, 660); break;
      case 'sting': tone(392, 0.3, 'triangle', 0.25); setTimeout(() => tone(523, 0.4, 'triangle', 0.25), 160); break;
      case 'gameover': tone(220, 0.5, 'triangle', 0.3, 110); setTimeout(() => tone(165, 0.8, 'triangle', 0.3), 300); break;
      default: break;
    }
  };
  // Occasional fire crackle pops while a campfire is lit.
  audio.updateCrackle = (dt, anyFire) => {
    if (!anyFire || !audio.ctx || audio.muted) return;
    audio.crackleTimer -= dt;
    if (audio.crackleTimer <= 0) {
      audio.crackleTimer = 0.25 + Math.random() * 0.7;
      noise(0.04, 0.12, 3000);
    }
  };
  return audio;
}
