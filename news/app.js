// Errorspace — This Week on the Map
// One JSON per week in data/. Two modes:
//   web (default): free drag / pinch / wheel zoom, category tabs, tap a flag to open its card.
//   video (?mode=video): fixed 1920×1080 stage, steps with camera flights — for recording / Remotion.
(async function () {
  const BW = 1920, BH = 1080, NS = "http://www.w3.org/2000/svg"; // base coordinates of the precomputed map
  const params = new URLSearchParams(location.search);
  const MODE = document.body.dataset.mode || (params.get("mode") === "video" ? "video" : "web");
  const LANG = document.body.dataset.lang || "en";
  const ROOT = document.body.dataset.root || ""; // "../" on the English page at /news/global/
  const week = params.get("week") || "2026-12-06_12";
  document.body.classList.add(MODE);
  const UI = {
    en: { series: "THIS WEEK ON THE MAP", all: "All", sources: "Sources: ", photo: (t) => t.source === "Wikimedia Commons" ? `Photo: ${t.user} / Wikimedia Commons (${t.license})` : `Photo: ${t.user} / Pixabay (illustrative)`, stories: (n) => `${n} stories`, more: (c, n) => `More from ${c} · ${n}` },
    ko: { series: "이번 주 세계 지도", all: "전체", sources: "출처: ", photo: (t) => t.source === "Wikimedia Commons" ? `사진: ${t.user} / 위키미디어 커먼즈 (${t.license})` : `사진: ${t.user} / Pixabay (참고 이미지)`, stories: (n) => `${n}건`, more: (c, n) => `${c} 다른 소식 ${n}건` },
  }[LANG];
  if (params.has("clean")) document.body.classList.add("clean");

  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const svgEl = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
  const stage = $("stage"), svg = $("map");

  // ---- stage size ----
  let VW = BW, VH = BH;
  const narrow = () => MODE === "web" && VW < 700;
  function sizeStage() {
    if (MODE === "video") {
      stage.style.transform = `translate(-50%, -50%) scale(${Math.min(innerWidth / BW, innerHeight / BH)})`;
    } else {
      VW = innerWidth; VH = innerHeight;
      stage.style.width = `${VW}px`; stage.style.height = `${VH}px`;
    }
    svg.setAttribute("width", VW); svg.setAttribute("height", VH);
    $("bg").setAttribute("width", VW); $("bg").setAttribute("height", VH);
    document.body.classList.toggle("narrow", narrow());
  }
  sizeStage();

  const [data, world] = await Promise.all([
    fetch(`${ROOT}data/${week}.json`).then((r) => r.json()),
    fetch(ROOT + (LANG === "ko" ? "data/world-paths-ko.json" : "data/world-paths.json")).then((r) => r.json()), // precomputed by video/scripts/news_world.mjs
  ]);
  // standing "big debates" layer: not tied to a week, merged into every week's map
  const issues = await fetch(`${ROOT}data/issues.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (issues) { data.layers.push(issues.layer); data.stories.push(...issues.stories); }
  const stories = data.stories;
  const LAYER = Object.fromEntries(data.layers.map((l) => [l.id, l]));
  const flagUrl = (cc) => `${ROOT}assets/flags/${cc}.svg`;
  // localized story / layer text: Korean fields live under s.ko, English at the top level
  const tx = (s, key) => (LANG === "ko" && s.ko && s.ko[key] != null ? s.ko[key] : s[key]);
  const layerLabel = (l) => (LANG === "ko" && l.label_ko ? l.label_ko : l.label);

  // ---- map (same projection as the precomputed paths) ----
  // Korean page: Pacific-centred (150°E), the way world maps are drawn in Korea; must match world-paths-ko.json
  const CENTRE_LON = LANG === "ko" ? 150 : 0;
  const projection = d3.geoNaturalEarth1().rotate([-CENTRE_LON, 0]).fitExtent([[30, 40], [BW - 30, BH - 40]], { type: "Sphere" });
  const path = d3.geoPath(projection);
  $("sphere").setAttribute("d", path({ type: "Sphere" }));
  $("graticule").setAttribute("d", path(d3.geoGraticule10()));
  const countryEl = new Map();
  for (const f of world) {
    const p = svgEl("path", { d: f.d, class: "country" });
    $("countries").appendChild(p);
    if (f.id) countryEl.set(f.id, p);
  }
  $("weekLabel").textContent = LANG === "ko" && data.label_ko ? data.label_ko : data.label;
  $("series").textContent = UI.series;

  // ---- flag pins ----
  let dragged = false;
  const pins = stories.map((s, i) => {
    const c = LAYER[s.layer].color;
    const g = svgEl("g", { class: "pin" });
    g.innerHTML =
      `<circle class="pulse" r="24" stroke="${c}"></circle>` +
      `<circle class="ring" r="22" stroke="${c}"></circle>` +
      `<image href="${flagUrl(s.flags[0])}" x="-19" y="-19" width="38" height="38" preserveAspectRatio="xMidYMid slice" clip-path="url(#flagClip)"></image>`;
    g.addEventListener("click", () => !dragged && openStory(i));
    $("pins").appendChild(g);
    return { g, p: projection([s.lon, s.lat]), scale: 1 };
  });

  // ---- callouts ----
  const callouts = stories.map((s, i) => {
    const c = el("div", "callout");
    c.style.setProperty("--c", LAYER[s.layer].color);
    const img = el("div", "img");
    if (s.thumb) img.style.backgroundImage = `url(${ROOT}${s.thumb.src})`;
    for (const cc of s.flags.slice(0, 2)) { const f = el("div", "flag"); f.style.backgroundImage = `url(${flagUrl(cc)})`; img.appendChild(f); }
    c.append(img, el("div", "t", tx(s, "short") || tx(s, "headline")), el("div", "p", tx(s, "place")));
    c.onclick = () => openStory(i);
    $("callouts").appendChild(c);
    return c;
  });
  let compact = false; // web: switch to flag+title chips when full cards don't all fit
  const calloutSize = () => (narrow() ? { w: 168, h: 54 } : MODE === "web" ? (compact ? { w: 196, h: 62 } : { w: 200, h: 186 }) : { w: 236, h: 214 });

  // ---- camera ----  screen = s + (p - f) * k
  let cam = { fx: BW / 2, fy: BH / 2, k: 1, sx: VW / 2, sy: VH / 2 };
  const toScreen = (c, p) => [c.sx + (p[0] - c.fx) * c.k, c.sy + (p[1] - c.fy) * c.k];
  function apply(c = cam) {
    const tx = c.sx - c.fx * c.k, ty = c.sy - c.fy * c.k;
    $("world").setAttribute("transform", `translate(${tx},${ty}) scale(${c.k})`);
    for (const pin of pins) pin.g.setAttribute("transform", `translate(${tx + pin.p[0] * c.k},${ty + pin.p[1] * c.k}) scale(${pin.scale})`);
    if (MODE === "web") drawLeaders();
  }

  // ---- callout layout: grid slots, none covering a pin; greedy by leader length, then swaps ----
  let placed = []; // [{i, x, y}]
  function layoutCallouts(idx, c, avoid = []) {
    const { w, h } = calloutSize(), gap = narrow() ? 8 : 18, m = narrow() ? 10 : 30;
    const P = idx.map((i) => toScreen(c, pins[i].p));
    const cols = Math.floor((VW - 2 * m + gap) / (w + gap)), rows = Math.floor((VH - 2 * m + gap) / (h + gap));
    const x0 = (VW - (cols * (w + gap) - gap)) / 2, y0 = m;
    const hit = (x, y, r) => r.x0 < x + w && r.x1 > x && r.y0 < y + h && r.y1 > y;
    const slots = [];
    for (let r = 0; r < rows; r++) for (let col = 0; col < cols; col++) {
      const x = x0 + col * (w + gap), y = y0 + r * (h + gap);
      if (avoid.some((a) => hit(x, y, a))) continue;
      const pm = narrow() ? 16 : 30;
      if (P.some(([px, py]) => px > x - pm && px < x + w + pm && py > y - pm && py < y + h + pm)) continue;
      slots.push([x, y]);
    }
    const anchor = (p, s) => [Math.max(s[0], Math.min(s[0] + w, p[0])), Math.max(s[1], Math.min(s[1] + h, p[1]))];
    const dist = (p, s) => { const q = anchor(p, s); return Math.hypot(q[0] - p[0], q[1] - p[1]); };
    const pairs = [];
    P.forEach((p, j) => slots.forEach((s, k) => pairs.push([dist(p, s), j, k])));
    pairs.sort((a, b) => a[0] - b[0]);
    const pick = new Array(P.length).fill(-1), used = new Set();
    for (const [, j, k] of pairs) if (pick[j] < 0 && !used.has(k)) { pick[j] = k; used.add(k); }
    const live = P.map((_, j) => j).filter((j) => pick[j] >= 0);
    const seg = (j) => [P[j], anchor(P[j], slots[pick[j]])];
    const cross = (a, b) => {
      const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
      return o(a[0], a[1], b[0]) !== o(a[0], a[1], b[1]) && o(b[0], b[1], a[0]) !== o(b[0], b[1], a[1]);
    };
    const cost = () => {
      let t = 0;
      for (const j of live) {
        t += dist(P[j], slots[pick[j]]);
        for (const q of live) if (q > j && cross(seg(j), seg(q))) t += 400;
      }
      return t;
    };
    let best = cost();
    for (let pass = 0; pass < 5; pass++) {
      let improved = false;
      for (const j of live) {
        for (const q of live) {
          if (q === j) continue;
          [pick[j], pick[q]] = [pick[q], pick[j]];
          const t = cost();
          if (t < best - 1) { best = t; improved = true; } else [pick[j], pick[q]] = [pick[q], pick[j]];
        }
        for (let k = 0; k < slots.length; k++) {
          if (pick.includes(k)) continue;
          const old = pick[j]; pick[j] = k;
          const t = cost();
          if (t < best - 1) { best = t; improved = true; } else pick[j] = old;
        }
      }
      if (!improved) break;
    }
    return live.map((j) => ({ i: idx[j], x: slots[pick[j]][0], y: slots[pick[j]][1] }));
  }
  function placeCallouts(list, stagger = 0) {
    placed = list;
    const on = new Set(list.map((o) => o.i));
    callouts.forEach((c, i) => { if (!on.has(i)) c.classList.remove("show"); });
    list.forEach((o, j) => {
      const c = callouts[o.i];
      c.style.left = `${o.x}px`; c.style.top = `${o.y}px`;
      if (stagger) setTimeout(() => placed.includes(o) && c.classList.add("show"), stagger + j * 90);
      else c.classList.add("show");
    });
  }
  function drawLeaders(c = cam) {
    const { w, h } = calloutSize();
    const g = $("leaders");
    g.replaceChildren();
    for (const o of placed) {
      const [px, py] = toScreen(c, pins[o.i].p);
      const qx = Math.max(o.x, Math.min(o.x + w, px)), qy = Math.max(o.y, Math.min(o.y + h, py));
      const color = LAYER[stories[o.i].layer].color;
      g.append(svgEl("line", { x1: px, y1: py, x2: qx, y2: qy, stroke: color }), svgEl("circle", { cx: qx, cy: qy, r: 4, fill: color }));
    }
  }

  // ---- story card ----
  function fillCard(i) {
    const s = stories[i], color = LAYER[s.layer].color;
    for (const c of countryEl.values()) c.classList.remove("lit");
    for (const iso of s.countries) countryEl.get(iso)?.classList.add("lit");
    $("card").style.setProperty("--c", color);
    $("cThumb").src = s.thumb ? ROOT + s.thumb.src : "";
    // photo credit links to the source page (CC licences require attribution with a link)
    const cr = $("cCredit"); cr.textContent = "";
    if (s.thumb) { const a = el("a", null, UI.photo(s.thumb)); a.href = s.thumb.page; a.target = "_blank"; a.rel = "noopener"; cr.appendChild(a); }
    $("cFlags").replaceChildren(...s.flags.map((cc) => Object.assign(el("i"), { style: `background-image:url(${flagUrl(cc)})` })));
    $("cLayer").textContent = layerLabel(LAYER[s.layer]);
    $("cLayer").style.background = color;
    $("cDate").textContent = tx(s, "dates");
    $("cPlace").textContent = tx(s, "place");
    $("cHead").textContent = tx(s, "headline");
    $("cPoints").replaceChildren(...tx(s, "points").map((t) => el("li", null, t)));
    $("cContext").textContent = tx(s, "context") || "";
    if ($("cKo")) $("cKo").textContent = s.ko ? `${s.ko.headline} — ${s.ko.points.join(" ")}` : "";
    $("cSources").replaceChildren(UI.sources,
      ...s.sources.map((src) => Object.assign(el("a", null, src.name), { href: src.url, target: "_blank", rel: "noopener" })));
    $("card").scrollTop = 0;
  }

  let openStory = () => {};

  // =====================================================================================
  // WEB MODE
  // =====================================================================================
  if (MODE === "web") {
    let layer = "all", sel = -1;
    const fitK = () => {
      const k = Math.min(VW / 1880, (VH - 40) / 1010);
      return VW < VH ? k * 1.9 : k; // portrait phones: start wider than the screen, pan to explore
    };
    const home = () => ({ fx: BW / 2, fy: VW < VH ? BH / 2 - 60 : BH / 2, k: fitK(), sx: VW / 2, sy: VH / 2 + (narrow() ? 10 : 20) });
    cam = home();

    const tabs = [{ id: "all", label: UI.all, color: "#F4F6FB" }, ...data.layers];
    for (const t of tabs) {
      const b = el("button", "tab");
      b.dataset.id = t.id;
      b.style.setProperty("--c", t.color);
      const n = t.id === "all" ? stories.length : stories.filter((s) => s.layer === t.id).length;
      b.append(el("i"), el("span", null, layerLabel(t)), el("small", null, String(n)));
      b.onclick = () => setLayer(t.id);
      $("tabs").appendChild(b);
    }

    const avoidRects = () => {
      const r = [{ x0: 0, y0: 0, x1: VW, y1: narrow() ? 100 : 84 }]; // title + tabs strip
      if (!narrow()) r.push({ x0: 0, y0: 0, x1: 340, y1: 140 }); // brand
      r.push({ x0: 0, y0: VH - 16, x1: VW, y1: VH }); // bottom edge
      r.push(narrow() ? { x0: VW - 60, y0: VH - 66, x1: VW, y1: VH } : { x0: VW - 70, y0: VH - 210, x1: VW, y1: VH }); // zoom buttons (phones: reset only)
      if (sel >= 0) {
        const cr = $("card").getBoundingClientRect(), sr = stage.getBoundingClientRect();
        r.push({ x0: cr.left - sr.left - 10, y0: cr.top - sr.top - 10, x1: cr.right - sr.left + 10, y1: cr.bottom - sr.top + 10 });
      }
      return r;
    };
    function relayout() {
      if (layer === "all" || sel >= 0) { placed = []; callouts.forEach((c) => c.classList.remove("show")); drawLeaders(); return; }
      const idx = stories.map((s, i) => (s.layer === layer ? i : -1)).filter((i) => {
        if (i < 0) return false;
        const [x, y] = toScreen(cam, pins[i].p);
        return x > 0 && x < VW && y > 0 && y < VH;
      });
      const setCompact = (v) => { compact = v; document.body.classList.toggle("compact", v); };
      setCompact(false);
      let list = layoutCallouts(idx, cam, avoidRects());
      if (!narrow() && list.length < idx.length) { setCompact(true); list = layoutCallouts(idx, cam, avoidRects()); }
      placeCallouts(list);
      drawLeaders();
    }
    function setLayer(id) {
      layer = id;
      [...$("tabs").children].forEach((b) => b.classList.toggle("on", b.dataset.id === id));
      const onTab = $("tabs").querySelector(".tab.on"), tb = $("tabs");
      if (onTab && tb.scrollWidth > tb.clientWidth) tb.scrollTo({ left: onTab.offsetLeft - (tb.clientWidth - onTab.offsetWidth) / 2, behavior: "smooth" });
      history.replaceState(null, "", id === "all" ? location.pathname + location.search : `#${id}`);
      if (sel >= 0 && id !== "all" && stories[sel].layer !== id) closeStory();
      pins.forEach((pin, j) => pin.g.classList.toggle("gone", id !== "all" && stories[j].layer !== id));
      relayout();
      if (narrow() && sel < 0) animateTo(fitLayer(id)); // phones: the home view is cropped, so frame the tab's pins
    }
    function fitLayer(id) {
      if (id === "all") return home();
      const ps = stories.map((s, i) => (s.layer === id ? pins[i].p : null)).filter(Boolean);
      const xs = ps.map((p) => p[0]), ys = ps.map((p) => p[1]);
      const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      const k = Math.min(home().k, (VW - 60) / Math.max(1, x1 - x0), (VH - 320) / Math.max(1, y1 - y0));
      return { fx: (x0 + x1) / 2, fy: (y0 + y1) / 2, k, sx: VW / 2, sy: VH / 2 + 20 };
    }
    const baseScale = () => (narrow() ? 0.6 : 1);
    const selScale = () => (narrow() ? 0.95 : 1.3);
    openStory = (i) => {
      sel = i;
      fillCard(i);
      $("card").classList.remove("hidden"); document.body.classList.add("card-open");
      pins.forEach((pin, j) => { pin.g.classList.toggle("active", j === i); pin.scale = j === i ? selScale() : baseScale(); });
      renderRelated(i);
      apply();
      requestAnimationFrame(relayout);
    };
    // other stories from the same country (primary flag), across every category, shown on top of the card
    function renderRelated(i) {
      const box = $("related");
      if (!box) return;
      const cc = stories[i].flags[0];
      const rel = stories.map((s, j) => j).filter((j) => j !== i && stories[j].flags[0] === cc);
      box.hidden = !rel.length;
      if (!rel.length) return box.replaceChildren();
      const country = tx(stories[i], "place").split(",").pop().trim();
      const head = el("div", "rel-head");
      head.append(Object.assign(el("i"), { style: `background-image:url(${flagUrl(cc)})` }), el("span", null, UI.more(country, rel.length)));
      const row = el("div", "rel-row");
      for (const j of rel) {
        const b = el("button", "rel");
        b.style.setProperty("--c", LAYER[stories[j].layer].color);
        b.append(el("i"), el("span", null, tx(stories[j], "short") || tx(stories[j], "headline")));
        b.onclick = () => {
          openStory(j);
          if (layer !== "all" && layer !== stories[j].layer) setLayer(stories[j].layer);
        };
        row.appendChild(b);
      }
      box.replaceChildren(head, row);
    }
    function closeStory() {
      if (sel < 0) return;
      sel = -1;
      $("card").classList.add("hidden"); document.body.classList.remove("card-open");
      for (const c of countryEl.values()) c.classList.remove("lit");
      pins.forEach((pin) => { pin.g.classList.remove("active"); pin.scale = baseScale(); });
      apply();
      relayout();
    }
    $("cClose").onclick = closeStory;

    // gestures: drag, pinch, wheel
    const kMin = () => fitK() * 0.7, kMax = () => fitK() * 16;
    function zoomAt(mx, my, factor) {
      const k2 = Math.max(kMin(), Math.min(kMax(), cam.k * factor));
      const bx = cam.fx + (mx - cam.sx) / cam.k, by = cam.fy + (my - cam.sy) / cam.k;
      cam = { ...cam, k: k2, sx: mx - (bx - cam.fx) * k2, sy: my - (by - cam.fy) * k2 };
    }
    let settle = 0;
    const settleLater = () => { clearTimeout(settle); settle = setTimeout(relayout, 220); };
    const ptrs = new Map();
    let last = null, downAt = [0, 0];
    svg.addEventListener("pointerdown", (e) => {
      ptrs.set(e.pointerId, [e.clientX, e.clientY]);
      if (ptrs.size === 1) { downAt = [e.clientX, e.clientY]; dragged = false; }
      last = null;
    });
    addEventListener("pointermove", (e) => {
      if (!ptrs.has(e.pointerId)) return;
      ptrs.set(e.pointerId, [e.clientX, e.clientY]);
      const pts = [...ptrs.values()];
      const mid = pts.reduce((a, p) => [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length], [0, 0]);
      const spread = pts.length > 1 ? Math.hypot(pts[0][0] - pts[1][0], pts[0][1] - pts[1][1]) : 0;
      if (!dragged && Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 6) dragged = true;
      if (dragged && last && last.n === pts.length) {
        cam = { ...cam, sx: cam.sx + mid[0] - last.mid[0], sy: cam.sy + mid[1] - last.mid[1] };
        if (pts.length > 1 && last.spread > 0) zoomAt(mid[0], mid[1], spread / last.spread);
        apply();
        settleLater();
      }
      last = { mid, spread, n: pts.length };
    });
    const up = (e) => { ptrs.delete(e.pointerId); last = null; };
    addEventListener("pointerup", up);
    addEventListener("pointercancel", up);
    svg.addEventListener("click", (e) => {
      if (!dragged && !e.target.closest(".pin")) closeStory();
      dragged = false;
    });
    svg.addEventListener("wheel", (e) => {
      e.preventDefault();
      zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0015));
      apply();
      settleLater();
    }, { passive: false });
    const animateTo = (target, ms = 450) => {
      const from = { ...cam }, t0 = performance.now();
      const step = (now) => {
        const t = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - t, 3);
        cam = Object.fromEntries(Object.keys(from).map((k) => [k, from[k] + (target[k] - from[k]) * e]));
        apply();
        if (t < 1) requestAnimationFrame(step); else relayout();
      };
      requestAnimationFrame(step);
    };
    const zoomCenter = (f) => {
      const before = { ...cam };
      zoomAt(VW / 2, VH / 2, f);
      const target = { ...cam };
      cam = before;
      animateTo(target);
    };
    $("zIn").onclick = () => zoomCenter(1.6);
    $("zOut").onclick = () => zoomCenter(1 / 1.6);
    $("zReset").onclick = () => animateTo(home());
    addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeStory();
    });
    addEventListener("resize", () => {
      sizeStage(); cam = home();
      pins.forEach((p, j) => (p.scale = j === sel ? selScale() : baseScale()));
      apply(); relayout();
    });
    addEventListener("hashchange", () => LAYER[location.hash.slice(1)] && setLayer(location.hash.slice(1)));

    pins.forEach((p) => (p.scale = baseScale()));
    apply();
    setLayer(LAYER[location.hash.slice(1)] ? location.hash.slice(1) : "all");
    return;
  }

  // =====================================================================================
  // VIDEO MODE — fixed stage, steps with camera flights (all → layer → its stories …)
  // =====================================================================================
  const CAM_ALL = { fx: BW / 2, fy: BH / 2, k: 0.72, sx: 700, sy: 590 };
  const CAM_LAYER = { fx: BW / 2, fy: BH / 2 - 10, k: 0.92, sx: BW / 2, sy: 600 };
  const FOCUS_SCREEN = { sx: 640, sy: 560 };
  cam = { ...CAM_ALL };

  const steps = [{ t: "all" }];
  for (const l of data.layers) {
    steps.push({ t: "layer", layer: l.id });
    stories.forEach((s, i) => s.layer === l.id && steps.push({ t: "story", i, layer: l.id }));
  }
  const stepOfStory = (i) => steps.findIndex((st) => st.t === "story" && st.i === i);
  openStory = (i) => goStep(stepOfStory(i));

  for (const l of data.layers) {
    const n = stories.filter((s) => s.layer === l.id).length;
    const h = el("div", "layer");
    h.style.color = l.color;
    h.append(Object.assign(el("i"), { style: `background:${l.color}` }), layerLabel(l).toUpperCase(), el("span", null, UI.stories(n)));
    h.onclick = () => goStep(steps.findIndex((s) => s.t === "layer" && s.layer === l.id));
    $("list").appendChild(h);
    if (l.id === "issues") { // standing debates: one row of flags keeps the overview list inside 1080px
      const row = el("div", "flagrow");
      stories.forEach((s, i) => {
        if (s.layer !== l.id) return;
        const fl = el("span", "fl");
        fl.style.setProperty("--c", l.color);
        fl.style.backgroundImage = `url(${flagUrl(s.flags[0])})`;
        fl.title = s.short;
        fl.onclick = () => openStory(i);
        row.appendChild(fl);
      });
      $("list").appendChild(row);
      continue;
    }
    stories.forEach((s, i) => {
      if (s.layer !== l.id) return;
      const it = el("div", "item");
      it.style.setProperty("--c", l.color);
      const fl = el("span", "fl");
      fl.style.backgroundImage = `url(${flagUrl(s.flags[0])})`;
      it.append(fl, el("span", null, s.short || s.headline));
      it.onclick = () => openStory(i);
      $("list").appendChild(it);
    });
  }
  steps.forEach(() => $("progress").appendChild(el("i")));

  let anim = 0;
  function flyTo(target, ms = 1700) {
    cancelAnimationFrame(anim);
    const from = { ...cam };
    const dip = Math.min(0.55, Math.hypot(target.fx - from.fx, target.fy - from.fy) / 1400);
    const t0 = performance.now();
    const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const step = (now) => {
      const t = Math.min(1, (now - t0) / ms), e = ease(t);
      const lerp = (k) => from[k] + (target[k] - from[k]) * e;
      cam = { fx: lerp("fx"), fy: lerp("fy"), sx: lerp("sx"), sy: lerp("sy"),
        k: Math.exp(Math.log(from.k) + (Math.log(target.k) - Math.log(from.k)) * e) * (1 - dip * Math.sin(Math.PI * t)) };
      apply();
      if (t < 1) anim = requestAnimationFrame(step);
    };
    anim = requestAnimationFrame(step);
  }

  let cur = -1;
  function goStep(n) {
    n = Math.max(0, Math.min(steps.length - 1, n));
    if (n === cur) return;
    cur = n;
    const st = steps[n];
    history.replaceState(null, "", n === 0 ? location.pathname + location.search : `#${n}`);
    [...$("progress").children].forEach((e, j) => {
      e.style.background = j <= n ? (steps[j].layer ? LAYER[steps[j].layer].color : "var(--accent)") : "";
    });
    for (const c of countryEl.values()) c.classList.remove("lit");
    placed = [];
    callouts.forEach((c) => c.classList.remove("show"));
    $("leaders").style.opacity = 0;
    $("list").classList.toggle("hidden", st.t !== "all");
    $("card").classList.toggle("hidden", st.t !== "story");
    const lt = $("layerTitle");
    lt.classList.toggle("show", !!st.layer);
    if (st.layer) { lt.textContent = layerLabel(LAYER[st.layer]).toUpperCase(); lt.style.setProperty("--c", LAYER[st.layer].color); }
    pins.forEach((pin, j) => {
      pin.g.classList.toggle("active", st.t === "story" && j === st.i);
      pin.g.classList.toggle("gone", st.t === "layer" && stories[j].layer !== st.layer);
      pin.g.classList.toggle("faded", st.t === "story" && j !== st.i);
      pin.scale = st.t === "all" ? 0.8 : st.t === "story" && j === st.i ? 1.5 : 1;
    });

    if (st.t === "all") return flyTo(CAM_ALL);
    if (st.t === "layer") {
      flyTo(CAM_LAYER);
      const idx = stories.map((s, i) => (s.layer === st.layer ? i : -1)).filter((i) => i >= 0);
      placeCallouts(layoutCallouts(idx, CAM_LAYER, [{ x0: 0, y0: 0, x1: 700, y1: 240 }]), 900);
      drawLeaders(CAM_LAYER);
      setTimeout(() => cur === n && ($("leaders").style.opacity = 1), 900);
      return;
    }
    fillCard(st.i);
    const p = pins[st.i].p;
    flyTo({ fx: p[0], fy: p[1], k: stories[st.i].zoom, ...FOCUS_SCREEN });
  }

  $("prev").onclick = () => goStep(cur - 1);
  $("next").onclick = () => goStep(cur + 1);
  $("home").onclick = () => goStep(0);
  addEventListener("resize", sizeStage);
  addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight" || e.key === " ") goStep(cur + 1);
    else if (e.key === "ArrowLeft") goStep(cur - 1);
    else if (e.key === "Escape") goStep(0);
    else if (["1", "2", "3"].includes(e.key)) {
      const l = data.layers[+e.key - 1];
      if (l) goStep(steps.findIndex((s) => s.t === "layer" && s.layer === l.id));
    } else if (e.key === "k" || e.key === "K") document.body.classList.toggle("show-ko");
    else if (e.key === "c" || e.key === "C") document.body.classList.toggle("clean");
  });
  addEventListener("hashchange", () => { const n = parseInt(location.hash.slice(1), 10); if (Number.isFinite(n)) goStep(n); });

  apply();
  const start = parseInt(location.hash.slice(1), 10);
  goStep(Number.isFinite(start) ? start : 0);
  window.__goStep = goStep; // for automated capture
  window.__steps = steps;
})();
