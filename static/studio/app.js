"use strict";

const COLORS = ["#6ea8fe", "#f2a65a", "#5fc48a", "#e07fa4", "#b39cf2", "#d9c35a", "#5ec4c7", "#e38b6a"]; // song identity only
const STORE = "mashup-project-v2";
const TYPE_NAMES = { fade: "crossfade", blend: "blend", filter: "filter sweep", echo: "echo out", cut: "cut" };
const $ = (sel, root = document) => root.querySelector(sel);

const state = {
  rows: [],
  transitions: [],
  settings: { tempo_match: false, target_bpm: "", max_stretch: "0.08", snap: "bar", intro_bars: "0",
    outro: "fade", outro_bars: "4", loudness: "-14" },
  songs: {}, // video id -> {meta, analysis}
  loading: {}, // video id -> {progress, message, error}
  plan: null,
  planError: null,
  render: null, // {files, duration, key}
  rendering: null, // {progress, message}
  renderError: null,
};

let uid = 0;

// ------------------------------------------------------------------ utils

function videoId(url) {
  const s = (url || "").trim();
  const m = s.match(/(?:v=|\/shorts\/|youtu\.be\/|\/embed\/|\/live\/)([A-Za-z0-9_-]{11})/) || s.match(/^([A-Za-z0-9_-]{11})$/);
  return m ? m[1] : null;
}

function fmt(t, decimals = 2) {
  if (t == null || isNaN(t)) return "";
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  const ss = decimals ? s.toFixed(decimals).padStart(3 + decimals, "0") : String(Math.floor(s)).padStart(2, "0");
  return `${m}:${ss}`;
}

function parseTime(v) {
  if (v == null || String(v).trim() === "") return null;
  let t = 0;
  for (const p of String(v).trim().split(":")) {
    const x = Number(p);
    if (p === "" || isNaN(x)) return null;
    t = t * 60 + x;
  }
  return t;
}

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

let toastTimer = null;
function toast(msg) {
  document.querySelectorAll(".toast").forEach((t) => t.remove());
  const t = el("div", "toast", msg);
  t.setAttribute("role", "alert");
  document.body.appendChild(t);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.remove(), 6000);
}

async function api(path, body) {
  const res = await fetch(path, {
    method: body === undefined ? "GET" : "POST",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.detail || `Request failed (${res.status})`);
  return data;
}

async function waitJob(id, onProgress) {
  for (;;) {
    const job = await api(`/api/jobs/${id}`);
    if (onProgress) onProgress(job);
    if (job.status === "done") return job.result;
    if (job.status === "error") throw new Error(job.error);
    await new Promise((r) => setTimeout(r, 400));
  }
}

// ------------------------------------------------------------------ persistence

function newRow() {
  return { key: ++uid, url: "", start: "", end: "", pitch: 0, tempo_mult: "", bar_phase: "", keep_tempo: false };
}

function save() {
  const rows = state.rows.map(({ key, ...r }) => r);
  localStorage.setItem(STORE, JSON.stringify({ rows, transitions: state.transitions, settings: state.settings }));
}

function load() {
  try {
    const d = JSON.parse(localStorage.getItem(STORE) || "null");
    if (d) {
      state.rows = (d.rows || []).map((r) => ({ ...newRow(), ...r, key: ++uid }));
      state.transitions = d.transitions || [];
      Object.assign(state.settings, d.settings || {});
    }
  } catch (e) { /* unreadable storage: start fresh */ }
  if (!state.rows.length) state.rows = [newRow(), newRow()];
  syncTransitions();
}

function syncTransitions() {
  const need = Math.max(0, state.rows.length - 1);
  while (state.transitions.length < need) state.transitions.push({ type: "auto", bars: 2, riser: false });
  state.transitions.length = need;
}

// ------------------------------------------------------------------ songs: download + analysis

function songFor(row) {
  const id = videoId(row.url);
  return id ? state.songs[id] : null;
}

async function ensureSong(id) {
  if (!id || state.songs[id] || (state.loading[id] && !state.loading[id].error)) return;
  state.loading[id] = { progress: 0, message: "Starting download" };
  updateView();
  try {
    const { job } = await api("/api/analyze", { urls: [id] });
    const result = await waitJob(job, (j) => {
      state.loading[id] = { progress: j.progress, message: j.message.replace(/ song 1\/1/, "") };
      updateView();
    });
    Object.assign(state.songs, result.songs);
    delete state.loading[id];
  } catch (e) {
    state.loading[id] = { error: e.message };
  }
  updateView();
  schedulePlan();
}

// ------------------------------------------------------------------ plan

function buildProject() {
  const st = state.settings;
  return {
    songs: state.rows.map((r) => ({
      id: videoId(r.url), start: r.start, end: r.end, pitch: Number(r.pitch) || 0,
      tempo_mult: r.tempo_mult ? Number(r.tempo_mult) : null,
      bar_phase: r.bar_phase === "" ? null : Number(r.bar_phase),
      keep_tempo: !!r.keep_tempo,
    })),
    transitions: state.transitions.map((t) => ({ type: t.type, bars: Number(t.bars), riser: !!t.riser })),
    settings: {
      tempo_match: !!st.tempo_match,
      target_bpm: st.tempo_match && st.target_bpm ? Number(st.target_bpm) : null,
      max_stretch: Number(st.max_stretch),
      snap: st.snap,
      intro_bars: Number(st.intro_bars),
      outro: st.outro,
      outro_bars: Number(st.outro_bars),
      loudness: Number(st.loudness),
    },
  };
}

const projectKey = () => JSON.stringify(buildProject());

let planTimer = null;
function schedulePlan() {
  save();
  clearTimeout(planTimer);
  planTimer = setTimeout(refreshPlan, 250);
}

async function refreshPlan() {
  state.plan = null;
  state.planError = null;
  const rows = state.rows;
  const missingLink = rows.findIndex((r) => !videoId(r.url));
  const notReady = rows.some((r) => !songFor(r));
  const missingTime = rows.findIndex((r) => parseTime(r.start) == null || parseTime(r.end) == null);
  if (missingLink >= 0 || notReady) {
    updateView();
    return;
  }
  if (missingTime >= 0) {
    state.planError = `Song ${missingTime + 1} needs a start and an end time.`;
    updateView();
    return;
  }
  try {
    state.plan = await api("/api/plan", { project: buildProject() });
  } catch (e) {
    state.planError = e.message;
  }
  updateView();
}

// ------------------------------------------------------------------ build DOM (on structure change only)

function renderList() {
  const root = $("#songs");
  root.innerHTML = "";
  state.rows.forEach((row, i) => {
    root.appendChild(songCard(row, i));
    if (i < state.rows.length - 1) root.appendChild(transCard(i));
  });
  updateView();
}

function songCard(row, i) {
  const node = $("#tpl-song").content.firstElementChild.cloneNode(true);
  node.dataset.index = i;
  const num = $(".song-num", node);
  num.textContent = i + 1;
  num.style.setProperty("--c", COLORS[i % COLORS.length]);

  const url = $(".in-url", node), start = $(".in-start", node), end = $(".in-end", node);
  url.value = row.url; start.value = row.start; end.value = row.end;
  const urlId = `url-${row.key}`;
  url.id = urlId;
  url.addEventListener("input", () => {
    row.url = url.value;
    url.classList.toggle("invalid", !!url.value.trim() && !videoId(url.value));
    ensureSong(videoId(url.value));
    schedulePlan();
    updateView();
  });
  for (const [input, keyName] of [[start, "start"], [end, "end"]]) {
    input.addEventListener("input", () => {
      row[keyName] = input.value;
      input.classList.toggle("invalid", !!input.value.trim() && parseTime(input.value) == null);
      schedulePlan();
      redrawWave(i);
    });
  }

  $(".act-up", node).disabled = i === 0;
  $(".act-down", node).disabled = i === state.rows.length - 1;
  $(".act-up", node).onclick = () => move(i, -1);
  $(".act-down", node).onclick = () => move(i, 1);
  $(".act-remove", node).onclick = () => removeRow(i);

  const pitch = $(".in-pitch", node);
  for (let s = -6; s <= 6; s++) {
    const o = el("option", null, s === 0 ? "None" : `${s > 0 ? "+" : "−"}${Math.abs(s)} semitone${Math.abs(s) > 1 ? "s" : ""}`);
    o.value = s;
    pitch.appendChild(o);
  }
  pitch.value = row.pitch || 0;
  pitch.onchange = () => { row.pitch = Number(pitch.value); schedulePlan(); };
  const mult = $(".in-mult", node);
  mult.value = row.tempo_mult || "";
  mult.onchange = () => { row.tempo_mult = mult.value; schedulePlan(); };
  const phase = $(".in-phase", node);
  phase.value = row.bar_phase === "" || row.bar_phase == null ? "" : String(row.bar_phase);
  phase.onchange = () => { row.bar_phase = phase.value; schedulePlan(); };
  const keep = $(".in-keep", node);
  keep.checked = !!row.keep_tempo;
  keep.onchange = () => { row.keep_tempo = keep.checked; schedulePlan(); };

  $(".act-play", node).onclick = () => toggleSection(i);
  bindWave($(".wave", node), i);
  return node;
}

function transCard(i) {
  const node = $("#tpl-trans").content.firstElementChild.cloneNode(true);
  node.dataset.index = i;
  const t = state.transitions[i];
  const type = $(".in-type", node), bars = $(".in-bars", node), riser = $(".in-riser", node);
  type.value = t.type;
  bars.value = String(t.bars);
  riser.checked = !!t.riser;
  type.onchange = () => { t.type = type.value; schedulePlan(); };
  bars.onchange = () => { t.bars = Number(bars.value); schedulePlan(); };
  riser.onchange = () => { t.riser = riser.checked; schedulePlan(); };
  $(".act-preview", node).onclick = () => togglePreview(i, node);
  return node;
}

function move(i, d) {
  const j = i + d;
  if (j < 0 || j >= state.rows.length) return;
  [state.rows[i], state.rows[j]] = [state.rows[j], state.rows[i]];
  stopAll();
  renderList();
  schedulePlan();
}

function removeRow(i) {
  state.rows.splice(i, 1);
  state.transitions.splice(Math.min(i, state.transitions.length - 1), 1);
  if (!state.rows.length) state.rows.push(newRow());
  syncTransitions();
  stopAll();
  renderList();
  schedulePlan();
}

// ------------------------------------------------------------------ update view (no DOM rebuild)

function updateView() {
  const plan = state.plan;
  document.querySelectorAll(".song").forEach((node) => updateSong(node, plan));
  document.querySelectorAll(".trans").forEach((node) => updateTrans(node, plan));

  const notice = $("#notice");
  notice.hidden = !state.planError;
  notice.textContent = state.planError || "";

  const match = !!state.settings.tempo_match;
  $("#s-target").disabled = !match;
  $("#s-stretch").disabled = !match;
  $("#s-target").placeholder = plan && match ? `auto (${plan.target_bpm.toFixed(1)})` : "auto";

  updateMixbar();
}

function updateSong(node, plan) {
  const i = Number(node.dataset.index);
  const row = state.rows[i];
  const id = videoId(row.url);
  const song = songFor(row);
  const load = id ? state.loading[id] : null;
  const sp = plan ? plan.songs[i] : null;

  const title = $(".song-title", node);
  title.innerHTML = "";
  if (song) {
    const a = el("a", null, song.meta.title);
    a.href = song.meta.url; a.target = "_blank"; a.rel = "noopener";
    title.appendChild(a);
  } else if (load && load.error) {
    const s = el("span", "status error", `Couldn't load this song. ${load.error}`);
    const retry = el("button", "btn btn-small", "Try again");
    retry.onclick = () => { delete state.loading[id]; ensureSong(id); };
    s.appendChild(retry);
    title.appendChild(s);
  } else if (load) {
    title.appendChild(el("span", "status", `${load.message}… ${Math.round(load.progress * 100)}%`));
  } else if (row.url.trim() && !id) {
    title.appendChild(el("span", "status error", "Not a YouTube link. Paste a youtube.com or youtu.be link."));
  }

  const body = $(".song-body", node);
  body.hidden = !song;
  if (!song) return;
  const an = song.analysis;

  const tempo = $(".f-tempo", node);
  tempo.classList.remove("warn");
  if (sp && sp.matched && Math.abs(sp.rate - 1) > 0.001) {
    tempo.textContent = `${(an.bpm * sp.mult).toFixed(1)} → ${sp.effective_bpm.toFixed(1)} BPM`;
  } else {
    tempo.textContent = `${an.bpm.toFixed(1)} BPM`;
    if (sp && sp.warnings.some((w) => w.includes("too far"))) tempo.classList.add("warn");
  }
  $(".f-key", node).textContent = sp ? `${sp.key} (${sp.camelot})` : `${an.key.name} (${an.key.camelot})`;
  $(".f-section", node).textContent = sp ? `${fmt(sp.start)}–${fmt(sp.end)}` : "";
  $(".f-mix", node).textContent = sp ? `${fmt(sp.out_on, 0)}–${fmt(sp.out_off, 0)}` : "";
  const notes = [...(sp ? sp.warnings : [])];
  if (an.beat_quality < 0.5) notes.push("The beat grid is unsure for this song, so cuts may land off the bar.");
  $(".song-note", node).textContent = notes.join(" ");
  $(".act-play", node).disabled = !(sp || (parseTime(row.start) != null));
  redrawWave(i);
}

function updateTrans(node, plan) {
  const i = Number(node.dataset.index);
  const tp = plan ? plan.transitions[i] : null;
  const type = $(".in-type", node);
  type.options[0].textContent = tp && tp.requested === "auto" ? `Auto (${TYPE_NAMES[tp.type]})` : "Auto";
  const preview = $(".act-preview", node);
  if (previewState.index !== i) preview.disabled = !tp;

  const note = $(".trans-note", node);
  note.innerHTML = "";
  if (!tp) return;
  const parts = [...tp.warnings];
  if (tp.type !== "fade" && tp.type !== "cut" && !tp.key_ok) parts.push(`Keys clash (${tp.key_from} and ${tp.key_to}).`);
  if (parts.length) note.appendChild(document.createTextNode(parts.join(" ")));
  if (tp.type !== "fade" && tp.type !== "cut" && !tp.key_ok && tp.suggested_pitch) {
    const s = tp.suggested_pitch;
    const b = el("button", "btn btn-small", `Shift song ${i + 2} by ${s > 0 ? "+" : "−"}${Math.abs(s)}`);
    b.onclick = () => { state.rows[i + 1].pitch = s; renderList(); schedulePlan(); };
    note.appendChild(b);
  }
}

// ------------------------------------------------------------------ waveform

function waveGeometry(canvas, i) {
  const song = songFor(state.rows[i]);
  const W = canvas.clientWidth || 600;
  return { W, dur: song ? song.analysis.duration : 1 };
}

function redrawWave(i) {
  const node = document.querySelector(`.song[data-index="${i}"]`);
  if (!node) return;
  const canvas = $(".wave", node);
  const row = state.rows[i];
  const song = songFor(row);
  if (!song || canvas.offsetParent === null) return;
  const an = song.analysis;
  const sp = state.plan ? state.plan.songs[i] : null;
  const dpr = window.devicePixelRatio || 1;
  const W = canvas.clientWidth, H = canvas.clientHeight;
  canvas.width = W * dpr; canvas.height = H * dpr;
  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);
  const dur = an.duration;
  const x = (t) => (t / dur) * W;
  const color = COLORS[i % COLORS.length];
  const s0 = parseTime(row.start), s1 = parseTime(row.end);
  const secA = sp ? sp.start : s0, secB = sp ? sp.end : s1;

  // section shading
  if (secA != null && secB != null && secB > secA) {
    ctx.fillStyle = color + "26";
    ctx.fillRect(x(secA), 0, x(secB) - x(secA), H);
  }
  // bar lines
  const phase = sp ? sp.bar_phase : an.downbeat_phase;
  ctx.fillStyle = "rgba(255,255,255,0.06)";
  for (let k = phase; k < an.beats.length; k += 4) ctx.fillRect(Math.round(x(an.beats[k])), 0, 1, H);
  // peaks
  const peaks = an.peaks, pps = an.peaks_per_second, mid = H / 2;
  for (let px = 0; px < W; px++) {
    const a = Math.floor((px / W) * dur * pps), b = Math.max(a + 1, Math.floor(((px + 1) / W) * dur * pps));
    let m = 0;
    for (let k = a; k < b && k < peaks.length; k++) if (peaks[k] > m) m = peaks[k];
    const inside = secA != null && secB != null && px >= x(secA) && px <= x(secB);
    ctx.fillStyle = inside ? color : "#4a4c53";
    const h = Math.max(1, m * (H - 8));
    ctx.fillRect(px, mid - h / 2, 1, h);
  }
  // handles at the typed start/end
  for (const t of [s0, s1]) {
    if (t == null) continue;
    ctx.fillStyle = "#ececee";
    ctx.fillRect(Math.round(x(t)) - 1, 0, 2, H);
    ctx.fillRect(Math.round(x(t)) - 4, 0, 8, 6);
  }
  // playhead
  if (sectionPlayer.index === i && !sourceAudio.paused) {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(Math.round(x(sourceAudio.currentTime)), 0, 1, H);
  }
}

function bindWave(canvas, i) {
  let drag = null;
  const timeAt = (ev) => {
    const r = canvas.getBoundingClientRect();
    const { dur } = waveGeometry(canvas, i);
    return Math.min(dur, Math.max(0, ((ev.clientX - r.left) / r.width) * dur));
  };
  const handleNear = (ev) => {
    const row = state.rows[i];
    const r = canvas.getBoundingClientRect();
    const { dur } = waveGeometry(canvas, i);
    const px = ev.clientX - r.left;
    let best = null, bestD = 8;
    for (const k of ["start", "end"]) {
      const t = parseTime(row[k]);
      if (t == null) continue;
      const d = Math.abs((t / dur) * r.width - px);
      if (d <= bestD) { best = k; bestD = d; }
    }
    return best;
  };
  canvas.addEventListener("pointermove", (ev) => {
    if (drag) {
      const row = state.rows[i];
      row[drag] = fmt(timeAt(ev), 1);
      const node = canvas.closest(".song");
      $(drag === "start" ? ".in-start" : ".in-end", node).value = row[drag];
      redrawWave(i);
      return;
    }
    canvas.style.cursor = handleNear(ev) ? "ew-resize" : "pointer";
  });
  canvas.addEventListener("pointerdown", (ev) => {
    const h = handleNear(ev);
    if (h) {
      drag = h;
      canvas.setPointerCapture(ev.pointerId);
      ev.preventDefault();
    }
  });
  const end = (ev) => {
    if (drag) {
      drag = null;
      schedulePlan();
      return;
    }
    if (ev.type === "pointerup") playSource(i, timeAt(ev), null);
  };
  canvas.addEventListener("pointerup", end);
  canvas.addEventListener("pointercancel", () => { drag = null; });
}

// ------------------------------------------------------------------ audio: one thing plays at a time

const sourceAudio = new Audio();
const previewAudio = new Audio();
const mixAudio = new Audio();
const sectionPlayer = { index: -1, stopAt: null };
const previewState = { index: -1, busy: false };

function stopAll(except) {
  for (const a of [sourceAudio, previewAudio, mixAudio]) if (a !== except) a.pause();
}

function playSource(i, t, stopAt) {
  const id = videoId(state.rows[i].url);
  if (!id) return;
  stopAll(sourceAudio);
  const src = `/api/audio/${id}`;
  if (!sourceAudio.src.endsWith(src)) sourceAudio.src = src;
  sectionPlayer.index = i;
  sectionPlayer.stopAt = stopAt;
  const go = () => { sourceAudio.currentTime = t; sourceAudio.play(); };
  if (sourceAudio.readyState >= 1) go(); else sourceAudio.addEventListener("loadedmetadata", go, { once: true });
}

function toggleSection(i) {
  if (sectionPlayer.index === i && !sourceAudio.paused) { sourceAudio.pause(); return; }
  const sp = state.plan ? state.plan.songs[i] : null;
  const row = state.rows[i];
  playSource(i, sp ? sp.start : parseTime(row.start) || 0, sp ? sp.end : parseTime(row.end));
}

async function togglePreview(i, node) {
  const btn = $(".act-preview", node);
  if (previewState.index === i && !previewAudio.paused) { previewAudio.pause(); return; }
  if (previewState.busy) return;
  previewState.busy = true;
  previewState.index = i;
  btn.disabled = true;
  try {
    const { job } = await api("/api/preview", { project: buildProject(), index: i });
    const res = await waitJob(job, (j) => { btn.textContent = `Preparing ${Math.round(j.progress * 100)}%`; });
    stopAll(previewAudio);
    previewAudio.src = `/output/${res.files.wav}?t=${Date.now()}`;
    await previewAudio.play();
  } catch (e) {
    toast(e.message);
    previewState.index = -1;
  } finally {
    previewState.busy = false;
    btn.disabled = false;
    btn.textContent = "Preview";
  }
}

function tick() {
  if (sectionPlayer.index >= 0 && !sourceAudio.paused) {
    if (sectionPlayer.stopAt != null && sourceAudio.currentTime >= sectionPlayer.stopAt) sourceAudio.pause();
    redrawWave(sectionPlayer.index);
  }
  document.querySelectorAll(".song").forEach((node) => {
    const i = Number(node.dataset.index);
    $(".act-play", node).textContent = sectionPlayer.index === i && !sourceAudio.paused ? "Pause" : "Play section";
  });
  document.querySelectorAll(".trans").forEach((node) => {
    const i = Number(node.dataset.index);
    const btn = $(".act-preview", node);
    if (!previewState.busy || previewState.index !== i) {
      btn.textContent = previewState.index === i && !previewAudio.paused ? "Stop" : "Preview";
    }
  });
  updatePlayhead();
  requestAnimationFrame(tick);
}

// ------------------------------------------------------------------ mix bar

function renderIsCurrent() {
  return state.render && state.render.key === projectKey();
}

function updateMixbar() {
  const plan = state.plan;
  const ov = $("#overview");
  ov.innerHTML = "";
  ov.classList.toggle("seekable", !!renderIsCurrent());
  if (!plan) {
    ov.appendChild(el("div", "ov-empty", "Add songs with start and end times to see the mix"));
  } else {
    const W = ov.clientWidth || 800;
    const sx = (t) => (t / plan.duration) * W;
    plan.songs.forEach((s, i) => {
      const top = i % 2 ? 20 : 2;
      const color = COLORS[i % COLORS.length];
      const audibleFrom = s.out_start;
      const audibleTo = s.out_start + (s.in_end - s.in_start) / s.rate;
      const fade = el("div", "ov-fade");
      Object.assign(fade.style, { left: `${sx(audibleFrom)}px`, width: `${Math.max(1, sx(audibleTo) - sx(audibleFrom))}px`, top: `${top}px`, background: color });
      ov.appendChild(fade);
      const b = el("div", "ov-block", `${i + 1}  ${state.songs[s.id]?.meta.title || ""}`);
      Object.assign(b.style, { left: `${sx(s.out_on)}px`, width: `${Math.max(2, sx(s.out_off) - sx(s.out_on))}px`, top: `${top}px`, background: color });
      b.title = `${fmt(s.out_on, 0)}–${fmt(s.out_off, 0)}`;
      ov.appendChild(b);
    });
    plan.transitions.forEach((t) => {
      const l = el("div", "ov-switch");
      l.style.left = `${sx(t.switch)}px`;
      ov.appendChild(l);
    });
    ov.appendChild(el("div", "ov-head"));
  }

  const ready = !!plan && !state.rendering;
  $("#btn-render").disabled = !ready;
  $("#btn-render").textContent = state.render && !renderIsCurrent() ? "Render again" : "Render mix";
  $("#btn-play-mix").disabled = !renderIsCurrent();
  for (const [id, k] of [["#dl-mp3", "mp3"], ["#dl-wav", "wav"]]) {
    const a = $(id);
    a.hidden = !renderIsCurrent();
    if (state.render) { a.href = `/output/${state.render.files[k]}`; a.download = state.render.files[k]; }
  }

  const ms = $("#mix-state");
  ms.className = "mix-state";
  if (state.rendering) ms.textContent = `${state.rendering.message}… ${Math.round(state.rendering.progress * 100)}%`;
  else if (state.renderError) { ms.textContent = state.renderError; ms.classList.add("error"); }
  else if (state.render && !renderIsCurrent()) { ms.textContent = "Changed since the last render"; ms.classList.add("warn"); }
  else if (!state.render && plan) ms.textContent = "Not rendered yet";
  else ms.textContent = "";
  updatePlayhead();
}

function updatePlayhead() {
  const plan = state.plan;
  const head = $(".ov-head");
  const time = $("#mix-time");
  const total = state.render ? state.render.duration : plan ? plan.duration : 0;
  const t = renderIsCurrent() ? mixAudio.currentTime || 0 : 0;
  time.textContent = total ? `${fmt(t, 0)} / ${fmt(total, 0)}` : "0:00";
  if (head) {
    head.hidden = !renderIsCurrent();
    head.style.left = `${(t / (total || 1)) * 100}%`;
  }
  $("#btn-play-mix").classList.toggle("playing", !mixAudio.paused);
  $("#btn-play-mix").setAttribute("aria-label", mixAudio.paused ? "Play mix" : "Pause mix");
}

async function renderMix() {
  const key = projectKey();
  state.rendering = { progress: 0, message: "Starting" };
  state.renderError = null;
  stopAll();
  updateMixbar();
  try {
    const { job } = await api("/api/render", { project: buildProject() });
    const res = await waitJob(job, (j) => { state.rendering = { progress: j.progress, message: j.message }; updateMixbar(); });
    state.render = { files: res.files, duration: res.duration, key };
    mixAudio.src = `/output/${res.files.mp3}`;
  } catch (e) {
    state.renderError = e.message;
  } finally {
    state.rendering = null;
    updateMixbar();
  }
}

function seekMix(ev) {
  if (!renderIsCurrent()) return;
  const r = ev.currentTarget.getBoundingClientRect();
  const t = ((ev.clientX - r.left) / r.width) * state.render.duration;
  mixAudio.currentTime = Math.max(0, t);
  if (mixAudio.paused) { stopAll(mixAudio); mixAudio.play(); }
}

// ------------------------------------------------------------------ settings

function bindSettings() {
  const map = { "s-target": "target_bpm", "s-stretch": "max_stretch", "s-snap": "snap", "s-intro": "intro_bars",
    "s-outro": "outro", "s-outro-bars": "outro_bars", "s-loud": "loudness" };
  for (const [id, key] of Object.entries(map)) {
    const input = document.getElementById(id);
    input.value = state.settings[key];
    input.addEventListener(input.tagName === "SELECT" ? "change" : "input", () => {
      state.settings[key] = input.value;
      schedulePlan();
    });
  }
  const match = $("#s-match");
  match.checked = !!state.settings.tempo_match;
  match.onchange = () => { state.settings.tempo_match = match.checked; schedulePlan(); updateView(); };
}

// ------------------------------------------------------------------ boot

function main() {
  load();
  bindSettings();
  renderList();
  $("#btn-add").onclick = () => {
    state.rows.push(newRow());
    syncTransitions();
    save();
    renderList();
    const inputs = document.querySelectorAll(".in-url");
    inputs[inputs.length - 1].focus();
  };
  $("#btn-render").onclick = renderMix;
  $("#btn-play-mix").onclick = () => {
    if (mixAudio.paused) { stopAll(mixAudio); mixAudio.play(); } else mixAudio.pause();
  };
  $("#overview").addEventListener("click", seekMix);
  // two-step confirmation in place, instead of a browser dialog
  let resetTimer = null;
  $("#btn-reset").onclick = (ev) => {
    const b = ev.currentTarget;
    if (!b.classList.contains("confirm")) {
      b.classList.add("confirm");
      b.textContent = "Click again to remove all songs";
      resetTimer = setTimeout(() => { b.classList.remove("confirm"); b.textContent = "Start over"; }, 4000);
      return;
    }
    clearTimeout(resetTimer);
    localStorage.removeItem(STORE);
    location.reload();
  };
  for (const a of [sourceAudio, previewAudio, mixAudio]) {
    a.addEventListener("ended", () => updatePlayhead());
  }
  window.addEventListener("resize", () => { updateView(); });
  requestAnimationFrame(tick);
  for (const r of state.rows) ensureSong(videoId(r.url));
  refreshPlan();
}

main();
