// 작은 프로시저럴 신스. 외부 음원 없이 Web Audio로 효과음을 만든다.
const Sound = (() => {
  let ctx = null;
  let master = null;
  let muted = false;

  function ready() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.32;
      master.connect(ctx.destination);
    }
    if (ctx.state === "suspended") ctx.resume();
    return true;
  }

  // 톤 하나. from -> to 로 주파수를 미끄러뜨릴 수 있다.
  function tone(from, to, dur, type, vol, when) {
    if (muted || !ctx) return;
    const t = (when || ctx.currentTime) + 0.0001;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    if (to && to !== from) osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }

  // 필터 걸린 노이즈 버스트(착지, 충격 등).
  function noise(dur, vol, cutoff) {
    if (muted || !ctx) return;
    const t = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = cutoff;
    const g = ctx.createGain();
    g.gain.value = vol;
    src.connect(f).connect(g).connect(master);
    src.start(t);
    src.stop(t + dur);
  }

  return {
    init: ready,
    jump() { if (ready()) tone(360, 640, 0.13, "square", 0.22); },
    land() { if (ready()) { noise(0.07, 0.16, 700); tone(150, 90, 0.08, "sine", 0.16); } },
    step() { if (ready()) tone(110, 90, 0.04, "sine", 0.05); },
    trap() { if (ready()) { tone(150, 70, 0.12, "square", 0.18); noise(0.06, 0.12, 500); } },
    death() {
      if (!ready()) return;
      tone(320, 50, 0.45, "sawtooth", 0.26);
      tone(180, 40, 0.5, "square", 0.14);
      noise(0.35, 0.22, 1400);
    },
    clear() {
      if (!ready()) return;
      const t = ctx.currentTime;
      tone(523, 523, 0.1, "square", 0.2, t);
      tone(784, 784, 0.16, "square", 0.2, t + 0.09);
    },
    win() {
      if (!ready()) return;
      const t = ctx.currentTime;
      [523, 659, 784, 1047, 1319].forEach((f, i) =>
        tone(f, f, 0.22, "square", 0.2, t + i * 0.11)
      );
    },
    toggle() { muted = !muted; if (!muted) ready(); return muted; },
    get muted() { return muted; },
  };
})();
