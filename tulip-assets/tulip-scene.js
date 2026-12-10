(() => {
  const TAU = Math.PI * 2;
  const cv = document.getElementById('gl');
  const gl = cv.getContext('webgl', { antialias: true, alpha: false, preserveDrawingBuffer: true });

  let _s = 20261211;
  function rand() { _s = (_s * 1664525 + 1013904223) >>> 0; return _s / 4294967296; }
  const rnd = (a, b) => a + rand() * (b - a);
  const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
  const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
  const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const norm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const LIGHT = norm([-0.42, 0.62, 0.66]);

  const PTS = [], HAIR = [], CONN = [];
  const surfSamples = [];
  function put(arr, p, midP, budP, c, budC, v, seed, flag, t0, tMid, t1) {
    arr.push(
      p[0], p[1], p[2],
      midP[0], midP[1], midP[2],
      budP[0], budP[1], budP[2],
      c[0], c[1], c[2],
      budC[0], budC[1], budC[2],
      v[0], v[1], v[2],
      seed, flag,
      t0, tMid, t1
    );
  }

  function frame(center, axis) {
    const Z = norm(axis);
    let X = cross([0, 1, 0], Z); if (Math.hypot(...X) < 1e-3) X = [1, 0, 0]; X = norm(X);
    const Y = cross(Z, X);
    return {
      pt: p => [center[0] + X[0] * p[0] + Y[0] * p[1] + Z[0] * p[2], center[1] + X[1] * p[0] + Y[1] * p[1] + Z[1] * p[2], center[2] + X[2] * p[0] + Y[2] * p[1] + Z[2] * p[2]],
      dir: p => [X[0] * p[0] + Y[0] * p[1] + Z[0] * p[2], X[1] * p[0] + Y[1] * p[1] + Z[1] * p[2], X[2] * p[0] + Y[2] * p[1] + Z[2] * p[2]],
    };
  }

  function cubicBez(p0, p1, p2, p3, t) {
    const m = 1 - t, m2 = m * m, t2 = t * t;
    return [
      m2 * m * p0[0] + 3 * m2 * t * p1[0] + 3 * m * t2 * p2[0] + t2 * t * p3[0],
      m2 * m * p0[1] + 3 * m2 * t * p1[1] + 3 * m * t2 * p2[1] + t2 * t * p3[1],
      m2 * m * p0[2] + 3 * m2 * t * p1[2] + 3 * m * t2 * p2[2] + t2 * t * p3[2],
    ];
  }

  function cubicTan(p0, p1, p2, p3, t) {
    const m = 1 - t;
    return norm([
      3 * m * m * (p1[0] - p0[0]) + 6 * m * t * (p2[0] - p1[0]) + 3 * t * t * (p3[0] - p2[0]),
      3 * m * m * (p1[1] - p0[1]) + 6 * m * t * (p2[1] - p1[1]) + 3 * t * t * (p3[1] - p2[1]),
      3 * m * m * (p1[2] - p0[2]) + 6 * m * t * (p2[2] - p1[2]) + 3 * t * t * (p3[2] - p2[2]),
    ]);
  }

  function petalSurface(o) {
    const N = 100, R = new Float32Array(N + 1), Zt = new Float32Array(N + 1), PH = new Float32Array(N + 1);
    let r = (o.r0 ?? 0.025) * o.L, z = 0;
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      const ph = o.phi0 + o.a1 * u + o.a2 * u * u;
      R[i] = r; Zt[i] = z; PH[i] = ph;
      r += Math.sin(ph) * o.L / N;
      z += Math.cos(ph) * o.L / N;
    }
    const ca = Math.cos(o.az), sa = Math.sin(o.az);
    const width = u => o.W * Math.pow(Math.sin(Math.PI * Math.pow(clamp(u, 0, 1), o.wPow ?? 0.82)), o.wExp ?? 0.68);
    function pos(u, v) {
      const uc = clamp(u, 0, 1), f = uc * N, i = Math.min(N - 1, f | 0), t = f - i;
      const rr = R[i] + (R[i + 1] - R[i]) * t, zz = Zt[i] + (Zt[i + 1] - Zt[i]) * t, ph = PH[i] + (PH[i + 1] - PH[i]) * t;
      const w = width(uc);
      const nr = -Math.cos(ph), nz = Math.sin(ph);
      const tw = o.tw * uc, ct = Math.cos(tw), st = Math.sin(tw);
      const rib = o.rib ? o.rib * Math.cos(v * Math.PI * 5.0) * (1 - v * v) : 0;
      const off = w * (-o.k * (v * v - 0.15)
        + o.ruf * Math.sin(uc * o.fr + o.ph + v * 1.6) * v * v * smooth(0.2, 0.75, uc)
        + rib
        - 0.05 * Math.exp(-(v * v) / 0.03));
      const sv = v * w;
      const sideAmt = sv * ct - off * st, nAmt = sv * st + off * ct;
      const rad = rr + nr * nAmt, zloc = zz + nz * nAmt, tang = sideAmt + o.bend * uc * uc * o.L;
      return [ca * rad - sa * tang, sa * rad + ca * tang, zloc];
    }
    function inner(u) { const i = Math.round(clamp(u, 0, 1) * N), ph = PH[i]; return [-Math.cos(ph) * ca, -Math.cos(ph) * sa, Math.sin(ph)]; }
    return { pos, width, inner };
  }

  const PAL = {
    crimson: { main: [0.86, 0.12, 0.30], edge: [0.97, 0.76, 0.82], deep: [0.56, 0.05, 0.18], bud: [0.68, 0.24, 0.32] },
    rose:    { main: [0.92, 0.42, 0.56], edge: [0.99, 0.82, 0.88], deep: [0.72, 0.22, 0.38], bud: [0.74, 0.44, 0.48] },
    blush:   { main: [0.96, 0.72, 0.78], edge: [0.99, 0.90, 0.92], deep: [0.88, 0.56, 0.62], bud: [0.78, 0.68, 0.58] },
  };

  const C = {
    budGreen: [0.34, 0.54, 0.20],
    leafDark: [0.08, 0.24, 0.07],
    leafMid: [0.18, 0.44, 0.13],
    leafBright: [0.30, 0.60, 0.18],
    stemPale: [0.82, 0.87, 0.68],
    stemGreen: [0.42, 0.62, 0.20],
    stemTop: [0.56, 0.72, 0.26],
    glassRim: [0.84, 0.90, 0.88],
    glassEdge: [0.64, 0.72, 0.70],
  };

  function addTulip(budFr, midFr, bloomFr, L, palName, isDouble, timing, nPts = 11500) {
    const pal = PAL[palName];
    const base = rnd(0, TAU);
    const [t0, tMid, t1] = timing;
    const rings = isDouble
      ? [{ n: 6, r0: 0.05, phi: [0.96, 1.14], a1: [-0.88, -0.68], w: 0.36, ruf: 0.08 },
         { n: 6, r0: 0.03, phi: [0.76, 0.92], a1: [-0.82, -0.62], w: 0.34, ruf: 0.09 },
         { n: 5, r0: 0.015, phi: [0.52, 0.68], a1: [-0.70, -0.52], w: 0.30, ruf: 0.07 }]
      : [{ n: 3, r0: 0.05, phi: [0.86, 1.00], a1: [-0.94, -0.78], w: 0.35, ruf: 0.035 },
         { n: 3, r0: 0.028, phi: [0.72, 0.86], a1: [-0.84, -0.68], w: 0.33, ruf: 0.035 }];

    const totalPetals = rings.reduce((s, r) => s + r.n, 0);
    const ptsPerPetal = Math.floor(nPts / totalPetals);

    rings.forEach((rg, rIdx) => {
      for (let i = 0; i < rg.n; i++) {
        const az = base + (i + rIdx * 0.45) * TAU / rg.n + rnd(-0.10, 0.10);
        const pLen = L * rnd(0.92, 1.06) * (1 - rIdx * 0.05);
        const pWid = pLen * rg.w * rnd(0.92, 1.08);
        const tw = rnd(-0.16, 0.16);
        const ph = rnd(0, TAU);

        const S_open = petalSurface({
          L: pLen, W: pWid, az, r0: rg.r0,
          phi0: rnd(rg.phi[0], rg.phi[1]),
          a1: rnd(rg.a1[0], rg.a1[1]),
          a2: rnd(-0.18, 0.02),
          tw, bend: rnd(-0.04, 0.04), k: rnd(0.28, 0.40),
          ruf: rg.ruf, fr: rnd(12, 18), ph, wPow: 0.80, wExp: 0.66,
        });

        const S_mid = petalSurface({
          L: pLen * 0.70, W: pWid * 0.64, az, r0: 0.012,
          phi0: 0.42, a1: -0.66, a2: -0.15,
          tw: tw * 0.25, bend: 0, k: 0.48,
          ruf: 0.01, fr: 8, ph, wPow: 0.85, wExp: 0.72,
        });

        const S_bud = petalSurface({
          L: pLen * 0.32, W: pWid * 0.40, az, r0: 0.008,
          phi0: 0.34, a1: -0.58, a2: -0.10,
          tw: 0, bend: 0, k: 0.52,
          ruf: 0.0, fr: 6, ph, wPow: 0.85, wExp: 0.75,
        });

        for (let pIdx = 0; pIdx < ptsPerPetal; pIdx++) {
          const u = Math.pow(rand(), 0.88), v = rnd(-1, 1), av = Math.abs(v);
          const P = S_open.pos(u, v), e = 0.005;
          const Pu = S_open.pos(u + e, v), Pv = S_open.pos(u, v + e);
          let nl = norm(cross([Pu[0] - P[0], Pu[1] - P[1], Pu[2] - P[2]], [Pv[0] - P[0], Pv[1] - P[1], Pv[2] - P[2]]));
          const ni = S_open.inner(u); if (nl[0] * ni[0] + nl[1] * ni[1] + nl[2] * ni[2] < 0) nl = [-nl[0], -nl[1], -nl[2]];
          let n = bloomFr.dir(nl);
          const W = bloomFr.pt(P);
          const Wmid = midFr.pt(S_mid.pos(u, v));
          const Wbud = budFr.pt(S_bud.pos(u, v));

          const front = n[2] > 0;
          if (!front) n = [-n[0], -n[1], -n[2]];

          const streak = 0.5 + 0.5 * Math.sin(v * 20.0 + u * 4.0 + ph);
          let col = mix3(pal.deep, pal.main, smooth(0.10, 0.55, u) * 0.7 + 0.3 * streak);
          col = mix3(col, pal.edge, Math.max(smooth(0.76, 1.0, av) * 0.85, smooth(0.84, 1.0, u) * 0.65));
          col = mix3(col, [0.85, 0.88, 0.66], (1 - smooth(0.0, 0.14, u)) * 0.75);

          const diff = Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]);
          const H = norm([LIGHT[0], LIGHT[1], LIGHT[2] + 1.0]);
          const spec = Math.pow(Math.max(0, n[0] * H[0] + n[1] * H[1] + n[2] * H[2]), 12) * 0.58;
          let sh = (0.42 + 0.82 * diff) * (0.64 + 0.36 * smooth(0, 0.22, u)) * rnd(0.90, 1.14);
          if (rand() < 0.08) sh *= 1.55;
          col = [
            Math.min(1, col[0] * sh + spec * 0.95),
            Math.min(1, col[1] * sh + spec * 0.92),
            Math.min(1, col[2] * sh + spec * 0.94),
          ];

          let budCol = mix3(C.budGreen, pal.bud, smooth(0.35, 0.95, u));
          budCol = [Math.min(1, budCol[0] * (0.45 + 0.65 * diff)), Math.min(1, budCol[1] * (0.45 + 0.65 * diff)), Math.min(1, budCol[2] * (0.45 + 0.65 * diff))];

          put(PTS, W, Wmid, Wbud, col, budCol, [0, 0, 0], rand(), 0, t0, tMid, t1);
          if (pIdx % 18 === 0) surfSamples.push({ W, Wmid, Wbud, t0, tMid, t1 });
        }

        const nHair = isDouble ? 110 : 180;
        for (let h = 0; h < nHair; h++) {
          const u = 0.10 + 0.90 * Math.pow(rand(), 0.85), v = rand() < 0.5 ? -1 : 1;
          const P = S_open.pos(u, v), Q = S_open.pos(Math.min(1.01, u + 0.03), v * 1.15);
          let d = norm([Q[0] - P[0], Q[1] - P[1], Q[2] - P[2]]);
          d = norm([d[0] + rnd(-0.35, 0.35), d[1] + rnd(-0.35, 0.35), d[2] + rnd(-0.35, 0.35)]);
          const len = pLen * rnd(0.015, 0.040);
          const W = bloomFr.pt(P), Wmid = midFr.pt(S_mid.pos(u, v)), Wbud = budFr.pt(S_bud.pos(u, v));
          const V = bloomFr.dir(d).map(x => x * len);
          const seed = rand();
          put(HAIR, W, Wmid, Wbud, pal.edge, C.budGreen, V, seed, 0, t0, tMid, t1);
          put(HAIR, W, Wmid, Wbud, [1.0, 0.96, 0.97], pal.edge, V, seed, 1, t0, tMid, t1);
        }
      }
    });
  }

  function addStem(p0, p1, p2, p3, rad, timing) {
    const [t0, tMid] = timing;
    for (let i = 0; i < 3200; i++) {
      const t = rand(), th = rnd(0, TAU);
      const c = cubicBez(p0, p1, p2, p3, t);
      const tan = cubicTan(p0, p1, p2, p3, t);
      let side = cross(tan, [0, 0, 1]); if (Math.hypot(...side) < 1e-3) side = [1, 0, 0]; side = norm(side);
      const bin = cross(tan, side);
      const n = [side[0] * Math.cos(th) + bin[0] * Math.sin(th), side[1] * Math.cos(th) + bin[1] * Math.sin(th), side[2] * Math.cos(th) + bin[2] * Math.sin(th)];
      const W = [c[0] + n[0] * rad, c[1] + n[1] * rad, c[2] + n[2] * rad];

      const diff = Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]);
      const H = norm([LIGHT[0], LIGHT[1], LIGHT[2] + 1.0]);
      const spec = Math.pow(Math.max(0, n[0] * H[0] + n[1] * H[1] + n[2] * H[2]), 16) * 0.32;
      const sh = (0.34 + 0.84 * diff) * rnd(0.88, 1.14);
      let baseCol = mix3(C.stemPale, C.stemGreen, smooth(0.06, 0.24, t));
      baseCol = mix3(baseCol, C.stemTop, smooth(0.55, 0.95, t));
      const col = [Math.min(1, baseCol[0] * sh + spec), Math.min(1, baseCol[1] * sh + spec), Math.min(1, baseCol[2] * sh + spec * 0.9)];
      put(PTS, W, W, W, col, col, [0, 0, 0], rand(), 0, t0, tMid, tMid);
      if (i % 45 === 0) surfSamples.push({ W, Wmid: W, Wbud: W, t0, tMid, t1: tMid });
    }
  }

  function addLeaf(origin, axis, az, L, Wd, bend, timing) {
    const fr = frame(origin, axis);
    const [t0, tMid, t1] = timing;
    const S_open = petalSurface({ L, W: Wd, az, r0: 0.01, phi0: 0.65, a1: 0.38, a2: 0.18, tw: rnd(-0.22, 0.22), bend, k: 0.44, ruf: 0.025, fr: 8, ph: rnd(0, TAU), rib: 0.022, wPow: 0.72, wExp: 0.68 });

    for (let i = 0; i < 4600; i++) {
      const u = Math.pow(rand(), 0.85), v = rnd(-1, 1);
      const P = S_open.pos(u, v), e = 0.006;
      const Pu = S_open.pos(u + e, v), Pv = S_open.pos(u, v + e);
      let nl = norm(cross([Pu[0] - P[0], Pu[1] - P[1], Pu[2] - P[2]], [Pv[0] - P[0], Pv[1] - P[1], Pv[2] - P[2]]));
      const ni = S_open.inner(u); if (nl[0] * ni[0] + nl[1] * ni[1] + nl[2] * ni[2] < 0) nl = [-nl[0], -nl[1], -nl[2]];
      let n = fr.dir(nl); if (n[2] < 0) n = [-n[0], -n[1], -n[2]];
      const W = fr.pt(P);

      const vein = 0.5 + 0.5 * Math.cos(v * Math.PI * 8);
      let col = mix3(C.leafDark, C.leafMid, 0.22 + 0.55 * u + 0.15 * vein);
      col = mix3(col, C.leafBright, smooth(0.65, 1.0, u) * 0.45);
      const diff = Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]);
      const H = norm([LIGHT[0], LIGHT[1], LIGHT[2] + 1.0]);
      const spec = Math.pow(Math.max(0, n[0] * H[0] + n[1] * H[1] + n[2] * H[2]), 16) * 0.28;
      const sh = (0.34 + 0.84 * diff) * (0.65 + 0.35 * smooth(0, 0.35, u)) * rnd(0.88, 1.14);
      col = [Math.min(1, col[0] * sh + spec * 0.9), Math.min(1, col[1] * sh + spec), Math.min(1, col[2] * sh + spec * 0.85)];
      put(PTS, W, W, W, col, col, [0, 0, 0], rand(), 0, t0, tMid, t1);
      if (i % 28 === 0) surfSamples.push({ W, Wmid: W, Wbud: W, t0, tMid, t1 });
    }
  }

  function addGlassVase() {
    const yBot = -1.14, yTop = -0.14;
    const radAt = s => {
      const waist = 0.175 + 0.055 * Math.pow((s - 0.38) / 0.62, 2);
      const flare = s > 0.38 ? 0.045 * Math.pow((s - 0.38) / 0.62, 1.8) : 0.03 * Math.pow((0.38 - s) / 0.38, 2);
      return waist + flare;
    };

    for (let i = 0; i < 14000; i++) {
      const s = rand();
      let th = rnd(0, TAU);
      if (rand() < 0.72) th = (rand() < 0.5 ? 0 : Math.PI) + rnd(-0.42, 0.42);
      const r = radAt(s);
      const y = yBot + s * (yTop - yBot);
      const x = r * Math.cos(th), z = r * Math.sin(th);
      const fresnel = Math.pow(Math.abs(Math.cos(th)), 2.0);
      const spec = Math.pow(Math.max(0, Math.cos(th + 0.7)), 4.0) * 0.75;
      const bright = (0.24 + 0.85 * fresnel + spec) * rnd(0.75, 1.2);
      const col = [Math.min(1, C.glassEdge[0] * bright), Math.min(1, C.glassEdge[1] * bright), Math.min(1, C.glassEdge[2] * bright)];
      put(PTS, [x, y, z], [x, y, z], [x, y, z], col, col, [0, 0, 0], rand(), 0, 0, 0, 0);
    }

    for (let i = 0; i < 3200; i++) {
      const th = rnd(0, TAU);
      const isRim = i < 1600;
      const s = isRim ? rnd(0.985, 1.0) : rnd(0.0, 0.055);
      const r = radAt(s) + rnd(-0.008, 0.008);
      const y = yBot + s * (yTop - yBot);
      const sh = (isRim ? 0.65 : 0.55) * rnd(0.75, 1.15);
      const col = [C.glassRim[0] * sh, C.glassRim[1] * sh, C.glassRim[2] * sh];
      put(PTS, [r * Math.cos(th), y, r * Math.sin(th)], [r * Math.cos(th), y, r * Math.sin(th)], [r * Math.cos(th), y, r * Math.sin(th)], col, col, [0, 0, 0], rand(), 0, 0, 0, 0);
    }
  }

  function buildScene() {
    addGlassVase();
    const leaves = [
      { o: [-0.14, -0.35, 0.08], a: [-0.36, 0.90, 0.22], az: 2.2, L: 0.72, W: 0.12, b: -0.06, t: [0.02, 0.42, 0.42] },
      { o: [0.10, -0.38, 0.05], a: [0.34, 0.91, 0.24], az: 0.8, L: 0.74, W: 0.12, b: 0.06, t: [0.04, 0.45, 0.45] },
      { o: [-0.04, -0.30, 0.14], a: [-0.12, 0.95, 0.28], az: 1.5, L: 0.68, W: 0.11, b: -0.03, t: [0.06, 0.46, 0.46] },
      { o: [-0.20, -0.22, 0.16], a: [-0.62, 0.66, 0.42], az: 2.8, L: 0.52, W: 0.10, b: -0.14, t: [0.08, 0.48, 0.48] },
      { o: [0.18, -0.26, 0.12], a: [0.58, 0.74, 0.34], az: 0.4, L: 0.64, W: 0.11, b: 0.08, t: [0.05, 0.46, 0.46] },
      { o: [-0.22, -0.20, 0.16], a: [-0.68, -0.42, 0.58], az: 3.1, L: 0.42, W: 0.09, b: 0.10, t: [0.10, 0.50, 0.50] },
      { o: [0.02, -0.36, -0.10], a: [0.08, 0.96, -0.22], az: 1.2, L: 0.78, W: 0.12, b: 0.0, t: [0.03, 0.44, 0.44] },
    ];
    for (const lf of leaves) addLeaf(lf.o, lf.a, lf.az, lf.L, lf.W, lf.b, lf.t);

    const flowers = [
      { c: [0.12, 0.94, -0.08], a: [0.06, 0.98, 0.14], L: 0.34, pal: 'blush', dbl: false, bx: 0.02, bz: -0.04, t: [0.00, 0.46, 0.90] },
      { c: [-0.66, 0.78, -0.05], a: [-0.56, 0.79, 0.22], L: 0.33, pal: 'blush', dbl: false, bx: -0.10, bz: -0.03, t: [0.02, 0.48, 0.92] },
      { c: [-0.54, 0.54, 0.14], a: [-0.45, 0.82, 0.35], L: 0.35, pal: 'crimson', dbl: true, bx: -0.08, bz: 0.06, t: [0.04, 0.50, 0.94] },
      { c: [-1.06, 0.34, 0.08], a: [-0.86, 0.42, 0.28], L: 0.33, pal: 'crimson', dbl: false, bx: -0.15, bz: 0.04, t: [0.06, 0.52, 0.96] },
      { c: [-0.82, 0.22, 0.22], a: [-0.72, 0.58, 0.38], L: 0.34, pal: 'crimson', dbl: true, bx: -0.12, bz: 0.08, t: [0.05, 0.52, 0.96] },
      { c: [-0.48, 0.18, 0.28], a: [-0.42, 0.76, 0.48], L: 0.34, pal: 'blush', dbl: true, bx: -0.06, bz: 0.10, t: [0.03, 0.48, 0.92] },
      { c: [-0.14, 0.58, 0.02], a: [-0.12, 0.94, 0.30], L: 0.32, pal: 'blush', dbl: true, bx: -0.03, bz: 0.00, t: [0.01, 0.46, 0.90] },
      { c: [-0.22, 0.36, 0.24], a: [-0.18, 0.85, 0.48], L: 0.34, pal: 'blush', dbl: true, bx: -0.04, bz: 0.09, t: [0.04, 0.48, 0.94] },
      { c: [0.22, 0.54, 0.16], a: [0.16, 0.90, 0.40], L: 0.36, pal: 'crimson', dbl: true, bx: 0.05, bz: 0.06, t: [0.02, 0.48, 0.92] },
      { c: [0.10, 0.10, 0.34], a: [0.05, 0.62, 0.78], L: 0.38, pal: 'blush', dbl: true, bx: 0.02, bz: 0.12, t: [0.05, 0.50, 0.96] },
      { c: [0.56, 0.68, 0.04], a: [0.42, 0.86, 0.28], L: 0.35, pal: 'rose', dbl: false, bx: 0.09, bz: 0.02, t: [0.03, 0.50, 0.94] },
      { c: [0.84, 0.52, -0.04], a: [0.68, 0.68, 0.24], L: 0.33, pal: 'crimson', dbl: false, bx: 0.12, bz: -0.02, t: [0.06, 0.54, 0.98] },
      { c: [1.10, 0.62, 0.06], a: [0.82, 0.52, 0.22], L: 0.32, pal: 'rose', dbl: false, bx: 0.14, bz: 0.03, t: [0.07, 0.55, 1.00] },
      { c: [0.50, 0.18, 0.24], a: [0.48, 0.74, 0.46], L: 0.35, pal: 'rose', dbl: false, bx: 0.08, bz: 0.09, t: [0.04, 0.50, 0.94] },
      { c: [0.84, 0.16, 0.08], a: [0.76, 0.52, 0.38], L: 0.32, pal: 'blush', dbl: false, bx: 0.11, bz: 0.04, t: [0.08, 0.54, 0.98] },
    ];

    for (const f of flowers) {
      const ax = norm(f.a);
      const p0 = [-f.bx * 0.75 + rnd(-0.04, 0.04), -1.08 + rnd(-0.02, 0.03), -f.bz * 0.5 + rnd(-0.05, 0.05)];
      const p1 = [f.bx * 0.35, -0.58, f.bz * 0.35];
      const p2 = [f.c[0] * 0.52, f.c[1] * 0.45 - 0.08, f.c[2] * 0.52];
      const stemTip = [f.c[0] - ax[0] * 0.03, f.c[1] - ax[1] * 0.03, f.c[2] - ax[2] * 0.03];
      addStem(p0, p1, p2, stemTip, 0.024, [f.t[0], f.t[1]]);
      const bloomFr = frame(f.c, ax);
      addTulip(bloomFr, bloomFr, bloomFr, f.L * 1.22, f.pal, f.dbl, f.t);
    }

    const bins = new Map(), bh = 0.025;
    surfSamples.forEach((s, i) => { const k = Math.floor(s.W[1] / bh); if (!bins.has(k)) bins.set(k, []); bins.get(k).push(i); });
    let made = 0, guard = 0;
    while (made < 4200 && guard++ < 180000) {
      const a = surfSamples[rand() * surfSamples.length | 0];
      const row = bins.get(Math.floor(a.W[1] / bh) + (rand() * 3 | 0) - 1); if (!row) continue;
      const b = surfSamples[row[rand() * row.length | 0]], dx = Math.abs(a.W[0] - b.W[0]);
      if (dx < 0.22 || dx > 1.0) continue;
      const zOff = -rnd(0.12, 0.32), g = rnd(0.32, 0.80);
      const col = [g, g * 0.84, g * 0.88];
      const budC = [g * 0.50, g * 0.68, g * 0.42];
      const t0 = Math.max(a.t1, b.t1) * 0.85, t1 = 1.0;
      put(CONN, [a.W[0], a.W[1], a.W[2] + zOff], [a.Wmid[0], a.Wmid[1], a.Wmid[2] + zOff], [a.Wbud[0], a.Wbud[1], a.Wbud[2] + zOff], col, budC, [0, 0, 0], rand(), 0, t0, t0, t1);
      put(CONN, [b.W[0], b.W[1], b.W[2] + zOff], [b.Wmid[0], b.Wmid[1], b.Wmid[2] + zOff], [b.Wbud[0], b.Wbud[1], b.Wbud[2] + zOff], col, budC, [0, 0, 0], rand(), 0, t0, t0, t1);
      made++;
    }
  }
  buildScene();

  const VS = `
  attribute vec3 aPos, aMidPos, aBudPos, aCol, aBudCol, aVec, aMeta;
  attribute vec2 aSF;
  uniform mat3 uR;
  uniform float uT, uGrow, uF, uAsp, uPs, uAlpha, uBias, uHair;
  varying vec4 vC;

  vec3 flow(vec3 p, float t){
    return vec3(
      sin(p.y*1.9 + t*0.55) + 0.6*sin(p.z*3.1 + p.x*1.3 + t*0.37),
      sin(p.x*2.2 + t*0.47 + 1.7) + 0.6*sin(p.z*2.7 - t*0.41 + p.y*0.9),
      sin(p.x*2.9 + p.y*1.1 + t*0.43) + 0.6*sin(p.y*2.5 - t*0.52));
  }

  void main(){
    float s = aSF.x, tip = aSF.y;
    float t0 = aMeta.x, tMid = aMeta.y, t1 = aMeta.z;

    float u1 = tMid > t0 ? smoothstep(t0, tMid, uGrow) : 1.0;
    float u2 = t1 > tMid ? smoothstep(tMid, t1, uGrow) : 1.0;

    vec3 basePos = mix(aBudPos, aMidPos, u1);
    vec3 p = mix(basePos, aPos, u2);

    vec3 col = mix(aBudCol, aCol, smoothstep(0.15, 0.85, u2));
    float glint = 1.0 + 0.24 * pow(max(0.0, sin(uT * 2.4 + s * 80.0)), 6.0);
    col = min(vec3(1.0), col * glint);

    float pop = smoothstep(0.60, 1.0, uGrow);
    p.z += pop * smoothstep(0.0, 0.35, p.z) * 0.40;

    p += 0.026 * flow(p, uT);
    p += 0.008 * flow(p*3.7 + 4.0, uT*1.9);
    p += 0.0024 * vec3(sin(uT*2.3 + s*90.0), cos(uT*2.9 + s*70.0), sin(uT*1.7 + s*50.0));

    vec3 hv = aVec * uHair * (0.35 + 0.65*u2) * (0.7 + 0.5*sin(uT*1.4 + s*40.0));
    hv += length(aVec) * 0.35 * vec3(sin(uT*2.1 + s*61.0), cos(uT*1.7 + s*47.0), sin(uT*1.3 + s*29.0));
    p += tip * hv;

    vec3 q = uR * p;
    float w = 4.6 - q.z;
    gl_Position = vec4(q.x*uF/uAsp, (q.y + 0.05)*uF, (-q.z*0.15 - uBias)*w, w);
    gl_PointSize = uPs * 4.6 / w;
    vC = vec4(col, uAlpha * (1.0 - 0.45*tip));
  }`;

  const FS = `precision mediump float; uniform float uIsPts; varying vec4 vC; void main(){
    if (uIsPts > 0.5) {
      vec2 d = gl_PointCoord - 0.5;
      if (dot(d, d) > 0.25) discard;
    }
    gl_FragColor = vC;
  }`;
  function sh(type, src) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog);
  gl.useProgram(prog);

  const loc = {};
  for (const n of ['aPos', 'aMidPos', 'aBudPos', 'aCol', 'aBudCol', 'aVec', 'aSF', 'aMeta']) loc[n] = gl.getAttribLocation(prog, n);
  const U = {};
  for (const n of ['uR', 'uT', 'uGrow', 'uF', 'uAsp', 'uPs', 'uAlpha', 'uBias', 'uHair', 'uIsPts']) U[n] = gl.getUniformLocation(prog, n);

  const STRIDE = 23 * 4;
  function buf(arr) {
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW);
    return { b, n: arr.length / 23 };
  }
  const B = { pts: buf(PTS), hair: buf(HAIR), conn: buf(CONN) };

  function bind(o) {
    gl.bindBuffer(gl.ARRAY_BUFFER, o.b);
    const attrs = [['aPos', 3, 0], ['aMidPos', 3, 12], ['aBudPos', 3, 24], ['aCol', 3, 36], ['aBudCol', 3, 48], ['aVec', 3, 60], ['aSF', 2, 72], ['aMeta', 3, 80]];
    for (const [name, size, offset] of attrs) { gl.enableVertexAttribArray(loc[name]); gl.vertexAttribPointer(loc[name], size, gl.FLOAT, false, STRIDE, offset); }
  }

  let W, H, DPR;
  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    cv.width = W * DPR; cv.height = H * DPR;
    gl.viewport(0, 0, cv.width, cv.height);
  }
  addEventListener('resize', resize);
  resize();

  const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  addEventListener('pointermove', e => { mouse.tx = e.clientX / W * 2 - 1; mouse.ty = e.clientY / H * 2 - 1; });

  const GROW_DURATION = 11.5;
  let paused = false, t = 0, growT = 0, last = performance.now(), manualGrow = false, introDone = false;

  const state = {
    onBloomComplete: null,
    bloomNotified: false,
    setPaused: p => { paused = p; },
    isPaused: () => paused,
    setIntroDone: d => { introDone = d; if (d) cv.classList.add('visible'); else cv.classList.remove('visible'); },
    resetBloom: () => { growT = 0; manualGrow = false; state.bloomNotified = false; cv.classList.remove('pedestal', 'picked'); },
    setGrowFraction: v => { manualGrow = true; growT = clamp(v, 0, 1) * GROW_DURATION; },
    getGrowFraction: () => clamp(growT / GROW_DURATION, 0, 1),
    setPedestal: on => cv.classList.toggle('pedestal', on),
    setPicked: on => cv.classList.toggle('picked', on),
  };
  window.TulipScene = state;

  const growSlider = document.getElementById('growSlider');
  const stageEl = document.getElementById('stage');

  function frameLoop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!paused) {
      t += dt;
      if (introDone && !manualGrow && growT < GROW_DURATION) {
        growT = Math.min(GROW_DURATION, growT + dt);
      }
    }
    const g = clamp(growT / GROW_DURATION, 0, 1);
    const gSmooth = g * g * (3 - 2 * g);
    const pct = Math.round(gSmooth * 100);
    const label = gSmooth < 0.28 ? 'Bud' : gSmooth < 0.62 ? 'Swelling' : gSmooth < 0.95 ? 'Blooming' : 'Bloom';
    stageEl.textContent = `${label} · ${pct}%`;
    growSlider.value = gSmooth.toFixed(3);

    if (introDone && !manualGrow && g >= 1 && !state.bloomNotified) {
      state.bloomNotified = true;
      if (state.onBloomComplete) state.onBloomComplete();
    }

    mouse.x += (mouse.tx - mouse.x) * 0.05;
    mouse.y += (mouse.ty - mouse.y) * 0.05;
    const popSway = smooth(0.60, 1.0, gSmooth);
    const ay = Math.sin(t * 0.55) * (0.06 + 0.06 * popSway) + mouse.x * 0.24;
    const ax = Math.sin(t * 0.42 + 1) * (0.03 + 0.03 * popSway) + mouse.y * 0.12;
    const cy = Math.cos(ay), sy = Math.sin(ay), cx = Math.cos(ax), sx = Math.sin(ax);
    const R = [cy, sx * sy, -cx * sy, 0, cx, sx, sy, -sx * cy, cx * cy];
    const asp = cv.width / cv.height;

    gl.depthMask(true);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);

    gl.uniformMatrix3fv(U.uR, false, R);
    gl.uniform1f(U.uT, t);
    gl.uniform1f(U.uGrow, gSmooth);
    gl.uniform1f(U.uAsp, asp);
    gl.uniform1f(U.uF, Math.min(4.6 / 2.02, 4.6 * asp / 2.02));
    gl.uniform1f(U.uPs, Math.max(2.4, Math.min(cv.height, cv.width * 1.2) / 900 * 3.85));
    gl.uniform1f(U.uHair, 1.0 + 0.4 * Math.sin(t * 0.55));

    gl.disable(gl.BLEND);
    gl.depthMask(true);
    gl.uniform1f(U.uAlpha, 1);
    gl.uniform1f(U.uBias, 0);
    gl.uniform1f(U.uIsPts, 1);
    bind(B.pts);
    gl.drawArrays(gl.POINTS, 0, B.pts.n);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.uniform1f(U.uIsPts, 0);
    gl.uniform1f(U.uAlpha, 0.16 * smooth(0.45, 0.95, gSmooth));
    bind(B.conn);
    gl.drawArrays(gl.LINES, 0, B.conn.n);

    gl.uniform1f(U.uAlpha, 0.65);
    gl.uniform1f(U.uBias, 0.004);
    bind(B.hair);
    gl.drawArrays(gl.LINES, 0, B.hair.n);

    requestAnimationFrame(frameLoop);
  }
  requestAnimationFrame(frameLoop);
})();
