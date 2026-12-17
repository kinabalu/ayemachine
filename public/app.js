(() => {
  "use strict";
  const STEPS = 16;
  const NOTES = [["F4", 12], ["Eb4", 10], ["C4", 7], ["Bb3", 5], ["Ab3", 3], ["F3", 0], ["C3", -5], ["F2", -12]];
  const STYLES = ["Aye", "Chop", "Flip", "Stutter", "Dive"];
  const DRUMS = [["Open", 1], ["Hat", 3], ["Clap", 1], ["Snare", 1], ["Kick", 1], ["808", 4]];
  const BASS = [["F", 43.65], ["Ab", 51.91], ["C", 65.41], ["Eb", 38.89]];
  const SLIDERS = [
    ["swing", "Swing", 0, 100, v => v + "%"],
    ["speed", "Aye speed", 50, 200, v => (v / 100).toFixed(2) + "x"],
    ["space", "Space", 0, 100, v => v + "%"],
    ["echo", "Echo", 0, 100, v => v + "%"],
    ["ayeVol", "Aye level", 0, 100, v => v + "%"],
    ["drumVol", "Drum level", 0, 100, v => v + "%"]
  ];
  const $ = id => document.getElementById(id);
  const blank = () => ({ a: NOTES.map(() => Array(STEPS).fill(0)), d: DRUMS.map(() => Array(STEPS).fill(0)) });
  const isEmpty = p => ![...p.a, ...p.d].flat().some(Boolean);
  const calm = matchMedia("(prefers-reduced-motion: reduce)");

  /** Turns compact text rows into a pattern: aye rows keyed by note index, drums by index. */
  function pattern(a, d) {
    const p = blank();
    const fill = (to, from) => Object.entries(from).forEach(([r, s]) => [...s].forEach((c, i) => { to[r][i] = +c || 0; }));
    fill(p.a, a); fill(p.d, d);
    return p;
  }

  const PRESETS = [
    ["Slow roll", { bpm: 136, swing: 8, speed: 114, space: 35, echo: 25 }, pattern(
      { 5: "1000000000020000", 4: "0000001000000000", 2: "0000000000000400", 7: "0000000050000000" },
      { 1: "1010102010101030", 0: "0000000000000010", 3: "0000000010000000", 2: "0000000010000000", 4: "1000001000100000", 5: "1000001000200040" })],
    ["Double time", { bpm: 172, swing: 0, speed: 160, space: 15, echo: 10 }, pattern(
      { 5: "2022002020220020", 2: "0000200000002000", 0: "0000000200000004", 3: "0000000000000000" },
      { 1: "1111111111111121", 3: "0000100000001000", 4: "1000001010000010", 5: "1000003000400010" })],
    ["Aye choir", { bpm: 92, swing: 20, speed: 60, space: 75, echo: 30 }, pattern(
      { 5: "1000000010000000", 4: "1000000000000000", 2: "1000000010000000", 1: "0000000010000000", 7: "0000000000005000", 0: "0000003000000300" },
      { 1: "0010001000100010", 2: "0000100000001000", 4: "1000000001000000", 5: "1000000020000000" })],
    ["Club", { bpm: 128, swing: 0, speed: 130, space: 20, echo: 40 }, pattern(
      { 5: "0010001000100010", 3: "0000000000020000", 2: "0000020000000200", 0: "0000000000000040" },
      { 0: "0010001000100010", 1: "1111111111111111", 2: "0000100000001000", 4: "1000100010001000", 5: "0010001000300040" })]
  ];

  const state = { bpm: 136, swing: 8, speed: 114, space: 35, echo: 25, ayeVol: 85, drumVol: 80, cur: 0, chain: false, pats: [0, 1, 2, 3].map(blank) };
  let brush = 1, half = 0, playing = false, recording = false, step = 0, playPat = 0, nextTime = 0, timer = 0;
  let ctx = null, rig = null, raw = null, home = null, voice = null, undo = [], queue = [], shown = -1;
  const cells = { a: [], d: [] };

  /** Restores the last session, ignoring anything that does not match the expected shape. */
  function restore() {
    try {
      const s = JSON.parse(localStorage.getItem("aye-machine"));
      const good = (rows, n, max) => Array.isArray(rows) && rows.length === n && rows.every(r => Array.isArray(r) && r.length === STEPS && r.every(v => Number.isInteger(v) && v >= 0 && v <= max));
      if (!s || s.pats?.length !== 4 || !s.pats.every(p => good(p.a, NOTES.length, 5) && good(p.d, DRUMS.length, 4))) return false;
      state.pats = s.pats; state.cur = [0, 1, 2, 3].includes(s.cur) ? s.cur : 0; state.chain = !!s.chain;
      [["bpm", 60, 220], ...SLIDERS.map(([k, , lo, hi]) => [k, lo, hi])].forEach(([k, lo, hi]) => { if (Number.isFinite(s[k])) state[k] = Math.min(hi, Math.max(lo, s[k])); });
      return true;
    } catch { return false; }
  }

  /** Saves the session so a reload keeps the beat. */
  function persist() { try { localStorage.setItem("aye-machine", JSON.stringify(state)); } catch { } }

  /** Changes length without changing pitch, by overlapping the best-aligned short grains (WSOLA). */
  function stretch(x, speed, sr) {
    if (Math.abs(speed - 1) < 0.01) return x.slice();
    const n = Math.round(sr * 0.03), hop = n >> 1, seek = Math.round(sr * 0.007);
    const out = new Float32Array(Math.ceil(x.length / speed) + n);
    const at = i => (i >= 0 && i < x.length ? x[i] : 0);
    let prev = 0;
    for (let o = 0, k = 0; o + n < out.length; o += hop, k++) {
      const want = Math.round(o * speed);
      let best = want, top = -Infinity;
      if (k) for (let d = -seek; d <= seek; d += 2) {
        let c = 0;
        for (let i = 0; i < hop; i += 3) c += at(prev + hop + i) * at(want + d + i);
        if (c > top) { top = c; best = want + d; }
      }
      for (let i = 0; i < n; i++) {
        const w = k === 0 && i < hop ? 1 : 0.5 - 0.5 * Math.cos(2 * Math.PI * i / n);
        out[o + i] += at(best + i) * w;
      }
      prev = best;
    }
    return out;
  }

  /** Builds the forward and reversed buffers for the current aye speed. */
  function shapeVoice() {
    const y = stretch(raw.data, state.speed / 100, raw.rate);
    const make = d => { const b = new AudioBuffer({ length: d.length, sampleRate: raw.rate, numberOfChannels: 1 }); b.copyToChannel(d, 0); return b; };
    voice = { fwd: make(y), rev: make(y.slice().reverse()) };
  }

  /** Creates the full instrument on any audio context, so live playback and WAV export sound the same. */
  function makeRig(c) {
    const master = c.createDynamicsCompressor(); master.threshold.value = -9; master.ratio.value = 12; master.attack.value = 0.002; master.release.value = 0.12;
    const out = c.createGain(); out.gain.value = 0.5; master.connect(out).connect(c.destination);
    const ayeBus = c.createGain(), drumBus = c.createGain(), wet = c.createGain(), send = c.createGain(), fb = c.createGain(), delay = c.createDelay(2), verb = c.createConvolver(), tone = c.createBiquadFilter();
    const len = Math.round(c.sampleRate * 2.2), ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
    verb.buffer = ir; tone.type = "highpass"; tone.frequency.value = 300;
    ayeBus.connect(master); drumBus.connect(master);
    ayeBus.connect(wet).connect(tone).connect(verb).connect(master);
    ayeBus.connect(send).connect(delay); delay.connect(fb).connect(delay); delay.connect(master); delay.connect(wet);
    const noise = c.createBuffer(1, c.sampleRate, c.sampleRate), nd = noise.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    const curve = new Float32Array(1024); for (let i = 0; i < 1024; i++) curve[i] = Math.tanh((i / 511.5 - 1) * 2.6);
    let last808 = null;

    /** Plays one shaped burst of filtered noise. */
    function hiss(t, type, f, level, decay) {
      const s = c.createBufferSource(), q = c.createBiquadFilter(), g = c.createGain();
      s.buffer = noise; q.type = type; q.frequency.value = f; g.gain.setValueAtTime(level, t); g.gain.exponentialRampToValueAtTime(0.001, t + decay);
      s.connect(q).connect(g).connect(drumBus); s.start(t, Math.random() * 0.5); s.stop(t + decay + 0.02);
    }

    /** Plays one sine or triangle hit with a falling pitch. */
    function thump(t, type, f0, f1, drop, level, decay, shape) {
      const o = c.createOscillator(), g = c.createGain(); o.type = type;
      o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + drop);
      g.gain.setValueAtTime(level, t); g.gain.exponentialRampToValueAtTime(0.001, t + decay);
      if (shape) { const w = c.createWaveShaper(); w.curve = curve; o.connect(w).connect(g); } else o.connect(g);
      g.connect(drumBus); o.start(t); o.stop(t + decay + 0.02);
      return g;
    }

    return {
      /** Applies the mixer settings. */
      mix() {
        ayeBus.gain.value = Math.pow(state.ayeVol / 100, 1.6) * 1.1; drumBus.gain.value = Math.pow(state.drumVol / 100, 1.6);
        wet.gain.value = state.space / 100 * 0.5; send.gain.value = state.echo / 100 * 0.7; fb.gain.value = state.echo / 100 * 0.55;
        delay.delayTime.value = Math.min(1.9, 60 / state.bpm * 0.75);
      },
      /** Plays the sample at a row's pitch in one of the five styles. */
      aye(t, row, style) {
        const rate = Math.pow(2, NOTES[row][1] / 12), s16 = 15 / state.bpm;
        const hit = (when, buf, dur, level, dive) => {
          const s = c.createBufferSource(), g = c.createGain(), full = buf.duration / rate, d = Math.min(dur || full * (dive ? 1.8 : 1), dive ? full * 1.8 : full);
          s.buffer = buf; s.playbackRate.setValueAtTime(rate, when); if (dive) s.playbackRate.exponentialRampToValueAtTime(rate * 0.4, when + d);
          g.gain.setValueAtTime(level, when); g.gain.setValueAtTime(level, when + d * 0.8); g.gain.linearRampToValueAtTime(0.0001, when + d);
          s.connect(g).connect(ayeBus); s.start(when); s.stop(when + d + 0.01);
        };
        if (style === 2) hit(t, voice.fwd, 0.1, 1);
        else if (style === 3) hit(t, voice.rev, 0, 0.95);
        else if (style === 4) for (let i = 0; i < 4; i++) hit(t + i * s16 / 2, voice.fwd, s16 * 0.48, 0.65 + i * 0.12);
        else hit(t, voice.fwd, 0, 1, style === 5);
      },
      /** Plays one drum cell. */
      drum(t, i, v) {
        const s16 = 15 / state.bpm;
        if (i === 0) hiss(t, "highpass", 7000, 0.3, 0.32);
        if (i === 1) for (let k = 0; k < v; k++) hiss(t + k * s16 / v, "highpass", 8500, 0.32 - k * 0.04, 0.05);
        if (i === 2) [0, 0.011, 0.023].forEach((o, k) => hiss(t + o, "bandpass", 1300, 1.1, k === 2 ? 0.2 : 0.02));
        if (i === 3) { hiss(t, "highpass", 1800, 0.5, 0.16); thump(t, "triangle", 260, 170, 0.04, 0.6, 0.13); }
        if (i === 4) thump(t, "sine", 170, 46, 0.07, 1, 0.28);
        if (i === 5) {
          if (last808) { last808.gain.cancelScheduledValues(t); last808.gain.setTargetAtTime(0.0001, t, 0.008); }
          const f = BASS[v - 1][1]; last808 = thump(t, "sine", f * 2.2, f, 0.04, 0.62, 1.1, true);
        }
      }
    };
  }

  /** Starts audio on the first tap, as browsers require. */
  function wake() {
    if (!ctx) { if (navigator.audioSession) navigator.audioSession.type = "playback"; ctx = new AudioContext({ latencyHint: "interactive" }); rig = makeRig(ctx); rig.mix(); }
    if (ctx.state !== "running") ctx.resume();
  }

  /** Triggers every filled cell of one step. */
  function fire(r, p, s, t) {
    p.a.forEach((row, i) => row[s] && r.aye(t, i, row[s]));
    p.d.forEach((row, i) => row[s] && r.drum(t, i, row[s]));
  }

  const swingAt = s => (s % 2 ? state.swing / 100 * 15 / state.bpm * 0.5 : 0);

  /** Returns the pattern that follows the given one, honoring Chain. */
  function following(p) {
    if (!state.chain) return state.cur;
    for (let i = 1; i <= 4; i++) if (!isEmpty(state.pats[(p + i) % 4])) return (p + i) % 4;
    return p;
  }

  /** Schedules steps slightly ahead of the clock so timing stays tight. */
  function tick() {
    if (nextTime < ctx.currentTime - 0.2) nextTime = ctx.currentTime + 0.03;
    while (nextTime < ctx.currentTime + 0.12) {
      const t = nextTime + swingAt(step), p = state.pats[playPat];
      fire(rig, p, step, t); queue.push({ t, step, pat: playPat, high: p.a.findIndex(r => r[step]) });
      nextTime += 15 / state.bpm; step = (step + 1) % STEPS;
      if (!step) playPat = following(playPat);
    }
  }

  /** Starts or stops the beat. */
  function toggle() {
    wake(); playing = !playing;
    $("play").setAttribute("aria-pressed", playing); $("playText").textContent = playing ? "Stop" : "Play";
    clearInterval(timer); queue = []; light(-1);
    if (!playing) return;
    step = 0; playPat = state.cur; nextTime = ctx.currentTime + 0.06; tick(); timer = setInterval(tick, 25); requestAnimationFrame(draw);
  }

  /** Moves the playhead highlight to one column. */
  function light(s) {
    if (s === shown) return;
    for (const k of ["a", "d"]) for (const r of cells[k]) { if (shown >= 0) r[shown].classList.remove("now"); if (s >= 0) r[s].classList.add("now"); }
    shown = s;
  }

  /** Keeps the picture in step with what is being heard. */
  function draw() {
    if (!playing) return;
    while (queue.length && queue[0].t <= ctx.currentTime) {
      const q = queue.shift();
      if (state.chain && q.pat !== state.cur) { state.cur = q.pat; paint(); }
      light(q.step); if (q.high >= 0) shout(q.high);
    }
    requestAnimationFrame(draw);
  }

  /** Stretches the big word: high notes go tall, low notes go wide. */
  function shout(row) {
    if (calm.matches) return;
    const n = NOTES[row][1] / 12, sy = 1 + Math.max(-0.35, n * 0.22), sx = 1 - n * 0.14;
    [...$("word").children].forEach((el, i) => el.animate(
      [{ transform: `scale(${sx},${sy}) rotate(${(i - 1) * 5}deg)` }, { transform: "none" }], { duration: 320, delay: i * 22, easing: "cubic-bezier(.16,1,.3,1)" }));
  }

  /** Draws the real waveform of each style as a mask for the grid and buttons. */
  function waves() {
    const d = voice.fwd.getChannelData(0), bars = 22, peaks = [];
    for (let i = 0; i < bars; i++) { let m = 0; for (let j = Math.floor(i * d.length / bars); j < (i + 1) * d.length / bars; j++) m = Math.max(m, Math.abs(d[j] || 0)); peaks.push(m); }
    const top = Math.max(...peaks, 0.01), n = peaks.map(p => Math.max(0.06, p / top));
    const sets = [n, n.map((p, i) => (i < 8 ? p : 0)), n.slice().reverse(), n.map((_, i) => (i % 6 < 4 ? n[(i % 6) * 2 + 2] * (0.5 + Math.floor(i / 6) * 0.16) : 0)), n.map((p, i) => p * (1 - i / 30))];
    sets.forEach((set, s) => {
      const r = set.map((p, i) => (p ? `<rect x="${i * 4}" y="${20 - p * 19 + (s === 4 ? i * 0.5 : 0)}" width="2.6" height="${p * 38 * (s === 4 ? 0.8 : 1)}"/>` : "")).join("");
      document.documentElement.style.setProperty("--w" + (s + 1), `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 87 40" preserveAspectRatio="none">${r}</svg>`)}")`);
    });
  }

  const say = m => { $("status").textContent = m; };
  const snap = () => { undo.push(JSON.stringify(state.pats)); if (undo.length > 60) undo.shift(); $("undo").disabled = false; };

  /** Describes a cell for screen readers and shows its value. */
  function show(kind, r, s) {
    const v = state.pats[state.cur][kind][r][s], el = cells[kind][r][s];
    el.dataset.v = v;
    if (kind === "a") el.style.setProperty("--w", v ? `var(--w${v})` : "none");
    else el.textContent = !v ? "" : r === 5 ? BASS[v - 1][0] : r === 1 && v > 1 ? "x" + v : "";
    const name = kind === "a" ? NOTES[r][0] : DRUMS[r][0], what = !v ? "off" : kind === "a" ? STYLES[v - 1] : el.textContent || "on";
    el.setAttribute("aria-label", `${name}, step ${s + 1}, ${what}`);
  }

  /** Redraws everything that depends on state. */
  function paint() {
    for (const k of ["a", "d"]) cells[k].forEach((row, r) => row.forEach((_, s) => show(k, r, s)));
    [...$("pats").children].forEach((b, i) => b.setAttribute("aria-pressed", i === state.cur));
    $("chain").setAttribute("aria-pressed", state.chain);
    $("bpm").value = state.bpm; $("bpmOut").textContent = state.bpm;
    SLIDERS.forEach(([k, , , , f]) => { $(k).value = state[k]; $(k + "Out").textContent = f(state[k]); });
    $("undo").disabled = !undo.length;
    persist();
  }

  /** Works out what tapping a cell should change it to. */
  function nextValue(kind, r, s) {
    const v = state.pats[state.cur][kind][r][s];
    return kind === "a" ? (v === brush ? 0 : brush) : (v + 1) % (DRUMS[r][1] + 1);
  }

  /** Writes one cell and previews it when the beat is stopped. */
  function put(kind, r, s, v) {
    if (state.pats[state.cur][kind][r][s] === v) return;
    state.pats[state.cur][kind][r][s] = v; show(kind, r, s); persist();
    if (v && !playing) { wake(); if (kind === "a") { rig.aye(ctx.currentTime, r, v); shout(r); } else rig.drum(ctx.currentTime, r, v); }
  }

  /** Plays a pitch by hand, writing it to the grid when recording. */
  function live(r) {
    wake(); rig.aye(ctx.currentTime, r, brush); shout(r);
    if (recording && playing) {
      const back = (nextTime - ctx.currentTime) / (15 / state.bpm), s = ((Math.round(step - back) % STEPS) + STEPS) % STEPS;
      snap(); state.pats[state.cur].a[r][s] = brush; show("a", r, s); persist();
    }
  }

  /** Builds one grid with drag painting and arrow-key movement. */
  function build(host, kind, names) {
    names.forEach((name, r) => {
      const line = document.createElement("div"); line.className = "line"; line.setAttribute("role", "row");
      const b = document.createElement("button"); b.className = "name"; b.textContent = name; b.setAttribute("aria-label", "Hear " + name);
      b.onclick = () => { wake(); if (kind === "a") live(r); else rig.drum(ctx.currentTime, r, 1); };
      line.append(b);
      cells[kind][r] = Array.from({ length: STEPS }, (_, s) => {
        const c = document.createElement("button"); c.className = "cell" + (Math.floor(s / 4) % 2 ? " alt" : "") + (s < 8 ? " first" : "");
        Object.assign(c.dataset, { k: kind, r, s }); c.tabIndex = r || s ? -1 : 0; line.append(c); return c;
      });
      host.append(line);
    });
    const read = el => { const c = el?.closest?.(".cell"); return c && host.contains(c) ? [+c.dataset.r, +c.dataset.s] : null; };
    let drag = null;
    host.addEventListener("pointerdown", e => {
      const at = read(e.target); if (!at || e.button) return;
      drag = { v: nextValue(kind, ...at), at, moved: false };
      if (e.target.hasPointerCapture?.(e.pointerId)) e.target.releasePointerCapture(e.pointerId);
      if (e.pointerType !== "touch") { snap(); drag.moved = true; put(kind, ...at, drag.v); }
    });
    host.addEventListener("pointermove", e => {
      if (!drag) return; const at = read(document.elementFromPoint(e.clientX, e.clientY));
      if (!at || (at[0] === drag.at[0] && at[1] === drag.at[1] && !drag.moved)) return;
      if (!drag.moved) { snap(); drag.moved = true; put(kind, ...drag.at, drag.v); }
      if (kind === "a" || at[0] === drag.at[0]) put(kind, ...at, drag.v);
    });
    addEventListener("pointerup", () => { if (drag && !drag.moved) { snap(); put(kind, ...drag.at, drag.v); } drag = null; });
    addEventListener("pointercancel", () => { drag = null; });
    host.addEventListener("keydown", e => {
      const at = read(e.target); if (!at) return;
      const move = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
      if (move) {
        e.preventDefault(); const n = cells[kind][at[0] + move[0]]?.[at[1] + move[1]]; if (!n) return;
        if (!n.offsetParent) setHalf(+n.dataset.s >= 8 ? 1 : 0);
        e.target.tabIndex = -1; n.tabIndex = 0; n.focus();
      } else if (e.key === "Enter") { e.preventDefault(); snap(); put(kind, ...at, nextValue(kind, ...at)); }
    });
  }

  /** Shows the first or second eight steps on narrow screens. */
  function setHalf(h) {
    half = h; document.body.classList.toggle("half0", !h); document.body.classList.toggle("half1", !!h);
    document.querySelectorAll("[data-half]").forEach(b => b.setAttribute("aria-pressed", +b.dataset.half === h));
  }

  /** Writes a fresh beat that stays in key and keeps a backbeat. */
  function surprise() {
    const pick = a => a[Math.floor(Math.random() * a.length)], chance = p => Math.random() < p, p = blank();
    state.bpm = pick([84, 96, 122, 134, 140, 146, 158, 174]); state.speed = pick([70, 100, 114, 130, 170]); state.swing = pick([0, 0, 10, 25]); state.space = pick([15, 30, 45, 70]); state.echo = pick([0, 20, 35, 50]);
    [...pick(["1000001000100000", "1001000000100100", "1000000100100000", "1000100010001000", "1010000001000010"])].forEach((c, i) => { p.d[4][i] = +c; if (+c && chance(0.85)) p.d[5][i] = i ? pick([1, 1, 2, 3, 4]) : 1; });
    (state.bpm > 120 && chance(0.6) ? [8] : [4, 12]).forEach(i => { p.d[3][i] = 1; if (chance(0.6)) p.d[2][i] = 1; });
    for (let i = 0; i < STEPS; i++) if (i % 2 === 0 || chance(0.2)) p.d[1][i] = chance(0.14) ? pick([2, 3]) : 1;
    if (chance(0.5)) p.d[0][pick([6, 14])] = 1;
    const spots = [0, 2, 3, 4, 6, 7].filter(() => chance(0.5)), home = pick([2, 3, 4, 5]); if (!spots.length) spots.push(0);
    spots.forEach(i => { const r = chance(0.5) ? home : Math.max(0, Math.min(7, home + pick([-2, -1, 1, 2]))), v = pick([1, 1, 2, 2, 3]); p.a[r][i] = v; if (chance(0.75)) p.a[chance(0.7) ? r : home][i + 8] = v; });
    if (chance(0.6)) p.a[pick([0, 1, 2])][14] = 4;
    if (chance(0.4)) p.a[7][pick([0, 8])] = 5;
    return p;
  }

  /** Encodes an audio buffer as a 16-bit stereo WAV file. */
  function wav(b) {
    const n = b.length, v = new DataView(new ArrayBuffer(44 + n * 4)), w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    w(0, "RIFF"); v.setUint32(4, 36 + n * 4, true); w(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true);
    v.setUint32(24, b.sampleRate, true); v.setUint32(28, b.sampleRate * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, n * 4, true);
    const ch = [b.getChannelData(0), b.getChannelData(1)];
    for (let i = 0; i < n; i++) for (let c = 0; c < 2; c++) v.setInt16(44 + i * 4 + c * 2, Math.max(-1, Math.min(1, ch[c][i])) * 32767, true);
    return new Blob([v], { type: "audio/wav" });
  }

  /** Renders four passes of the beat, plus the tail, faster than real time. */
  async function render() {
    let order = state.chain ? [0, 1, 2, 3].filter(i => !isEmpty(state.pats[i])) : [state.cur];
    if (!order.length) order = [state.cur];
    if (isEmpty(state.pats[order[0]])) throw new Error("This pattern is empty. Add some hits, then save.");
    order = [...order, ...order, ...order, ...order];
    const s16 = 15 / state.bpm, off = new OfflineAudioContext(2, Math.ceil((order.length * STEPS * s16 + 2.5) * 44100), 44100), r = makeRig(off); r.mix();
    order.forEach((p, i) => { for (let s = 0; s < STEPS; s++) fire(r, state.pats[p], s, 0.01 + (i * STEPS + s) * s16 + swingAt(s)); });
    return wav(await off.startRendering());
  }

  /** Replaces the sound with any audio file, trimmed to its loudest moment. */
  async function swap(file) {
    if (!file) return;
    try {
      wake(); const b = await ctx.decodeAudioData(await file.arrayBuffer()), d = b.getChannelData(0), sr = b.sampleRate;
      let top = 0; for (const x of d) top = Math.max(top, Math.abs(x));
      if (!top) throw new Error("silent");
      let i = 0; while (Math.abs(d[i]) < top * 0.08) i++;
      const cut = d.slice(Math.max(0, i - 200), i + Math.round(sr * 1.2)).map(x => x / top * 0.9), f = Math.min(800, cut.length);
      for (let k = 0; k < f; k++) cut[cut.length - 1 - k] *= k / f;
      raw = { data: cut, rate: sr }; shapeVoice(); waves(); paint(); $("reset").hidden = false; rig.aye(ctx.currentTime, 5, 1);
      say(`Now playing ${file.name}. It lasts until you reload.`);
    } catch { say(`Could not read ${file.name}. Try a WAV, MP3 or M4A file with sound in it.`); }
  }

  /** Reads the built-in 16-bit mono WAV. */
  function builtIn() {
    const s = atob(window.AYE_WAV), u = Uint8Array.from(s, c => c.charCodeAt(0)), v = new DataView(u.buffer);
    let o = 12; while (String.fromCharCode(...u.slice(o, o + 4)) !== "data") o += 8 + v.getUint32(o + 4, true);
    const n = v.getUint32(o + 4, true) >> 1, d = new Float32Array(Math.min(n, (u.length - o - 8) >> 1));
    for (let i = 0; i < d.length; i++) d[i] = v.getInt16(o + 8 + i * 2, true) / 32768;
    return { data: d, rate: v.getUint32(24, true) };
  }

  /** Adds a button to a group. */
  function button(host, text, fn) { const b = document.createElement("button"); b.textContent = text; b.onclick = fn; $(host).append(b); return b; }

  /** Sets the tempo within range. */
  function tempo(v) { state.bpm = Math.round(Math.max(60, Math.min(220, v))); if (rig) rig.mix(); paint(); }

  /** Chooses which aye style gets placed next. */
  function setBrush(n) { brush = n; [...$("brushes").children].forEach((b, i) => { b.setAttribute("aria-checked", i + 1 === n); }); }

  /** Connects every control. */
  function wire() {
    ["A", "B", "C", "D"].forEach((n, i) => button("pats", n, () => { state.cur = i; if (!state.chain) playPat = i; paint(); }));
    STYLES.forEach((n, i) => { const b = button("brushes", n, () => { setBrush(i + 1); wake(); rig.aye(ctx.currentTime, 5, i + 1); shout(5); }), w = document.createElement("i"); w.style.setProperty("--w", `var(--w${i + 1})`); b.prepend(w); b.setAttribute("role", "radio"); });
    PRESETS.forEach(([n, set, p]) => button("presets", n, () => { snap(); Object.assign(state, set); state.pats[state.cur] = structuredClone(p); shapeVoice(); waves(); if (rig) rig.mix(); paint(); if (!playing) toggle(); }));
    SLIDERS.forEach(([k, n, lo, hi, f]) => {
      const l = document.createElement("label"); l.innerHTML = `<span>${n}</span><output id="${k}Out"></output><input id="${k}" type="range" min="${lo}" max="${hi}">`; $("sliders").append(l);
      $(k).oninput = e => { state[k] = +e.target.value; $(k + "Out").textContent = f(state[k]); if (k === "speed") { shapeVoice(); waves(); } if (rig) rig.mix(); persist(); };
    });
    $("word").onclick = () => live(5); $("play").onclick = toggle;
    $("rec").onclick = () => { recording = !recording; $("rec").setAttribute("aria-pressed", recording); say(recording ? "Recording. Play A to K while the beat runs and each hit lands on the grid." : "Recording off."); };
    $("bpm").oninput = e => tempo(+e.target.value); $("half").onclick = () => tempo(state.bpm / 2); $("dbl").onclick = () => tempo(state.bpm * 2);
    let taps = []; $("tap").onclick = () => { const t = performance.now(); if (t - taps.at(-1) > 1500) taps = []; taps.push(t); taps = taps.slice(-5); if (taps.length > 1) tempo(60000 * (taps.length - 1) / (t - taps[0])); };
    $("chain").onclick = () => { state.chain = !state.chain; paint(); };
    $("copy").onclick = () => { snap(); const to = (state.cur + 1) % 4; state.pats[to] = structuredClone(state.pats[state.cur]); state.cur = to; if (!state.chain) playPat = to; paint(); say(`Copied to ${"ABCD"[to]}. Undo brings the old one back.`); };
    $("clear").onclick = () => { snap(); state.pats[state.cur] = blank(); paint(); say(`Cleared ${"ABCD"[state.cur]}. Undo brings it back.`); };
    $("undo").onclick = () => { if (undo.length) { state.pats = JSON.parse(undo.pop()); paint(); } };
    $("surprise").onclick = () => { snap(); state.pats[state.cur] = surprise(); shapeVoice(); waves(); if (rig) rig.mix(); paint(); if (!playing) toggle(); };
    $("file").onchange = e => { swap(e.target.files[0]); e.target.value = ""; };
    $("reset").onclick = () => { raw = home; shapeVoice(); waves(); paint(); $("reset").hidden = true; say("The aye is back."); };
    $("save").onclick = async () => {
      $("save").disabled = true; say("Rendering the beat.");
      try { const u = URL.createObjectURL(await render()), a = document.createElement("a"); a.href = u; a.download = `aye-${state.bpm}bpm.wav`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 10000); say(`Saved aye-${state.bpm}bpm.wav, four times through.`); }
      catch (e) { say(e.message); }
      $("save").disabled = false;
    };
    document.querySelectorAll("[data-half]").forEach(b => { b.onclick = () => setHalf(+b.dataset.half); });
    addEventListener("dragover", e => { e.preventDefault(); document.body.classList.add("drop"); });
    addEventListener("dragleave", e => { if (!e.relatedTarget) document.body.classList.remove("drop"); });
    addEventListener("drop", e => { e.preventDefault(); document.body.classList.remove("drop"); swap(e.dataTransfer.files[0]); });
    addEventListener("keydown", e => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") { e.preventDefault(); $("undo").click(); return; }
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      if (e.code === "Space") { e.preventDefault(); toggle(); return; }
      const r = "kjhgfdsa".indexOf(e.key.toLowerCase()); if (r >= 0) live(r);
      if (e.key >= "1" && e.key <= "5") setBrush(+e.key);
    });
    addEventListener("keyup", e => { if (e.code === "Space") e.preventDefault(); });
  }

  home = raw = builtIn();
  build($("ayes"), "a", NOTES.map(n => n[0])); build($("drums"), "d", DRUMS.map(d => d[0])); wire();
  if (!restore()) { Object.assign(state, PRESETS[0][1]); PRESETS.forEach((p, i) => { state.pats[i] = structuredClone(p[2]); }); }
  shapeVoice(); waves(); setBrush(1); setHalf(0); paint();
  window.ayeMachine = { render, state, stretch, raw: () => raw };
})();
