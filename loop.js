/* One becomes the next.
   Someone leaves a circle, grows, and bursts open into the middle of a circle of their own. The best
   person in there does the same, one degree further out, to the sixth.
   draw(t) works out the whole picture from t alone, so nothing can drift.
   The world is measured in rows (1 = from one row of people to the next) with You at 0,0.
   The view is a scale and where You stand. It steps back, one degree after another, holds on the whole map,
   then comes home to your circle and sets off again. */
(() => {
  'use strict';
  const root = document.getElementById('loop'); if (!root) return;
  const $ = (id) => document.getElementById('loop-' + id);
  const canvas = $('stage'), pen = canvas.getContext('2d'), words = [...$('steps').children], bar = $('bar'), bar2 = $('bar2');
  const track = $('track'), tell = $('tell'), big = $('big'), line = $('line'), small = $('small'), again = $('again'), labels = $('labels');

  const TAU = Math.PI * 2, INK = '#0d0d11', PAGE = '#f4f5fc', WHITE = '#ffffff', GREY = '#cbcedb', QUIET = '#8b8c96';
  const TIER = { S: '#ffd700', A: '#9b59b6', B: '#3498db', C: '#4caf63', D: '#a4afba' };
  const DOT = 0.39, PITCH = 1.02, WALL = 0.42, YOU = 1.95, SIDE = 0.8;   // SIDE: the thirteen are drawn a little smaller than the chain

  const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
  const lerp = (a, b, u) => a + (b - a) * u;
  const seg = (t, [a, b]) => clamp((t - a) / (b - a));
  const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (2 - 2 * x) ** 3 / 2);
  const calm = (x) => (1 - Math.cos(Math.PI * x)) / 2;
  const out = (x) => 1 - (1 - x) ** 3;
  const during = (t, [a, b], q) => Math.min(ease(seg(t, [a, a + q])), 1 - ease(seg(t, [b, b + q])));
  const len = (x, y) => Math.sqrt(x * x + y * y);
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const pale = (h, u) => (u <= 0 ? h : `rgb(${rgb(h).map((v) => Math.round(lerp(v, 255, u)))})`);

  /* ---------- the clock, in seconds ---------- */
  const ROUND = [0, 11.6, 14.7, 16.8, 18.65, 20.3];        // when each time round begins, and the last one ends
  const STEP = [[0, 1.9, 4, 7.9], [0, 1.45, 1.92, 2.65], ...[2, 3, 4].map((k) => [0, 0.2, 0.42, 0.75].map((u) => u * (ROUND[k + 1] - ROUND[k])))];
  const END = ROUND[5], LEN = 20.9, WREN = 6, YOURS = 10.3;   // WREN: the way in is named. YOURS: Wren is one of yours
  const HOME = [LEN + 5, LEN + 6.7], AGAIN = 1.75;          // HOME: back to your circle. AGAIN: where the next time round picks up, your circle full
  const step = (k, i) => (i > 3 ? ROUND[k + 1] : ROUND[k] + STEP[k][i]);

  let data, C, last, others, all, wires, beats, tags, view, back, stage, talk, W = 0, H = 0, dpr = 1, tall = false, scored = false;

  /* ---------- how one circle's people sit: the tightest rows there are, strongest in the middle ---------- */
  function rows(o, inner, wall) {
    o.n = o.people.length; o.wall = wall; o.R = 1e9;
    for (let k = 1; k < 8; k++) {
      const r = Math.max(inner, ((o.n * PITCH) / TAU - (k * (k - 1)) / 2) / k), R = r + k - 1 + DOT + 0.1 + wall;
      if (R < o.R) { o.R = R; o.radii = Array.from({ length: k }, (_, i) => r + i); }
    }
    const sum = o.radii.reduce((a, b) => a + b); o.counts = o.radii.map((r) => Math.floor((o.n * r) / sum));
    for (let rest = o.n - o.counts.reduce((a, b) => a + b), k = o.radii.length - 1; rest > 0; rest--, k = (k || o.radii.length) - 1) o.counts[k]++;
  }
  /* Whoever leaves sits facing the way they'll go, with a gap between people in front of them in every row.
     The weakest take the seats furthest from any line, so no line ever seems to lead to one of them. */
  function sit(o, face, lines) {
    let i = 0; o.seats = [];
    o.counts.forEach((c, k) => {
      const d = TAU / c, spare = Array.from({ length: c }, (_, j) => face + (j + (k ? 0.5 : -(o.pick || 0))) * d), weak = k === o.counts.length - 1 ? o.people.split('D').length - 1 : 0;
      const off = (a) => Math.min(...lines.map((b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))))), back = [...spare].sort((a, b) => off(b) - off(a)).slice(0, weak);
      const strong = o.people.slice(i, i + c - weak), rest = [...o.people.slice(i + c - weak, i + c)]; let j = 0;
      for (const a of spare) { const tier = back.includes(a) ? rest.pop() : strong[j++]; o.seats.push({ i: i++, k, tier, r: o.radii[k], a, x: Math.cos(a) * o.radii[k], y: Math.sin(a) * o.radii[k], turn: (((a / TAU + 0.25) % 1) + 1) % 1 }); }
    });
  }

  /* ---------- who's in it, and when each thing happens to them ---------- */
  function cast() {
    const [bodhi, ...rest] = data.circles, at = (k, i, u) => lerp(step(k, i), step(k, i + 1), u);
    C = [{ people: data.mine, me: true, a0: YOU, a1: YOU, open: [0, 0.5], fill: [0.36, 1.3], grow: [0, 1], pick: bodhi.who }];
    C.push({ people: bodhi.people, name: bodhi.name, before: bodhi.before, after: bodhi.after, pick: data.next.at, a0: 1, a1: 1.75,
      leave: [2.1, 2.95], open: [2.85, 3.3], fill: [3.2, 3.8], rank: [4.05, 4.6], grow: [4.6, 5.3], key: [step(0, 3), YOURS] });
    data.beyond.forEach((people, j) => { const k = j + 1; C.push({ people, name: j ? '' : data.next.name, a0: 1, a1: 1.3,
      open: k === 1 ? [ROUND[1] + 0.05, ROUND[1] + 0.7] : [at(k, 0, 0), at(k, 0, 1)], fill: [at(k, 1, 0), at(k, 1, 1)], rank: [at(k, 2, 0), at(k, 2, 0.5)], grow: [at(k, 2, 0), at(k, 2, 0.6)], key: [at(k, 3, 0), at(k, 3, 1)] }); });
    last = { a0: 1, R: 1, open: [99, 100] };
    [...C.slice(2), last].forEach((o, k) => { o.leave = k ? [at(k, 2, 0.45), at(k, 3, 0.05)] : [WREN + 0.3, WREN + 1.2]; o.link = k ? [at(k, 3, 0), at(k, 3, 0.8)] : [YOURS - 1, YOURS - 0.2]; });
    others = rest.map((o) => ({ ...o, side: true, a0: 0.75, a1: 1.15 + (o.after - 8.3) * 0.22 }));
    others.forEach((o) => { o.shares = Object.entries(o.known).map(([n, many]) => ({ q: +n ? others[n - 1] : C[1], many })); });
    all = [...C, ...others];
    all.forEach((o) => { rows(o, o.a1 + DOT + (o.me ? 0.35 : o.side ? 0.07 : 0.35), o.me ? 0.3 : WALL); o.R *= o.side ? SIDE : 1; });
  }

  /* ---------- where the circles go ---------- */
  /* The chain, setting off at angle `a` and ending `far` along. Each circle is a little further round than the
     one before, so the line from you to it is never blocked. */
  function chain(a0, far) {
    const list = [...C.slice(1), last], share = !tall && H < 480 ? [0.9, 0.9, 1, 1, 1] : [0.15, 0.25, 1, 1.2, 1.2];   // in a short window the names need the room
    const build = (more) => {
      let a = a0, d = C[0].R + C[1].R + 1.4 + more * share[0]; const spots = [];
      list.forEach((o, i) => {
        if (i) { const p = list[i - 1], off = p.R + (tall ? 1.1 : 0.8), hop = p.R + o.R + (o === last ? 2 : 1.4 + more * share[i]); a -= Math.asin(Math.min(1, off / d)); d = Math.sqrt(d * d - off * off) + Math.sqrt(hop * hop - off * off); }
        const x = Math.cos(a) * d, y = Math.sin(a) * d; spots.push(tall ? { x: y, y: x, r: o.R } : { x, y, r: o.R });
      });
      return spots;
    };
    const end = (s) => Math.max(...s.map((q) => (tall ? q.y : q.x) + q.r));
    let lo = 0, hi = 10; if (end(build(lo)) > far || end(build(hi)) < far) return null;
    for (let i = 0; i < 16; i++) { const m = (lo + hi) / 2; if (end(build(m)) > far) hi = m; else lo = m; }
    return build(lo);
  }

  /* The thirteen, pushed apart until none of them touches anything and the line from you to each is clear.
     Says how far from that it still is. */
  function settle(P, radii, spots, box, keep, gap, side, tries) {
    const n = radii.length, solid = [{ x: 0, y: 0, r: C[0].R + 1.2 - gap }, ...spots], lines = []; let worst = 0, before = 1e9, p0 = solid[0];
    for (const c of spots) { lines.push([0, 0, c.x, c.y, 0.35], [p0.x, p0.y, c.x - p0.x, c.y - p0.y, 0]); p0 = c; }
    const off = (v) => { if (v > worst) worst = v; };
    for (let k = 0; k < tries; k++) {
      worst = 0; const pull = k < tries * 0.6 ? 0.04 : 0;
      for (let i = 0; i < n; i++) {
        const p = P[i], R = radii[i]; let d = len(p.x, p.y); p.x -= (p.x / d) * pull; p.y -= (p.y / d) * pull;
        for (let j = 0; j < i; j++) { const q = P[j], dx = q.x - p.x, dy = q.y - p.y, v = R + radii[j] + gap; d = dx * dx + dy * dy; if (d < v * v) { d = Math.sqrt(d) || 1e-6; off(v - d); const m = (v - d) / 2 / d; p.x -= dx * m; p.y -= dy * m; q.x += dx * m; q.y += dy * m; } }
        for (const c of solid) { const dx = p.x - c.x, dy = p.y - c.y, v = R + c.r + gap; d = dx * dx + dy * dy; if (d < v * v) { d = Math.sqrt(d) || 1e-6; off(v - d); p.x += dx * (v / d - 1); p.y += dy * (v / d - 1); } }
        for (const l of lines) { const dx = p.x - l[0], dy = p.y - l[1], u = clamp((dx * l[2] + dy * l[3]) / (l[2] * l[2] + l[3] * l[3])), ex = dx - u * l[2], ey = dy - u * l[3], v = R + side + l[4]; d = ex * ex + ey * ey; if (d < v * v) { d = Math.sqrt(d) || 1e-6; off(v - d); p.x += ex * (v / d - 1); p.y += ey * (v / d - 1); } }
        for (const b of keep) {
          const dx = p.x - clamp(p.x, b[0], b[2]), dy = p.y - clamp(p.y, b[1], b[3]), v = R + b[4]; d = dx * dx + dy * dy; if (d >= v * v) continue;
          if (d > 0) { d = Math.sqrt(d); off(v - d); p.x += dx * (v / d - 1); p.y += dy * (v / d - 1); } else { const l = p.x - b[0] + v, u = p.y - b[1] + v; off(Math.min(l, u)); if (l < u) p.x -= l; else p.y -= u; }
        }
        const L2 = p.x * p.x + p.y * p.y, L = Math.sqrt(L2);   // the line from you to this one, against everyone nearer
        for (let j = 0; j < n + spots.length; j++) {
          if (j === i) continue; const q = j < n ? P[j] : spots[j - n], u = q.x * p.x + q.y * p.y; if (u <= 0 || u >= L2) continue;
          const e = (q.y * p.x - q.x * p.y) / L, v = (j < n ? radii[j] : q.r) + side - Math.abs(e); if (v <= 0) continue; off(v);
          const m = ((e < 0 ? -v : v) / L) * (j < n ? 0.5 : 1), mx = -p.y * m, my = p.x * m; p.x -= mx; p.y -= my; if (j < n) { q.x += mx; q.y += my; }
        }
        const bx = clamp(p.x, box[0] + R, box[2] - R) - p.x, by = clamp(p.y, box[1] + R, box[3] - R) - p.y; if (bx || by) { off(Math.max(Math.abs(bx), Math.abs(by))); p.x += bx; p.y += by; }
      }
      if (k >= tries * 0.6 && worst < 0.04) break;
      if (k % 40 === 39) { if (k >= tries * 0.4 && worst > before * 0.9 && worst > 0.15) break; before = worst; }
    }
    return worst;
  }

  /* The biggest last picture that holds everyone. Yields between tries, so it never holds the page up.
     With no room for the names (a very small window), it does without them. On a phone Bodhi stays well under
     you, so the first two can be big. */
  function* arrange(tag) {
    const radii = others.map((o) => o.R), bySize = radii.map((_, i) => i).sort((a, b) => radii[a] - radii[b]), wide = stage[2] - stage[0], high = stage[3] - stage[1];
    const clash = (b, s) => s.some((q) => len(q.x - clamp(q.x, b[0], b[2]), q.y - clamp(q.y, b[1], b[3])) < q.r + 0.05);
    const most = tall ? high / 60 : Math.min(wide / 68, high / 36);
    for (const named of [true, false]) for (let g = most; g > (named ? most * 0.45 : 0.5); g *= 0.97) {
      const long = (tall ? high : wide) / g, across = (tall ? wide : high) / g;
      for (const room of tall ? [15, 17, 19, 21.5, 24] : [24, 21, 18, 15.5]) for (let a = 0.4; a < (tall ? 0.95 : 1.3); a += 0.08) {
        const spots = chain(a, long - room); if (!spots) continue;
        const names = !named ? [] : spots.slice(0, 5).map((q) => (tall ? [q.x + q.r, q.y - tag.h / 2 / g, q.x + q.r + tag.w / g, q.y + tag.h / 2 / g, 0.5] : [q.x - tag.w / 2 / g, q.y + q.r, q.x + tag.w / 2 / g, q.y + q.r + tag.h / g, 1.5]));
        if (names.some((b, i) => clash(b, spots.filter((_, j) => j !== i)))) continue;
        const boxes = [...spots.map((q) => [q.x - q.r, q.y - q.r, q.x + q.r, q.y + q.r]), ...names], lo = tall ? 0 : 1;
        const e0 = Math.min(-C[0].R, ...boxes.map((b) => b[lo])), e1 = Math.max(C[0].R, ...boxes.map((b) => b[lo + 2])); if (e1 - e0 > across) continue;
        for (const f of tall ? [0.5, 0.2, 0.8] : [0.25, 0.5, 0.75, 1]) {
          const free = stage[lo] + ((across - e1 + e0) * f - e0) * g, ox = tall ? free : stage[0] + room * g, oy = tall ? stage[1] + room * g : free;
          const tells = tall ? [] : [[(talk.l - ox) / g, (talk.t - oy) / g, 1e3, 1e3, 0.5]]; if (boxes.some((b) => tells.some((q) => b[2] > q[0] && b[3] > q[1]))) continue;
          const box = [(stage[0] - ox) / g, (stage[1] - oy) / g, (stage[2] - ox) / g, (stage[3] - oy) / g], way = tall ? -1 : 1;
          const a0 = Math.atan2(spots[0].y, spots[0].x) + way * 0.5, a1 = Math.atan2(spots[5].y, spots[5].x) + way * (TAU - 0.3);
          for (let v = 0; v < 4; v++) {
            const P = [];                                  // to begin with: all the way round, one near and small, the next far and big
            for (let i = 0; i < 13; i++) {
              const who = bySize[i % 2 ? 7 + ((((i - 1) / 2) * [5, 1][v % 2]) % 6) : ((i / 2) * (v + 1)) % 7], b = lerp(a0, a1, (i + 0.5) / 13), c = Math.cos(b), s = Math.sin(b), r = radii[who];
              const reach = Math.min(...[[c, 0], [s, 1]].map(([m, j]) => (m > 0 ? (box[j + 2] - r) / m : m < 0 ? (box[j] + r) / m : 1e9))), d = Math.max(11, Math.min(reach, (i + v) % 2 ? 20 : 13));
              P[who] = { x: c * d, y: s * d };
            }
            const worst = settle(P, radii, spots, box, [...names, ...tells], 0.8, 0.75, 160); yield;
            if (worst > 0.12) continue;
            /* It fits. Now give everyone as much air as there is. */
            let best = P; for (let air = 0.2; air < 1.5; air += 0.2) { const Q = best.map((p) => ({ ...p })); if (settle(Q, radii, spots, box, [...names, ...tells], 0.8 + air, 0.75 + air / 2, 160) > 0.08) break; best = Q; yield; }
            return { g, ox, oy, spots, side: best, names };
          }
        }
      }
    }
  }

  const cross = (a, b) => { const s = (l, x, y) => Math.sign((l[2] - l[0]) * (y - l[1]) - (l[3] - l[1]) * (x - l[0])); return s(a, b[0], b[1]) !== s(a, b[2], b[3]) && s(b, a[0], a[1]) !== s(b, a[2], a[3]); };
  const far = (s, x, y) => { const dx = s[2] - s[0], dy = s[3] - s[1], u = clamp(((x - s[0]) * dx + (y - s[1]) * dy) / (dx * dx + dy * dy)); return len(x - s[0] - u * dx, y - s[1] - u * dy); };

  /* Circles that found the same people are joined too, wherever a short line can go without crossing anything. */
  function weave(names) {
    const kept = [...C.slice(1), last, ...others].map((o) => [0, 0, o.x, o.y]), pairs = []; [...C.slice(1), last].reduce((p, o) => { kept.push([p.x, p.y, o.x, o.y]); return o; });
    wires = [];
    others.forEach((o) => o.shares.forEach(({ q, many }) => pairs.push({ o, q, many, d: len(o.x - q.x, o.y - q.y) - o.R - q.R })));
    pairs.sort((a, b) => a.d - b.d).forEach(({ o, q, d }) => {
      const s = [o.x, o.y, q.x, q.y]; if (d > 7 || all.some((c) => c !== o && c !== q && far(s, c.x, c.y) < c.R + 0.5) || names.some((b) => far(s, (b[0] + b[2]) / 2, (b[1] + b[3]) / 2) < 2)) return;
      /* Lines that share an end don't cross; any other pair mustn't. */
      const trim = (l) => [lerp(l[0], l[2], 0.02), lerp(l[1], l[3], 0.02), lerp(l[2], l[0], 0.02), lerp(l[3], l[1], 0.02)];
      if (!kept.some((k) => cross(trim(k), trim(s)))) { wires.push({ o, q }); kept.push(s); }
    });
  }

  /* Whoever of the thirteen is furthest left goes on out along their own line until they stand on the margin. */
  function reachMargin(edge) {
    const o = others.reduce((p, q) => (q.x - q.R < p.x - p.R ? q : p)), m = (edge + o.R) / o.x, x = o.x * m, y = o.y * m;
    if (m > 1 && others.every((q) => q === o || (len(q.x - x, q.y - y) > q.R + o.R + 0.7 && far([0, 0, q.x, q.y], x, y) > o.R + 0.4))) { o.x = x; o.y = y; }
  }

  /* ---------- the layout ---------- */
  let turn = 0;
  async function layout() {
    const mine = ++turn, box = root.getBoundingClientRect(), rel = (e) => { const r = e.getBoundingClientRect(); return { l: r.left - box.left, t: r.top - box.top, r: r.right - box.left, b: r.bottom - box.top }; };
    const w = box.width, h = box.height; H = h; tall = matchMedia('(max-width: 700px), (max-aspect-ratio: 1/1)').matches;
    const rail = rel(track), foot = rel(small), top = rail.b + (tall ? 12 : h * 0.024), m = rail.l;
    talk = rel(tell); stage = tall ? [m, top, w - m, talk.t - 8] : [m, top, w - m, foot.t - h * 0.018]; const long = !tall && h >= 760;
    if (!tall) { talk.l -= 26; talk.t -= 8; }
    const job = arrange(tall ? { w: w < 380 ? 82 : 86, h: 40 } : { w: h < 480 ? 84 : 112, h: long ? 46 : 27 });
    let found, from = performance.now();
    for (;;) {
      const next = job.next(); if (next.done) { found = next.value; break; }
      if (performance.now() - from > 7) { await new Promise((r) => setTimeout(r)); if (mine !== turn) return false; from = performance.now(); }
    }

    W = w; dpr = Math.min(window.devicePixelRatio || 1, 2.5); canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    words.forEach((e) => { const r = rel(e); e.x = r.l - rail.l; e.w = r.r - r.l; });
    const list = [...C.slice(1), last]; Object.assign(C[0], { x: 0, y: 0 });
    list.forEach((o, i) => { Object.assign(o, { x: found.spots[i].x, y: found.spots[i].y, from: C[i] }); C[i].next = o; });
    others.forEach((o, i) => Object.assign(o, { x: found.side[i].x, y: found.side[i].y, from: C[0] }));
    if (!tall) reachMargin((stage[0] - found.ox) / found.g);
    weave(found.names);
    scored = Math.min(...others.map((o) => o.a1)) * SIDE * found.g > 10.5;   // room for a score in every one of them, or it's left out of them all

    /* Who sits where. */
    const face = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
    for (const c of all) {
      const ends = c.me ? [...list, ...others] : [C[0], c.next, c.from, ...wires.flatMap((q) => (q.o === c ? [q.q] : q.q === c ? [q.o] : []))].filter(Boolean);
      sit(c, face(c, c.next || C[0]), ends.map((o) => face(c, o))); c.gone = new Map();
    }
    list.forEach((o) => { o.seat = o.from.seats[o.from.pick || 0]; o.from.gone.set(o.seat, o); });
    const n0 = C[0].counts[0], round = (o) => (((face(C[0], o) - C[0].seats[0].a) % TAU) + TAU) % TAU; let s = 0;
    [...others].sort((a, b) => round(a) - round(b)).forEach((o, i) => { s = Math.min(Math.max(s + 1, Math.round((round(o) / TAU) * n0)), n0 - others.length + i); o.seat = C[0].seats[s]; C[0].gone.set(o.seat, o); });

    look(found, long ? 46 : 27);
    schedule();
    script(long, found.names.length);
    return true;
  }

  /* The view: your circle against the left margin and the top line; the same corner, further back, for Bodhi and
     Wren; then one slow step back to the last picture. On a phone the first two are centred. */
  function look(found, named) {
    const R = C[0].R, one = C[1], two = C[2], under = 46, wide = stage[2] - stage[0], high = stage[3] - stage[1];
    const first = (g) => {
      if (!tall) return { g, ox: stage[0] + R * g, oy: stage[1] + R * g };
      const l = Math.min(-R, two.x - two.R), r = Math.max(one.x + one.R, two.x + two.R + 48 / g), b = two.y + two.R;
      return { g, ox: (stage[0] + stage[2] - (l + r) * g) / 2, oy: (stage[1] + stage[3] + (R - b) * g) / 2, w: (r - l) * g, h: (b + R) * g };
    };
    const clear = (v) => {
      if (tall) return v.w <= wide && v.h <= high;
      return [one, two].every((o) => { const x = v.ox + o.x * v.g, y = v.oy + o.y * v.g, r = Math.max(o.R * v.g, 76), b = y + o.R * v.g + under; return b <= stage[3] && (x + r <= talk.l || b <= talk.t); });
    };
    const g0 = Math.min(wide, high, tall ? 1e9 : talk.l - stage[0]) / (2 * R), k0 = tall ? { g: g0, ox: (stage[0] + stage[2]) / 2, oy: (stage[1] + stage[3]) / 2 } : first(g0);
    let k1 = first(g0); while (k1.g > found.g && !clear(k1)) k1 = first(k1.g * 0.99);
    const between = (a, b, u) => { const g = a.g * (b.g / a.g) ** u, v = Math.abs(b.g - a.g) < 1e-3 ? u : (g - a.g) / (b.g - a.g); return { g, ox: lerp(a.ox, b.ox, v), oy: lerp(a.oy, b.oy, v) }; };
    view = (t) => (t > HOME[0] ? between(found, k0, calm(seg(t, [HOME[0] + 0.3, HOME[1]]))) : t < back[0] ? between(k0, k1, ease(seg(t, [one.leave[0] - 0.1, one.leave[1] + 0.05]))) : between(k1, found, calm(seg(t, back))));
    /* As slowly as it can go and still have every circle in full view, clear of the words, and named before the next one opens. */
    const always = (o) => { for (let t = o.leave[0]; t < back[1]; t += 0.15) if (!seen(o, t)) return false; return true; };
    for (let end = ROUND[4] - 0.15; end > ROUND[1] + 2.6; end -= 0.2) { back = [ROUND[1], end]; if ([...C.slice(3), last].every(always) && C.slice(3).every((o) => once(o, o.fill[0], named) < o.key[1] - 0.3)) break; }
  }
  const seen = (o, t, name = 0) => { const v = view(t), x = v.ox + o.x * v.g, y = v.oy + o.y * v.g, r = o.R * v.g; return x - r > stage[0] - 1 && x + r < stage[2] + 1 && y - r > stage[1] - 1 && y + r < stage[3] + 1 && (tall || (x + r < talk.l || y + r < talk.t) && (!name || x + 47 < talk.l || y + r + name < talk.t + 1)); };
  const once = (o, t, name) => { while (t < END - 1 && !seen(o, t, name)) t += 0.1; return t; };   // from when it can be seen

  /* The thirteen set off one after another, each as soon as there's room for it. */
  function schedule() {
    others.forEach((o) => { o.room = once(o, ROUND[1]); });
    const from = step(1, 1), gap = (END - 1.35 - from) / 12, line2 = [...others]; let turnOf = 0;
    /* Of those with room, whoever is furthest round from the last one goes next, so they come out on all sides. */
    for (let i = 0, at = null; i < 13; i++) {
      const t = from + i * gap; line2.sort((a, b) => a.room - b.room); const free = line2.filter((o) => o.room < t + 0.35), pool = free.length ? free : [line2[0]];
      const o = at ? pool.reduce((p, q) => (len(q.x / len(q.x, q.y) - at.x / len(at.x, at.y), q.y / len(q.x, q.y) - at.y / len(at.x, at.y)) > len(p.x / len(p.x, p.y) - at.x / len(at.x, at.y), p.y / len(p.x, p.y) - at.y / len(at.x, at.y)) ? q : p)) : pool[0];
      line2.splice(line2.indexOf(o), 1); at = o; const s = Math.max(t, o.room - 0.35, turnOf); turnOf = s + 0.2;
      Object.assign(o, { leave: [s, s + 0.55], open: [s + 0.5, s + 0.85], fill: [s + 0.68, s + 0.95], rank: [s + 0.9, s + 1.12], grow: [s + 1.05, s + 1.35] });
    }
    for (const q of wires) { const t = Math.max(q.o.open[1], q.q.open[1]); q.at = [t, t + 0.35]; }
  }

  /* ---------- what's said ---------- */
  function script(long, named) {
    const b = data.circles[0], first = b.name.split(' ')[0], wren = data.next.name.split(' ')[0], mine = data.mine.length, NTH = ['2nd', '3rd', '4th', '5th', '6th'];
    beats = [
      [0.34, count, 'your connections,\nstrongest nearest you.'],
      [step(0, 1), () => first, `is connected to\n${b.all} more people.`],
      [step(0, 2), (t) => score(C[1], t), (t) => `${first}’s score${t < C[1].grow[0] ? '.' : `, up from ${b.before}.\nA catalyst.`}`],
      [WREN, () => wren, `is your first way into\n${data.next.job.split(', ').pop()}.`],
      [step(0, 3), () => first, `is your key. You and ${wren}\nare both connected to ${first}.`],
      [YOURS, () => mine + 1, `Now ${wren}\nis one of yours.`],
      [ROUND[1], () => 'Again', `from ${wren}’s circle,\none degree further.`],
      ...data.beyond.map((p, j) => [j ? ROUND[j + 1] : step(1, 1), () => NTH[j + 1], `degree. ${p.length} more people.\nMore of your circle opens too.`]),
      [END, count, `people on your map.\nYou started with ${mine}.`],
    ];
    labels.textContent = ''; tags = [];
    const add = (o, from, to, text, more, where) => { const d = document.createElement('div'), h = document.createElement('b'), s = document.createElement('span'); h.textContent = text; d.append(h, s); labels.append(d); if (where === 'beside') d.style.textAlign = 'left'; tags.push({ o, from, to, more, where, d, s, w: d.offsetWidth }); };
    const second = [C[1], ...others], room2 = long || tall;   // room2: room for a second line under a degree
    const reached = (t) => { const k = second.filter((c) => shown(c, t)).length, n = second.reduce((a, c) => a + shown(c, t), 0); return k > 1 ? `${n} in ${k} circles` : `${n} people`; };
    add(C[1], C[1].open[1], ROUND[1], tall ? first : b.name, tall ? null : () => `${b.all} people, 2nd degree`, tall ? 'over' : 'under');
    add(C[2], C[2].leave[1], ROUND[2], tall ? wren : data.next.name, tall ? null : (t) => (t < C[2].open[1] ? '' : `${C[2].n} people, 3rd degree`), tall ? 'beside' : 'under');
    if (named) NTH.forEach((d, j) => {
      const o = C[j + 1], more = !room2 ? null : j ? () => `${o.n} people` : tall ? null : reached;
      add(o, j === 0 ? ROUND[1] : j === 1 ? ROUND[2] : once(o, o.fill[0], long ? 46 : 27), 99, `${d} degree`, more, tall ? 'beside' : 'under');
    });
  }
  const score = (c, t) => lerp(c.before, c.after, out(seg(t, c.grow))).toFixed(1).replace('.0', '');

  /* When someone appears: yours one after another, everyone else as the hand goes past them, or all together for the thirteen. */
  const born = (c, s) => (c.me ? lerp(...c.fill, s.i / c.n) : c.side ? lerp(...c.fill, s.k / 3) : lerp(...c.fill, s.turn));
  const shown = (c, t) => { let n = 0; for (const s of c.seats) if (t >= born(c, s)) n++; return n; };
  const count = (t) => all.reduce((n, c) => n + shown(c, t), 0);

  /* ---------- the picture ---------- */
  const core = (c, t) => (c.open[0] > 90 ? c.a0 : lerp(c.a0, c.a1, ease(seg(t, c.grow)))) * (c.side ? SIDE : 1);
  /* Someone on the way out: along their own line, and only growing once they're clear of everyone. */
  function mover(o, t) {
    const f = o.from, end = len(o.x - f.x, o.y - f.y), way = Math.atan2(o.y - f.y, o.x - f.x), u = ease(seg(t, o.leave)), d = lerp(o.seat.r, end, u);
    let swing = (way - o.seat.a) % TAU; if (swing > Math.PI) swing -= TAU; if (swing < -Math.PI) swing += TAU;
    const a = o.seat.a + swing * clamp((d - o.seat.r) / (f.R - o.seat.r)), rim = f.R + 0.3, r = lerp(lerp(DOT, 0.56, ease(seg(t, [o.leave[0] - 0.3, o.leave[0]]))), core(o, 0), out(clamp((d - rim) / Math.max(0.5, end - rim))));
    return { x: f.x + Math.cos(a) * d, y: f.y + Math.sin(a) * d, r, d, moved: d - o.seat.r, out: d > f.R + 0.3 };
  }

  function draw(now) {
    const t = clamp(now, 0, LEN), home = seg(now, HOME);
    const { g, ox, oy } = view(now), X = (x) => ox + x * g, Y = (y) => oy + y * g, list = [...C.slice(1), last];
    pen.setTransform(dpr, 0, 0, dpr, 0, 0); pen.fillStyle = PAGE; pen.fillRect(0, 0, W, H);
    const disc = (x, y, r, colour) => { if (r <= 0) return; pen.fillStyle = colour; pen.beginPath(); pen.arc(X(x), Y(y), r * g, 0, TAU); pen.fill(); };
    const rule = (x0, y0, x1, y1, w, colour) => { pen.strokeStyle = colour; pen.lineWidth = w; pen.beginPath(); pen.moveTo(X(x0), Y(y0)); pen.lineTo(X(x1), Y(y1)); pen.stroke(); };
    const thin = tall ? 1.25 : 1.5, thick = Math.max(4, 0.32 * g);

    /* Every line first, so circles stand on them: the quiet web, then the chain, then the one thick line to each you connect with.
       While the words say you and Wren are both connected to Bodhi, those two lines are the ones to see: yours, then Wren's. */
    const shared = (o) => { const i = list.indexOf(o); return o.side || i > 1 ? 0 : during(t, [C[1].key[0] + 0.15 + i * 0.5, C[1].key[1]], 0.35); };
    for (const { o, q, at } of wires) if (t > at[0]) { const u = ease(seg(t, at)); rule(o.x, o.y, lerp(o.x, q.x, u), lerp(o.y, q.y, u), thin, QUIET); }
    for (const o of [...others, ...list]) if (t > o.leave[0]) { const p = mover(o, t); rule(o.from.x, o.from.y, p.x, p.y, lerp(thin, tall ? 3 : 4, shared(o)), o.side ? QUIET : INK); }
    for (const o of list) if (o.link && t > o.link[0]) { const d = len(o.x, o.y), b = lerp(C[0].R - 0.1, d, out(seg(t, o.link))) / d; rule(0, 0, o.x * b, o.y * b, thick, INK); }

    /* Whoever is on the way: behind the circles once they're out, over the others while they're still in. */
    const travel = (o, outside) => { if (t <= o.leave[0] - 0.3 || (o !== last && t >= o.open[0])) return; const p = mover(o, t); if (p.out === outside) disc(p.x, p.y, p.r, TIER.S); };
    for (const o of [...others, ...list]) travel(o, true);

    for (const c of all) if (c.me || t >= c.open[0]) circle(c, t, g, X, Y, disc, rule, travel);
    /* Home again: everything but your circle fades, before the view comes in and any of it could meet the words. Those who left your circle are back in their seats. */
    if (home) { pen.globalAlpha = ease(clamp(home / 0.28)); pen.fillStyle = PAGE; pen.fillRect(0, 0, W, H); pen.globalAlpha = 1; circle(C[0], t, g, X, Y, disc, rule, travel, ease(home)); }
    say(t, X, Y, g, home);
  }

  function circle(c, t, g, X, Y, disc, rule, travel, home = 0) {
    const k = c.side ? SIDE : 1, u = seg(t, c.open), a = core(c, t), edge = c.me ? INK : TIER.S, wall = c.wall * k;
    /* A dot swells into a solid disc, and the disc opens into a ring. Only the chain does that: the thirteen just grow, white with a gold rim. */
    const R = lerp(c.a0 * k, c.R, ease(clamp(u / 0.7)));
    const open = c.side ? R - wall : Math.min(lerp(c.a0, c.R - wall, ease(clamp((u - 0.3) / 0.7))), R - wall * u);
    disc(c.x, c.y, R, edge); if (open > a + 0.1) disc(c.x, c.y, open, WHITE);

    if (u >= 1 || c.me) {
      /* Everyone else fades while someone is chosen. The first time round, they do while the words are about the key, too. */
      const hush = c.me ? Math.max(during(t, [C[1].leave[0] - 0.3, C[1].leave[1] - 0.1], 0.3), during(t, C[1].key, 0.3)) : c === C[1] ? Math.max(during(t, [WREN - 0.05, C[2].leave[1] - 0.1], 0.3), during(t, c.key, 0.3)) : c.next ? during(t, [c.next.leave[0] - 0.1, c.next.leave[1] - 0.1], 0.15) * 0.7 : 0;
      const going = []; for (const o of c.gone.values()) if (t > o.leave[0] && t < o.leave[1]) { const p = mover(o, t), d = p.d; if (d < c.R + 1.2) going.push([p.x - c.x, p.y - c.y, (p.r + DOT + 0.12) * clamp(p.moved / 0.8) * clamp((c.R + 0.8 - d) / 0.9)]); }
      const wave = c.rank ? ease(seg(t, c.rank)) * (c.counts.length + 0.5) : 99, bins = {}, put = (key, x, y, r) => { if (r > 0) (bins[key] || (bins[key] = [])).push(x, y, r); };
      for (const s of c.seats) {
        const b = born(c, s); if (t <= b) continue;
        let { x, y } = s, r = DOT * out(clamp((t - b) / 0.22));
        if (c.me) { const v = lerp(c.R - c.wall - DOT - 0.05, s.r, out(clamp((t - b) / 0.4))) / s.r; x *= v; y *= v; }   // in from the rim to their row
        for (const [px, py, w] of going) { const dx = x - px, dy = y - py, d = len(dx, dy) || 1e-6, m = Math.sqrt(d * d + w * w) / d; x = px + dx * m; y = py + dy * m; }   // and out of the way
        if (going.length) { const d = len(x, y), most = c.R / k - c.wall - DOT - 0.04; if (d > most) { x *= most / d; y *= most / d; } }
        const o = c.gone.get(s);
        if (o && t > o.leave[0] - 0.3) { const v = clamp((mover(o, t).moved - 0.4) / 0.6); put('S', x, y, DOT * v); put('hole', x, y, DOT * 0.36 * v * (1 - home)); continue; }   // the seat they left
        const v = clamp((wave - s.k) / 0.6); if (v < 1) put('new', x, y, r); put(s.tier, x, y, r * v);
      }
      for (const key of ['new', 'S', 'A', 'B', 'C', 'D', 'hole']) if (bins[key]) {
        const v = bins[key]; pen.fillStyle = key === 'hole' ? WHITE : pale(key === 'new' ? GREY : TIER[key], hush * 0.74); pen.beginPath();
        for (let i = 0; i < v.length; i += 3) { const x = X(c.x + v[i] * k), y = Y(c.y + v[i + 1] * k), r = v[i + 2] * k * g; pen.moveTo(x + r, y); pen.arc(x, y, r, 0, TAU); }
        pen.fill();
      }
      /* the scan: one hand, once round */
      if (!c.me && !c.side && t > c.fill[0] && t < c.fill[1]) { const h = seg(t, c.fill) * TAU - TAU / 4, r = c.R - wall; rule(c.x, c.y, c.x + Math.cos(h) * r, c.y + Math.sin(h) * r, Math.max(2, 0.16 * g), INK); }
      for (const o of c.gone.values()) travel(o, false);
    }

    /* The one in the middle. An ink ring round whoever is the key, while they are. */
    if (c.key) { const v = during(t, c.key, 0.15); if (v > 0) disc(c.x, c.y, a + 0.3 * v, INK); }
    disc(c.x, c.y, a, edge);
    const write = (s, px, colour) => { pen.font = `800 ${px}px Manrope, sans-serif`; if ('letterSpacing' in pen) pen.letterSpacing = `${-0.045 * px}px`; pen.fillStyle = colour; pen.textAlign = 'center'; pen.textBaseline = 'alphabetic'; pen.fillText(s, X(c.x) - 0.02 * px, Y(c.y) + px * 0.355); };
    if (c.me) write('You', Math.max(10, a * g * 0.78), WHITE);
    else if (c.before && t >= (c.side ? c.rank[0] : c.open[1]) && (!c.side || scored)) { const s = score(c, t); write(s, a * g * (s.length > 3 ? 0.86 : s.length > 2 ? 0.98 : 1.14), INK); }
  }

  /* ---------- the words ---------- */
  function say(t, X, Y, g, home) {
    labels.style.opacity = 1 - clamp(home / 0.2); if (home > 0.3) t = AGAIN;   // on the way home the names go first, then it's your connections again
    let k = 0; while (k < 4 && t >= ROUND[k + 1]) k++;
    let i = 0; while (i < 3 && t >= step(k, i + 1)) i++;
    const done = t >= END, full = words[3].x + words[3].w;
    words.forEach((w, j) => { const on = done || j === i; if (w.on !== on) { w.on = on; w.classList.toggle('loop-on', on); } });

    /* The bar sets off just before the mark and lands just after. Past the last word it runs off the end and in again. */
    const lay = (e, x, w) => { e.style.transform = `translateX(${x.toFixed(2)}px) scaleX(${(Math.max(0, w) / 100).toFixed(4)})`; };
    const s0 = step(k, i), s1 = step(k, i + 1), near = t - s0 < s1 - t ? s0 : s1, to = near === s0 ? i : (i + 1) % 4, half = to === 0 ? 0.25 : Math.min(0.18, (s1 - s0) * 0.4);
    const u = near === 0 ? 1 : ease(clamp((t - near) / (2 * half) + 0.5)), a = words[(to + 3) % 4], b = words[to];
    if (home) { lay(bar, 0, lerp(full, words[0].w, ease(home))); lay(bar2, 0, 0); }
    else if (done || near === END) { const v = ease(clamp((t - END + 0.1) / 0.5)); lay(bar, words[3].x * (1 - v), lerp(words[3].w, full, v)); lay(bar2, 0, 0); }
    else if (to === 0 && near) { lay(bar, lerp(a.x, full + 8, u), a.w); lay(bar2, (u - 1) * (b.w + 8), b.w); }
    else { lay(bar, lerp(a.x, b.x, u), lerp(a.w, b.w, u)); lay(bar2, 0, 0); }

    let n = -1; while (n < beats.length - 1 && t >= beats[n + 1][0]) n++;
    const [is, what] = n < 0 ? ['', ''] : [String(beats[n][1](t)), typeof beats[n][2] === 'function' ? beats[n][2](t) : beats[n][2]];
    if (big.textContent !== is) big.textContent = is;
    if (line.textContent !== what) line.textContent = what;

    for (const l of tags) {
      const on = t >= l.from && t < l.to; if (l.on !== on) { l.on = on; l.d.style.visibility = on ? 'visible' : 'hidden'; } if (!on) continue;
      const more = l.more ? l.more(t) : ''; if (l.s.textContent !== more) l.s.textContent = more;
      const o = l.o, r = (t < o.open[0] ? o.a0 : lerp(o.a0, o.R, ease(clamp(seg(t, o.open) / 0.7)))) * g, x = X(o.x), y = Y(o.y);
      /* Beside a circle, but never past the margin: with no room there it sits lower down the rim, and comes up level as the view steps back. */
      const c = clamp((stage[2] - l.w - x) / (r + 7)), low = Math.sqrt(1 - c * c) * (r + 17);
      l.d.style.transform = l.where === 'under' ? `translate(${x.toFixed(2)}px,${(y + r + 5).toFixed(2)}px) translateX(-50%)` : l.where === 'over' ? `translate(${(x + r).toFixed(2)}px,${(y - r - 4).toFixed(2)}px) translate(-100%,-100%)` : `translate(${(x + (r + 7) * c).toFixed(2)}px,${(y + low).toFixed(2)}px) translateY(-50%)`;
    }
  }

  /* ---------- running it ---------- */
  let now = 0, then = 0, raf = 0, held = false, inView = false, ready = null;
  /* It goes round and round. For anyone who asked for less motion, it stands finished, and plays once when they press Play. */
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches; let played = !still;
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };
  const name = () => { const is = still && now >= LEN ? (played ? 'Play again' : 'Play') : held ? 'Play' : 'Pause'; if (again.textContent !== is) again.textContent = is; };
  const tick = (ms) => {
    raf = 0; now += Math.min(100, then ? ms - then : 0) / 1000; then = ms;
    if (still) now = Math.min(now, LEN); else if (now >= HOME[1]) now += AGAIN - HOME[1];
    if (now < LEN + 0.11 || now > HOME[0]) draw(now);        // in between, the whole map stands still
    if (still && now >= LEN) name(); else raf = requestAnimationFrame(tick);
  };
  const play = () => { if (view && inView && !held && !raf && !document.hidden && !(still && now >= LEN)) { then = 0; raf = requestAnimationFrame(tick); } };

  const setup = () => ready || (ready = (async () => {
    const here = document.getElementById('loop-data');
    [data] = await Promise.all([here ? JSON.parse(here.textContent) : fetch('../data.json').then((r) => r.json()), document.fonts.load('800 20px Manrope', 'You 0123')]);
    cast(); await layout(); if (still) now = LEN; draw(now); name();
    let w = root.clientWidth, h = root.clientHeight;
    addEventListener('resize', async () => { if (root.clientWidth === w && root.clientHeight === h) return; w = root.clientWidth; h = root.clientHeight; stop(); if (await layout()) { draw(now); play(); } });
    play();
  })());

  /* One button: Pause and Play. With less motion: Play, and Play again once it's over. */
  again.addEventListener('click', () => { played = true; if (still && now >= LEN) { now = 0; held = false; } else held = !held; inView = true; if (held) stop(); else play(); name(); });
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : play()));
  new IntersectionObserver((es, me) => { if (es.some((e) => e.isIntersecting)) { me.disconnect(); setup(); } }, { rootMargin: '100% 0px' }).observe(root);
  if (!still) new IntersectionObserver((es) => { inView = es[es.length - 1].intersectionRatio > 0.44; if (inView) play(); else stop(); }, { threshold: 0.45 }).observe(root);

  window.sixgreeLoop = { len: LEN, home: HOME, again: AGAIN, at: async (t) => { held = true; stop(); await setup(); now = t; draw(t); name(); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); } };
})();
