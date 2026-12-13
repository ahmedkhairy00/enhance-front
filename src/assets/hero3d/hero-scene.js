/* Enhance — the moving piece.
 *
 * An architectural maquette: a compound of volumes on a plinth, drawn in the page's own palette
 * (near-black mass, gold hairlines) and built up floor by floor when it comes into view.
 *
 * No dependency, no WebGL, no shader compilation. Each frame is a couple of hundred filled
 * polygons sorted back to front, so it holds its frame rate on the phones his customers carry.
 * Everything is a pure function of time, so any frame can be rendered on demand — that is how
 * the preview video was captured: window.__hero.frame(t).
 */

const TAU = Math.PI * 2;

/* ---------- the compound ----------
 * x runs right, z runs away from the camera (negative is far), y is up. One unit is roughly 3 m.
 * Hand placed: a designed compound reads as a place, a generated field of boxes reads as stock. */
const PLINTH = { w: 44, d: 34, h: 2.2 };

const VOLUMES = [
  { x: 3, z: -5, w: 11, d: 11, h: 27, crown: 0.6, crownH: 5, tag: 'tower' },
  { x: -14, z: -12, w: 9, d: 9, h: 17, crown: 0.62, crownH: 4, tag: 'tower2' },
  { x: 1, z: 0, w: 27, d: 12, h: 5, tag: 'podium' },
  { x: 18, z: -13, w: 9, d: 8, h: 10, tag: 'block' },
  { x: -18, z: 2, w: 8, d: 7, h: 6.5, tag: 'block' },
  { x: 17, z: 7, w: 8, d: 6, h: 4, tag: 'block' },
  { x: -4, z: 11, w: 11, d: 5, h: 3, tag: 'pavilion' }
];

/* The site: trees along the edges, a reflecting pool in the courtyard, the drive in from the gate.
   These are what make the plinth a place rather than a table. */
const TREES = (() => {
  const list = [];
  for (let x = -18; x <= 18; x += 3.6) list.push({ x, z: 14.2, r: 0.9 + ((x * 7) % 5) * 0.09 });
  for (let z = -13; z <= 10; z += 3.8) { list.push({ x: -20.2, z, r: 0.85 }); list.push({ x: 20.2, z, r: 0.85 }); }
  return list;
})();
const POOL = { x: -7, z: 7.5, w: 15, d: 4.6 };
const DRIVE = { x: 1, z0: 15.6, z1: 5.4, w: 6 };

/* The tower first, then outward: the compound appears to be built around it. */
const ORDER = VOLUMES.map((v, i) => i).sort(
  (a, b) => Math.hypot(VOLUMES[a].x - 3, VOLUMES[a].z + 5) - Math.hypot(VOLUMES[b].x - 3, VOLUMES[b].z + 5)
);

/* ---------- palette, from design-tokens.json ---------- */
const GOLD = [216, 174, 92];
const LAMP = [255, 214, 150];
const SHADE_COOL = [18, 21, 29];    // a face turned away from the light
const SHADE_WARM = [66, 62, 54];    // a face holding the last of it

/* One light, from the upper right and slightly in front: the same direction the faces are lit from,
   so a shadow and a lit face can never disagree. */
const LIGHT = norm({ x: -0.50, y: -0.82, z: 0.28 });

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const easeOut = t => 1 - Math.pow(1 - t, 3);
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/* The outline of a mass's shadow on a horizontal surface at groundY: its eight corners, pushed along
   the light until they hit that surface, then wrapped in a convex hull. */
function shadowHull(b, h, lift, groundY) {
  const x0 = b.x - b.w / 2, x1 = b.x + b.w / 2, z0 = b.z - b.d / 2, z1 = b.z + b.d / 2;
  const pts = [];
  for (const y of [lift, lift + h]) {
    const t = Math.max(0, (y - groundY) / -LIGHT.y);
    for (const x of [x0, x1]) for (const z of [z0, z1]) pts.push({ x: x + LIGHT.x * t, z: z + LIGHT.z * t });
  }
  return hull(pts);
}

function hull(points) {
  const pts = points.slice().sort((a, b) => a.x - b.x || a.z - b.z);
  const turn = (o, a, b) => (a.x - o.x) * (b.z - o.z) - (a.z - o.z) * (b.x - o.x);
  const lower = [];
  for (const p of pts) {
    while (lower.length >= 2 && turn(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (upper.length >= 2 && turn(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  lower.pop(); upper.pop();
  return lower.concat(upper);
}

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function mount(canvas, options = {}) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const onStats = options.onStats || (() => {});

  let W = 1, H = 1, dpr = 1;
  let quality = 1;
  let raf = 0, running = false, startedAt = 0, lastTs = 0;
  const frameMs = [];
  const deltas = [];
  let frameCasters = [];
  const glow = [];              // lit windows, replayed once as a soft glow
  const glowCanvas = document.createElement('canvas');
  const glowCtx = glowCanvas.getContext('2d');
  const skyCanvas = document.createElement('canvas');      // the static backdrop, painted once per size
  const skyCtx = skyCanvas.getContext('2d');
  const vigCanvas = document.createElement('canvas');      // the vignette, at a quarter of the size
  const vigCtx = vigCanvas.getContext('2d');

  /* A few lights on, not a skyline of them: a handful of lit floors is what a real building
     looks like from outside, and it keeps the panel quiet. */
  const lamps = VOLUMES.map((v, vi) => {
    const rnd = mulberry(4099 + vi * 7919);
    const faces = [];
    for (let f = 0; f < 4; f++) {
      const along = f % 2 === 0 ? v.w : v.d;
      const cols = Math.max(4, Math.round(along / 1.15));
      const rows = Math.max(4, Math.round(v.h / 1.25));
      const cells = [];
      for (let r = 0; r < rows; r++) {
        const floor = rnd() < 0.11 ? 0.9 : 0.035;
        for (let c = 0; c < cols; c++) {
          if (rnd() > floor) continue;
          cells.push({
            u: (c + 0.5) / cols,
            v: (r + 0.5) / rows,
            su: 0.17 / cols,
            sv: 0.34 / rows,
            b: 0.45 + rnd() * 0.55
          });
        }
      }
      faces.push(cells);
    }
    return faces;
  });

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    const next = Math.min(window.devicePixelRatio || 1, 2) * (quality < 1 ? 0.8 : 1);
    if (w === W && h === H && next === dpr) return;
    W = w; H = h; dpr = next;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    glowCanvas.width = Math.max(1, Math.round(canvas.width / 4));
    glowCanvas.height = Math.max(1, Math.round(canvas.height / 4));
    glowCtx.setTransform(glowCanvas.width / W, 0, 0, glowCanvas.height / H, 0, 0);
    paintSky();
    paintVignette();
  }

  /* ---------- camera ---------- */
  function camera(t) {
    const aspect = W / H;
    const narrow = aspect < 1.35;
    // A continuous turn: one full revolution every two and a half minutes, so any five seconds of
    // it has visibly moved without the model ever feeling like it is on a turntable.
    const yaw = -0.02 + t * (TAU / 150);
    const pitch = 0.46 + 0.012 * Math.sin((t * TAU) / 55);
    // The camera sits a little further back than the first cut and looks a little higher: at the widest
    // points of the turn the plinth's near corner came within a pixel of the bottom edge of the panel, so the
    // compound is framed to keep a margin all the way round instead of cropping at one angle of the rotation.
    const dist = (narrow ? 78 : 82) * (1 + 0.015 * Math.sin((t * TAU) / 61));
    const target = { x: 0, y: 12.5, z: -2 };
    const eye = {
      x: target.x + Math.sin(yaw) * Math.cos(pitch) * dist,
      y: target.y + Math.sin(pitch) * dist,
      z: target.z + Math.cos(yaw) * Math.cos(pitch) * dist
    };
    const fwd = norm({ x: target.x - eye.x, y: target.y - eye.y, z: target.z - eye.z });
    const right = norm(cross(fwd, { x: 0, y: 1, z: 0 }));
    const up = cross(right, fwd);
    const fov = (narrow ? 40 : 36) * (Math.PI / 180);
    return { eye, fwd, right, up, focal: H / 2 / Math.tan(fov / 2), px0: 0.5, py0: narrow ? 0.515 : 0.485 };
  }

  function project(cam, p) {
    const dx = p.x - cam.eye.x, dy = p.y - cam.eye.y, dz = p.z - cam.eye.z;
    const cz = dx * cam.fwd.x + dy * cam.fwd.y + dz * cam.fwd.z;
    if (cz < 1) return null;
    const cx = dx * cam.right.x + dy * cam.right.y + dz * cam.right.z;
    const cy = dx * cam.up.x + dy * cam.up.y + dz * cam.up.z;
    return { x: W * cam.px0 + (cam.focal * cx) / cz, y: H * cam.py0 - (cam.focal * cy) / cz, z: cz };
  }

  function path(pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
  }

  function polyline(pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  }

  /* The sky and the glow behind the block never change while the panel keeps its size, so they are
     painted once into an offscreen canvas and blitted: two full-frame gradient fills a second, not
     sixty. That is most of what made the first version cost a phone its frame rate. */
  function paintSky() {
    skyCanvas.width = canvas.width;
    skyCanvas.height = canvas.height;
    // Everything below is drawn in CSS pixels; the canvas holds device pixels. Without this mapping the
    // picture covers only the top-left corner of a retina canvas and the browser stretches that corner.
    skyCtx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    const g = skyCtx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#07080C');
    g.addColorStop(0.42, '#0A0B10');
    g.addColorStop(0.78, '#191208');
    g.addColorStop(1, '#0B0906');
    skyCtx.fillStyle = g;
    skyCtx.fillRect(0, 0, W, H);

    const gx = W * 0.5, gy = H * 0.56;
    const glow = skyCtx.createRadialGradient(gx, gy, 0, gx, gy, Math.max(W, H) * 0.52);
    glow.addColorStop(0, `rgba(${GOLD[0]},${GOLD[1]},${GOLD[2]},0.20)`);
    glow.addColorStop(0.45, `rgba(${GOLD[0]},${GOLD[1]},${GOLD[2]},0.06)`);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    skyCtx.fillStyle = glow;
    skyCtx.fillRect(0, 0, W, H);
  }

  function paintVignette() {
    const vw = Math.max(1, Math.round(W / 4)), vh = Math.max(1, Math.round(H / 4));
    vigCanvas.width = vw;
    vigCanvas.height = vh;
    vigCtx.setTransform(vw / W, 0, 0, vh / H, 0, 0);
    const v = vigCtx.createRadialGradient(vw * 0.5, vh * 0.5, Math.min(vw, vh) * 0.36, vw * 0.5, vh * 0.5, Math.max(vw, vh) * 0.8);
    v.addColorStop(0, 'rgba(6,7,10,0)');
    v.addColorStop(1, 'rgba(6,7,10,0.42)');
    vigCtx.fillStyle = v;
    vigCtx.fillRect(0, 0, vw, vh);
  }

  /* ---------- backdrop ---------- */
  function backdrop() {
    ctx.drawImage(skyCanvas, 0, 0, W, H);
  }

  /* One shadow on one horizontal surface. Drawn twice: a slightly larger, fainter copy is the
     penumbra, which is what stops a projected shadow looking like a cut-out of the object. */
  function drawShadow(cam, caster, groundY, alpha) {
    if (caster.lift + caster.h <= groundY + 0.04) return;
    const outline = shadowHull(caster.b, caster.h, caster.lift, groundY);
    if (outline.length < 3) return;
    const proj = outline.map(q => project(cam, { x: q.x, y: groundY, z: q.z }));
    if (proj.some(q => !q)) return;
    const cx = proj.reduce((a, q) => a + q.x, 0) / proj.length;
    const cy = proj.reduce((a, q) => a + q.y, 0) / proj.length;
    // Three nested copies, each smaller and darker, stand in for a blur: a hard-edged shadow is
    // the other thing that gives flat art away.
    for (const [spread, weight] of [[1.22, 0.22], [1.10, 0.30], [1.0, 0.55]]) {
      path(proj.map(q => ({ x: cx + (q.x - cx) * spread, y: cy + (q.y - cy) * spread })));
      ctx.fillStyle = `rgba(3,4,6,${alpha * weight})`;
      ctx.fill();
    }
  }

  /* ---------- the plinth ---------- */
  function plinth(cam, grow, casters) {
    const h = PLINTH.h * grow;
    const x0 = -PLINTH.w / 2, x1 = PLINTH.w / 2, z0 = -PLINTH.d / 2, z1 = PLINTH.d / 2;
    const top = [
      { x: x0, y: h, z: z0 }, { x: x1, y: h, z: z0 }, { x: x1, y: h, z: z1 }, { x: x0, y: h, z: z1 }
    ];
    const p = top.map(q => project(cam, q));
    if (p.some(q => !q)) return;

    // The slab's own edge, so it reads as something the compound stands on rather than a decal.
    const front = [project(cam, { x: x0, y: 0, z: z1 }), project(cam, { x: x1, y: 0, z: z1 }), p[2], p[3]];
    if (front.every(q => q)) {
      path(front);
      const fg = ctx.createLinearGradient(0, front[0].y, 0, front[2].y);
      fg.addColorStop(0, '#0B0D12');
      fg.addColorStop(1, '#14161C');
      ctx.fillStyle = fg;
      ctx.fill();
    }

    path(p);
    const g = ctx.createLinearGradient(0, Math.min(...p.map(q => q.y)), 0, Math.max(...p.map(q => q.y)));
    g.addColorStop(0, '#16181F');
    g.addColorStop(1, '#101218');
    ctx.fillStyle = g;
    ctx.fill();

    // Master-plan grid, inside the plinth only.
    ctx.save();
    path(p);
    ctx.clip();
    ctx.strokeStyle = `rgba(${GOLD[0]},${GOLD[1]},${GOLD[2]},0.050)`;
    ctx.lineWidth = 1;
    for (let gx = x0 + 3.2; gx < x1; gx += 3.2) {
      const a = project(cam, { x: gx, y: h, z: z0 }), b = project(cam, { x: gx, y: h, z: z1 });
      if (a && b) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
    }
    for (let gz = z0 + 3.2; gz < z1; gz += 3.2) {
      const a = project(cam, { x: x0, y: h, z: gz }), b = project(cam, { x: x1, y: h, z: gz });
      if (a && b) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
    }
    ctx.restore();

    // Gold off the plinth coming back up at the compound: the surface is lit, so the object standing
    // on it is lit from underneath too. Without this the model looks painted onto the ground.
    const under = project(cam, { x: 0, y: h, z: 0 });
    if (under) {
      const rad = Math.max(W, H) * 0.34;
      const bounce = ctx.createRadialGradient(under.x, under.y, 0, under.x, under.y, rad);
      bounce.addColorStop(0, `rgba(${GOLD[0]},${GOLD[1]},${GOLD[2]},0.10)`);
      bounce.addColorStop(0.55, `rgba(${GOLD[0]},${GOLD[1]},${GOLD[2]},0.03)`);
      bounce.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = bounce;
      ctx.fillRect(under.x - rad, under.y - rad, rad * 2, rad * 2);
    }

    // Cast shadows on the plinth, clipped to the site so nothing spills off its edge.
    ctx.save();
    path(p);
    ctx.clip();
    for (const c of casters) drawShadow(cam, c, h, 0.34);
    ctx.restore();

    // The edge itself: the one line that says this is a designed site.
    path(p);
    ctx.strokeStyle = `rgba(${GOLD[0]},${GOLD[1]},${GOLD[2]},0.50)`;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  /* ---------- one volume ---------- */
  const FACES = [
    { n: { x: 0, y: 0, z: 1 }, shade: 0.52, i: 0 },   // front
    { n: { x: 0, y: 0, z: -1 }, shade: 0.20, i: 2 },  // back
    { n: { x: 1, y: 0, z: 0 }, shade: 0.85, i: 1 },   // right: the light comes from here
    { n: { x: -1, y: 0, z: 0 }, shade: 0.10, i: 3 },  // left
    { n: { x: 0, y: 1, z: 0 }, shade: 1.00, i: -1 }   // roof
  ];

  function corners(b, h, lift) {
    const x0 = b.x - b.w / 2, x1 = b.x + b.w / 2, z0 = b.z - b.d / 2, z1 = b.z + b.d / 2;
    const y0 = lift, y1 = lift + h;
    return {
      front: [{ x: x0, y: y0, z: z1 }, { x: x1, y: y0, z: z1 }, { x: x1, y: y1, z: z1 }, { x: x0, y: y1, z: z1 }],
      back: [{ x: x1, y: y0, z: z0 }, { x: x0, y: y0, z: z0 }, { x: x0, y: y1, z: z0 }, { x: x1, y: y1, z: z0 }],
      right: [{ x: x1, y: y0, z: z1 }, { x: x1, y: y0, z: z0 }, { x: x1, y: y1, z: z0 }, { x: x1, y: y1, z: z1 }],
      left: [{ x: x0, y: y0, z: z0 }, { x: x0, y: y0, z: z1 }, { x: x0, y: y1, z: z1 }, { x: x0, y: y1, z: z0 }],
      roof: [{ x: x0, y: y1, z: z0 }, { x: x0, y: y1, z: z1 }, { x: x1, y: y1, z: z1 }, { x: x1, y: y1, z: z0 }]
    };
  }

  function collect(cam, b, vi, h, lift, out, opts) {
    const c = corners(b, h, lift);
    const quads = [
      { pts: c.front, face: FACES[0] },
      { pts: c.back, face: FACES[1] },
      { pts: c.right, face: FACES[2] },
      { pts: c.left, face: FACES[3] },
      { pts: c.roof, face: FACES[4] }
    ];
    for (const q of quads) {
      const centre = q.pts.reduce((s, p) => ({ x: s.x + p.x / 4, y: s.y + p.y / 4, z: s.z + p.z / 4 }), { x: 0, y: 0, z: 0 });
      const toEye = { x: cam.eye.x - centre.x, y: cam.eye.y - centre.y, z: cam.eye.z - centre.z };
      const n = q.face.n;
      if (n.x * toEye.x + n.y * toEye.y + n.z * toEye.z <= 0) continue;
      out.push({
        pts: q.pts, shade: q.face.shade, wIndex: q.face.i, vi, normal: q.face.n,
        owner: opts.owner ?? String(vi),
        depth: Math.hypot(toEye.x, toEye.y, toEye.z),
        rise: opts.rise
      });
    }
  }

  /* Flat things on the plinth, sorted in with the volumes so nothing draws on top of the wrong thing. */
  function siteItems(cam, out, grow) {
    const y = PLINTH.h;
    const flat = (pts, depth) => {
      const proj = pts.map(q => project(cam, q));
      if (proj.some(q => !q)) return null;
      return { proj, depth };
    };
    const add = (proj, depth, draw) => out.push({ site: true, depth, draw: () => draw(proj) });

    // the drive in from the gate
    const d0 = flat([{ x: DRIVE.x - DRIVE.w / 2, y, z: DRIVE.z0 }, { x: DRIVE.x + DRIVE.w / 2, y, z: DRIVE.z0 },
      { x: DRIVE.x + DRIVE.w / 2, y, z: DRIVE.z1 }, { x: DRIVE.x - DRIVE.w / 2, y, z: DRIVE.z1 }], 0);
    if (d0) add(d0.proj, 120, pr => {
      path(pr); ctx.fillStyle = 'rgba(20,22,28,0.9)'; ctx.fill();
      ctx.strokeStyle = `rgba(${GOLD[0]},${GOLD[1]},${GOLD[2]},0.13)`; ctx.lineWidth = 1; ctx.stroke();
    });

    // the reflecting pool
    const p0 = flat([{ x: POOL.x - POOL.w / 2, y, z: POOL.z - POOL.d / 2 }, { x: POOL.x + POOL.w / 2, y, z: POOL.z - POOL.d / 2 },
      { x: POOL.x + POOL.w / 2, y, z: POOL.z + POOL.d / 2 }, { x: POOL.x - POOL.w / 2, y, z: POOL.z + POOL.d / 2 }], 0);
    if (p0) add(p0.proj, 116, pr => {
      path(pr);
      const g = ctx.createLinearGradient(0, Math.min(...pr.map(q => q.y)), 0, Math.max(...pr.map(q => q.y)));
      g.addColorStop(0, 'rgba(26,30,40,0.95)');
      g.addColorStop(1, 'rgba(14,16,22,0.95)');
      ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = `rgba(${GOLD[0]},${GOLD[1]},${GOLD[2]},0.20)`; ctx.lineWidth = 1; ctx.stroke();
    });

    // a hedge line along the front of the plinth: scale, without the fuss of individual trees
    const h0 = project(cam, { x: -19, y: y, z: 13.4 }), h1 = project(cam, { x: 19, y: y, z: 13.4 });
    if (h0 && h1) {
      out.push({
        site: true, depth: Math.max(h0.z, h1.z) - 0.4,
        draw: () => {
          ctx.beginPath(); ctx.moveTo(h0.x, h0.y); ctx.lineTo(h1.x, h1.y);
          ctx.strokeStyle = `rgba(${GOLD[0]},${GOLD[1]},${GOLD[2]},0.12)`;
          ctx.lineWidth = 3; ctx.stroke();
        }
      });
    }
  }

  /* How hard a face is hemmed in by other masses: the closer a neighbour stands, the deeper the
     occlusion. Cheap, and it only needs the footprints, not a real shadow volume. */
  function occluded(item) {
    const n = item.normal;
    if (!n || n.y !== 0) return 0;
    let cx = 0, cz = 0;
    for (const q of item.pts) { cx += q.x / 4; cz += q.z / 4; }
    let best = 0;
    for (const c of frameCasters) {
      if (c.id === item.owner) continue;
      const dx = Math.max(Math.abs(cx - c.b.x) - c.b.w / 2, 0);
      const dz = Math.max(Math.abs(cz - c.b.z) - c.b.d / 2, 0);
      const d = Math.hypot(dx, dz);
      if (d < 2.8) best = Math.max(best, 0.16 * (1 - d / 2.8));
    }
    return best;
  }

  function drawQuad(cam, item) {
    const proj = [];
    for (const p of item.pts) {
      const q = project(cam, p);
      if (!q) return;
      proj.push(q);
    }
    const depth = proj.reduce((s, p) => s + p.z, 0) / proj.length;
    const fog = smooth(92, 175, depth);
    const shade = item.shade;

    const r = Math.round(lerp(lerp(SHADE_COOL[0], SHADE_WARM[0], shade), 13, fog));
    const g = Math.round(lerp(lerp(SHADE_COOL[1], SHADE_WARM[1], shade), 14, fog));
    const b = Math.round(lerp(lerp(SHADE_COOL[2], SHADE_WARM[2], shade), 19, fog));

    path(proj);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fill();

    /* The wall, from the foot up: a hard contact shadow where it meets what it stands on, a band of
       gold bounced back off the plinth, nothing in the middle, and the last of the sky on the top edge.
       One gradient per face does all four, which is why this costs nothing. */
    if (item.wIndex >= 0) {
      const top = Math.min(...proj.map(p => p.y));
      const bottom = Math.max(...proj.map(p => p.y));
      const v = ctx.createLinearGradient(0, bottom, 0, top);
      v.addColorStop(0, `rgba(2,3,5,${0.62 * (1 - fog)})`);
      v.addColorStop(0.045, `rgba(2,3,5,${0.34 * (1 - fog)})`);
      v.addColorStop(0.13, `rgba(${GOLD[0]},${GOLD[1]},${GOLD[2]},${0.07 * (1 - fog)})`);
      v.addColorStop(0.34, 'rgba(0,0,0,0)');
      v.addColorStop(0.84, `rgba(255,244,226,${0.045 * (1 - fog)})`);
      v.addColorStop(1, `rgba(255,244,226,${0.14 * (1 - fog)})`);
      ctx.fillStyle = v;
      ctx.fill();

      // Ambient occlusion at the two vertical corners of the face, and a darker face where another
      // mass is standing right up against it: the inside corners are where flat geometry gives up.
      const a = proj[0], b = proj[1];
      // Across the face: the edge nearer the light is left almost clean, the far edge falls away.
      // A face that is one flat tone is the single clearest tell of flat art.
      const k0 = item.pts[0].x * 0.8 + item.pts[0].z * 0.5;
      const k1 = item.pts[1].x * 0.8 + item.pts[1].z * 0.5;
      const lit = k0 >= k1 ? a : b, dark = k0 >= k1 ? b : a;
      const h2 = ctx.createLinearGradient(lit.x, lit.y, dark.x, dark.y);
      h2.addColorStop(0, `rgba(2,3,5,${0.04 * (1 - fog)})`);
      h2.addColorStop(0.5, 'rgba(0,0,0,0)');
      h2.addColorStop(0.88, `rgba(2,3,5,${0.22 * (1 - fog)})`);
      h2.addColorStop(1, `rgba(2,3,5,${0.34 * (1 - fog)})`);
      ctx.fillStyle = h2;
      ctx.fill();

      const crowd = occluded(item);
      if (crowd > 0) {
        ctx.fillStyle = `rgba(2,3,5,${crowd * (1 - fog)})`;
        ctx.fill();
      }
    }

    // A few lit rooms.
    if (item.wIndex >= 0 && item.rise > 0.5) {
      const gs = (dpr * 0.25) / (dpr * 0.25) * (canvas.width / 4) / W;
      const cells = lamps[item.vi][item.wIndex];
      if (cells && cells.length) {
        ctx.save();
        path(proj);
        ctx.clip();
        const p0 = item.pts[0], ax = sub(item.pts[1], item.pts[0]), bx = sub(item.pts[3], item.pts[0]);
        const n = quality < 1 ? Math.ceil(cells.length * 0.7) : cells.length;
        for (let i = 0; i < n; i++) {
          const cell = cells[i];
          const u0 = cell.u - cell.su, u1 = cell.u + cell.su;
          const v0 = clamp(cell.v - cell.sv, 0, 1), v1 = clamp(cell.v + cell.sv, 0, 1);
          const at = (u, v) => project(cam, {
            x: p0.x + ax.x * u + bx.x * v,
            y: p0.y + ax.y * u + bx.y * v,
            z: p0.z + ax.z * u + bx.z * v
          });
          const q0 = at(u0, v0), q1 = at(u1, v0), q2 = at(u1, v1), q3 = at(u0, v1);
          if (!q0 || !q1 || !q2 || !q3) continue;
          if (Math.hypot(q1.x - q0.x, q1.y - q0.y) < 1.5) continue;
          const a = (0.18 + cell.b * 0.6) * (1 - fog * 0.7);
          ctx.fillStyle = `rgba(${LAMP[0]},${LAMP[1]},${LAMP[2]},${a})`;
          ctx.beginPath();
          ctx.moveTo(q0.x, q0.y); ctx.lineTo(q1.x, q1.y); ctx.lineTo(q2.x, q2.y); ctx.lineTo(q3.x, q3.y);
          ctx.closePath();
          ctx.fill();
          if (quality > 0.7) {
            glowCtx.globalAlpha = Math.min(1, a * 0.9);
            glowCtx.beginPath();
            glowCtx.moveTo(q0.x * gs, q0.y * gs); glowCtx.lineTo(q1.x * gs, q1.y * gs);
            glowCtx.lineTo(q2.x * gs, q2.y * gs); glowCtx.lineTo(q3.x * gs, q3.y * gs);
            glowCtx.closePath();
            glowCtx.fillStyle = `rgb(${LAMP[0]},${LAMP[1]},${LAMP[2]})`;
            glowCtx.fill();
          }
        }
        ctx.restore();
      }
    }

    if (item.wIndex < 0) {
      // Anything standing above this roof throws its shadow onto it, clipped to the roof itself.
      const roofY = item.pts[0].y;
      ctx.save();
      path(proj);
      ctx.clip();
      for (const c of frameCasters) {
        if (c.id === item.owner) continue;
        drawShadow(cam, c, roofY, 0.30);
      }
      ctx.restore();

      // Gold bouncing up onto the roof from the lit side.
      const xs = proj.map(q => q.x);
      const rb = ctx.createLinearGradient(Math.max(...xs), 0, Math.min(...xs), 0);
      rb.addColorStop(0, `rgba(${GOLD[0]},${GOLD[1]},${GOLD[2]},${0.10 * (1 - fog)})`);
      rb.addColorStop(0.5, 'rgba(0,0,0,0)');
      ctx.fillStyle = rb;
      ctx.fill();
    }

    // Parapet: an inset line on the roof, so a roof reads as a roof and not as a lid.
    if (item.wIndex < 0) {
      const cx = proj.reduce((a, p) => a + p.x / 4, 0);
      const cy = proj.reduce((a, p) => a + p.y / 4, 0);
      const inset = proj.map(p => ({ x: cx + (p.x - cx) * 0.86, y: cy + (p.y - cy) * 0.86 }));
      path(inset);
      ctx.strokeStyle = `rgba(${GOLD[0]},${GOLD[1]},${GOLD[2]},${0.16 * (1 - fog)})`;
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Edges. Every volume gets its top edge; the light side gets its vertical edge too.
    const topEdge = item.wIndex < 0 ? proj : [proj[2], proj[3]];
    const litSide = shade > 0.8;
    const edgeAlpha = (item.rise < 0.999 ? 0.95 : litSide ? 0.5 : 0.26) * (1 - fog * 0.8);
    polyline(topEdge);
    ctx.strokeStyle = `rgba(${GOLD[0]},${GOLD[1]},${GOLD[2]},${edgeAlpha})`;
    ctx.lineWidth = item.rise < 0.999 ? 1.7 : 1;
    ctx.stroke();

    if (item.wIndex >= 0) {
      const vertical = litSide ? [proj[3], proj[0]] : null;
      if (vertical) {
        polyline(vertical);
        ctx.strokeStyle = `rgba(${GOLD[0]},${GOLD[1]},${GOLD[2]},${0.30 * (1 - fog * 0.8)})`;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
  }

  /* The glow is the quarter-size buffer scaled up: the browser's own filtering softens it,
     which is far cheaper than a blur filter over the full frame on a phone. */
  function bloom() {
    if (glow.length) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.45;
      ctx.drawImage(glowCanvas, 0, 0, W, H);
      ctx.restore();
      glowCtx.clearRect(0, 0, glowCanvas.width, glowCanvas.height);
      glow.length = 0;
    }
  }

  function draw(t) {
    resize();
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    glow.length = 0;
    const cam = camera(t);
    backdrop();

    // Which masses exist at this moment and how tall: the shadows, the occlusion and the faces all
    // read from the same list, so they cannot disagree with each other.
    const rises = VOLUMES.map((v, vi) => {
      const order = ORDER.indexOf(vi);
      const start = 0.5 + order * 0.42;
      const raw = clamp((t - start) / 1.5, 0, 1);
      const crownRaw = v.crown ? clamp((t - start - 1.2) / 0.9, 0, 1) : 0;
      return { vi, raw, rise: easeOut(raw), crown: easeOut(crownRaw) };
    });

    frameCasters = [];
    for (const { vi, raw, rise, crown } of rises) {
      if (raw <= 0) continue;
      const v = VOLUMES[vi];
      frameCasters.push({ id: String(vi), b: { x: v.x, z: v.z, w: v.w, d: v.d }, h: v.h * rise, lift: PLINTH.h });
      if (v.crown && crown > 0) {
        frameCasters.push({
          id: vi + 'c', b: { x: v.x, z: v.z, w: v.w * v.crown, d: v.d * v.crown },
          h: v.crownH * crown, lift: PLINTH.h + v.h * rise
        });
      }
    }

    plinth(cam, easeOut(clamp(t / 0.9, 0, 1)), frameCasters);

    const items = [];
    for (const { vi, raw, rise, crown } of rises) {
      if (raw <= 0) continue;
      const v = VOLUMES[vi];
      collect(cam, v, vi, v.h * rise, PLINTH.h, items, { rise, owner: String(vi) });
      if (v.crown && crown > 0) {
        collect(cam, { x: v.x, z: v.z, w: v.w * v.crown, d: v.d * v.crown }, vi, v.crownH * crown, PLINTH.h + v.h * rise,
          items, { rise: crown, owner: vi + 'c' });
      }
    }

    siteItems(cam, items, 1);
    items.sort((a, b) => b.depth - a.depth);
    for (const item of items) {
      if (item.site) item.draw();
      else drawQuad(cam, item);
    }

    bloom();

    ctx.drawImage(vigCanvas, 0, 0, W, H);
  }

  function tick(ts) {
    if (!running) return;
    if (!startedAt) startedAt = ts;
    const t = (ts - startedAt) / 1000;
    const t0 = performance.now();
    draw(t);
    const ms = performance.now() - t0;
    if (lastTs) deltas.push(ts - lastTs);
    lastTs = ts;
    frameMs.push(ms);
    if (frameMs.length > 45) frameMs.shift();
    if (deltas.length > 45) deltas.shift();
    if (frameMs.length === 45) {
      // The frame interval is what the visitor sees; the draw time is only the script's own share
      // of it, and on its own it would flatter the scene.
      const sorted = deltas.slice().sort((a, b) => a - b);
      const median = sorted[Math.floor(sorted.length / 2)] || 16.7;
      const avg = frameMs.reduce((a, b) => a + b, 0) / frameMs.length;
      onStats({ fps: Math.round(1000 / Math.max(median, 0.5)), ms: Math.round(avg * 10) / 10, quality, dpr, w: canvas.width, h: canvas.height });
      if (1000 / median < 40 && quality > 0.99) { quality = 0.75; frameMs.length = 0; }
      else if (1000 / median < 40 && quality > 0.7) { quality = 0.6; frameMs.length = 0; }
      else if (1000 / median < 26 && quality <= 0.7 && options.onGiveUp) { stop(); options.onGiveUp(); return; }
    }
    raf = requestAnimationFrame(tick);
  }

  return {
    start() {
      if (running) return;
      running = true;
      startedAt = 0;
      raf = requestAnimationFrame(tick);
    },
    stop() {
      running = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    },
    frame(t) { resize(); draw(t); },
    stats() {
      const avg = frameMs.length ? frameMs.reduce((a, b) => a + b, 0) / frameMs.length : 0;
      return { avgMs: Math.round(avg * 10) / 10, quality, dpr, w: canvas.width, h: canvas.height };
    }
  };
}

function sub(a, b) { return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }; }
function norm(v) {
  const l = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / l, y: v.y / l, z: v.z / l };
}
function cross(a, b) {
  return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x };
}

/* The page fetches this module the first time the section comes into view and calls mount() on it.
   Nothing else reads this global. */
if (typeof window !== "undefined") window.EnhanceMovingBuilding = { mount };
