"use strict";

/* Mashup Studio landing page.
   Native scrolling. One requestAnimationFrame loop drives the one scroll moment: the sample
   medley plays as the visitor scrolls through it. Nothing else on the page animates on scroll. */

const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const $ = (sel, root = document) => root.querySelector(sel);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const range = (v, a, b) => clamp((v - a) / (b - a));
const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;

// ------------------------------------------------------------------ menu

const menu = $("#menu");
const toggle = $(".menu-toggle");

function setMenu(open) {
  toggle.setAttribute("aria-expanded", String(open));
  toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
  document.body.classList.toggle("menu-open", open);
  document.documentElement.style.overflow = open ? "hidden" : "";
  if (open) {
    menu.hidden = false;
    requestAnimationFrame(() => menu.classList.add("open"));
    menu.querySelector("a").focus({ preventScroll: true });
  } else {
    menu.classList.remove("open");
    setTimeout(() => { if (!menu.classList.contains("open")) menu.hidden = true; }, 200);
  }
}
toggle.addEventListener("click", () => setMenu(toggle.getAttribute("aria-expanded") !== "true"));
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !menu.hidden) { setMenu(false); toggle.focus(); }
});
menu.addEventListener("click", (e) => { if (e.target.closest("a")) setMenu(false); });

// ------------------------------------------------------------------ current section in the nav

const navLinks = [...document.querySelectorAll(".nav-links a")];
if ("IntersectionObserver" in window) {
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      for (const a of navLinks) {
        if (a.getAttribute("href") === `#${e.target.id}`) a.setAttribute("aria-current", "true");
        else a.removeAttribute("aria-current");
      }
    }
  }, { rootMargin: "-45% 0px -50% 0px" });
  ["top", "mix", "benefits", "how", "transitions", "faq"].forEach((id) => {
    const s = document.getElementById(id);
    if (s) io.observe(s);
  });
}

// ------------------------------------------------------------------ the scroll moment

(async function medley() {
  const stage = $("#mix");
  if (!stage) return;
  let data;
  try {
    data = await (await fetch("/data/medley.json")).json();
  } catch (e) {
    return; // the caption already describes the first song; nothing else depends on this
  }

  const W = 1200, H = 360, LANES = [100, 260], AMP = 64;
  const n = data.points;
  const xAt = (k) => (k / (n - 1)) * W;
  const svgNS = "http://www.w3.org/2000/svg";
  const dim = $(".w-dim", stage), lit = $(".w-lit", stage), gl = $(".g-lit", stage);
  const labels = $(".mix-labels", stage), switches = $(".mix-switches", stage);
  const gainY = (c, g) => c - 18 - g * (AMP + 4);

  data.songs.forEach((s, i) => {
    const c = LANES[i % 2];
    let a = -1, b = -1;
    s.gain.forEach((g, k) => { if (g > 0) { if (a < 0) a = k; b = k; } });
    if (a < 0) return;
    let top = "", bottom = "", gd = "";
    for (let k = a; k <= b; k++) {
      const x = xAt(k).toFixed(1);
      const h = Math.max(0.6, s.amp[k] * AMP);
      top += `${k === a ? "M" : "L"}${x} ${(c - h).toFixed(1)}`;
      bottom = `L${x} ${(c + h).toFixed(1)}` + bottom;
      gd += `${k === a ? "M" : "L"}${x} ${gainY(c, s.gain[k]).toFixed(1)}`;
    }
    for (const g of [dim, lit]) {
      const p = document.createElementNS(svgNS, "path");
      p.setAttribute("d", `${top}${bottom}Z`);
      g.appendChild(p);
    }
    const gp = document.createElementNS(svgNS, "path");
    gp.setAttribute("d", gd);
    gl.appendChild(gp);

    const lab = document.createElement("span");
    lab.append(String(i + 1));
    const name = document.createElement("span");
    name.className = "lab-name";
    name.textContent = ` ${s.title}`;
    lab.append(name);
    lab.style.left = `${(s.on / data.duration) * 100}%`;
    lab.style.top = `${((c - AMP - 22) / H) * 100}%`;
    labels.appendChild(lab);

    const tr = document.createElement("tr");
    for (const text of [s.title, `${fmt(s.start)} to ${fmt(s.end)}`, `${fmt(s.on)} to ${fmt(s.off)}`]) {
      const td = document.createElement("td");
      td.textContent = text;
      tr.appendChild(td);
    }
    $(".mix-table", stage).appendChild(tr);
  });
  data.transitions.forEach((t) => {
    const l = document.createElement("span");
    l.style.left = `${(t.at / data.duration) * 100}%`;
    switches.appendChild(l);
  });
  $(".total", stage).textContent = fmt(data.duration);

  // The scroll lingers around each change of song and travels through the middle of songs.
  const N = 1000;
  const cum = new Float64Array(N + 1);
  for (let k = 0; k < N; k++) {
    const t = ((k + 0.5) / N) * data.duration;
    let w = 1;
    for (const tr of data.transitions) w += 5 * Math.exp(-(((t - tr.at) / 5) ** 2));
    cum[k + 1] = cum[k] + w;
  }
  for (let k = 0; k <= N; k++) cum[k] /= cum[N];
  const timeAt = (q) => {
    let lo = 0, hi = N;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (cum[mid] < q) lo = mid; else hi = mid; }
    const f = (q - cum[lo]) / Math.max(1e-9, cum[hi] - cum[lo]);
    return ((lo + clamp(f)) / N) * data.duration;
  };

  const describe = (t) => {
    for (let i = 0; i < data.transitions.length; i++) {
      const tr = data.transitions[i];
      if (t >= tr.at - tr.fade_out && t <= tr.at + tr.fade_in / 2) {
        const a = data.songs[i], b = data.songs[i + 1];
        return { key: `t${i}`, bars: i + 2, title: `Crossfade into ${b.title}`,
          body: `${a.title} fades out over ${tr.fade_out.toFixed(1)} seconds as ${b.title} comes up.` };
      }
    }
    let i = data.songs.findIndex((s) => t >= s.on && t < s.off);
    if (i < 0) i = data.songs.length - 1;
    const s = data.songs[i];
    return { key: `s${i}`, bars: i + 1, title: s.title,
      body: `Plays ${fmt(s.start)} to ${fmt(s.end)} of the original at ${Math.round(s.bpm)} BPM.` };
  };

  const clipRect = $(".played-rect", stage);
  const playhead = $(".playhead", stage);
  const rider = $(".rider", stage);
  const clock = $(".clock", stage);
  const title = $(".step-title", stage), body = $(".step-body", stage);
  const bars = [...stage.querySelectorAll(".step-bars li")];
  const map = $(".mixmap", stage);

  // Layout is read on resize only, never inside the frame loop.
  let mw = 0, mh = 0, stageTop = 0, stageLen = 1;
  const measure = () => {
    mw = map.clientWidth;
    mh = map.clientHeight;
    stageTop = stage.getBoundingClientRect().top + window.scrollY;
    stageLen = Math.max(1, stage.offsetHeight - window.innerHeight);
    if (shown >= 0) draw(shown);
  };

  const WINDOW = [0.04, 0.94];
  let shown = -1, currentStep = "";

  function draw(p) {
    const t = timeAt(range(p, ...WINDOW));
    const x = t / data.duration;
    const k = clamp(Math.round(x * (n - 1)), 0, n - 1);
    clipRect.setAttribute("width", String(x * W));
    playhead.style.transform = `translate3d(${x * mw}px, 0, 0)`;
    let best = 0, bi = 0;
    data.songs.forEach((s, i) => { if (s.gain[k] > best) { best = s.gain[k]; bi = i; } });
    rider.style.transform = `translate3d(${x * mw}px, ${(gainY(LANES[bi % 2], best) / H) * mh}px, 0)`;
    clock.textContent = fmt(t);
    const d = describe(t);
    if (d.key !== currentStep) {
      currentStep = d.key;
      title.textContent = d.title;
      body.textContent = d.body;
      bars.forEach((li, i) => li.classList.toggle("on", i < d.bars));
    }
  }

  function frame() {
    const y = window.scrollY;
    const vh = window.innerHeight;
    if (y + vh > stageTop && y < stageTop + stageLen + vh) {
      const target = clamp((y - stageTop) / stageLen);
      // light smoothing on the playhead only; none under reduced motion
      const next = reduced || shown < 0 ? target : shown + (target - shown) * 0.18;
      if (Math.abs(next - shown) > 0.00005) {
        shown = Math.abs(next - target) < 0.0002 ? target : next;
        draw(shown);
      }
    }
    requestAnimationFrame(frame);
  }

  measure();
  new ResizeObserver(measure).observe(document.body);
  draw(0);
  shown = 0;
  requestAnimationFrame(frame);
})();
