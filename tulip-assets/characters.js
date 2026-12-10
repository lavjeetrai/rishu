(() => {
  const TAU = Math.PI * 2;

  function limb(ctx, x1, y1, x2, y2, w1, w2, col, hiCol) {
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(x1 + nx * w1, y1 + ny * w1);
    ctx.lineTo(x2 + nx * w2, y2 + ny * w2);
    ctx.arc(x2, y2, w2, Math.atan2(ny, nx), Math.atan2(-ny, -nx));
    ctx.lineTo(x1 - nx * w1, y1 - ny * w1);
    ctx.arc(x1, y1, w1, Math.atan2(-ny, -nx), Math.atan2(ny, nx));
    ctx.closePath();
    ctx.fill();
    if (hiCol) {
      ctx.strokeStyle = hiCol;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x1 + nx * w1 * 0.55, y1 + ny * w1 * 0.55);
      ctx.lineTo(x2 + nx * w2 * 0.55, y2 + ny * w2 * 0.55);
      ctx.stroke();
    }
  }

  function solve2Bone(ax, ay, tx, ty, l1, l2, bendDir = 1) {
    const dx = tx - ax, dy = ty - ay;
    const d = Math.min(l1 + l2 - 0.01, Math.max(0.01, Math.hypot(dx, dy)));
    const a = Math.atan2(dy, dx);
    const cosA = Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)));
    const ang = a + bendDir * Math.acos(cosA);
    return [ax + Math.cos(ang) * l1, ay + Math.sin(ang) * l1];
  }

  function drawBouquetProp(ctx, x, y, scale, t) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    // Clear glass vase silhouette + water level
    const g = ctx.createLinearGradient(-16, -8, 16, 44);
    g.addColorStop(0, 'rgba(225,245,242,0.52)');
    g.addColorStop(0.5, 'rgba(180,215,212,0.18)');
    g.addColorStop(1, 'rgba(235,252,248,0.62)');
    ctx.fillStyle = g;
    ctx.strokeStyle = 'rgba(240,252,250,0.75)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-14, 0);
    ctx.quadraticCurveTo(-9, 18, -12, 42);
    ctx.lineTo(12, 42);
    ctx.quadraticCurveTo(9, 18, 14, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Water sheen inside vase
    ctx.fillStyle = 'rgba(210,235,235,0.22)';
    ctx.beginPath();
    ctx.ellipse(0, 20, 9.5, 2.5, 0, 0, TAU);
    ctx.fill();

    // Stems inside & out
    ctx.strokeStyle = '#4e882b';
    ctx.lineWidth = 2.6;
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 1.8, 38);
      ctx.quadraticCurveTo(i * 2.5, 6, i * 6.8, -24 + Math.abs(i) * 1.5);
      ctx.stroke();
    }
    // Broad tulip leaves
    ctx.fillStyle = '#1f5419';
    ctx.beginPath(); ctx.ellipse(-15, -7, 5.5, 17, -0.58, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(15, -7, 5.5, 17, 0.58, 0, TAU); ctx.fill();
    ctx.fillStyle = '#337528';
    ctx.beginPath(); ctx.ellipse(-8, -14, 4, 14, -0.25, 0, TAU); ctx.fill();

    // Lush 9-tulip bouquet with shaded overlapping petals
    const tulips = [
      [-17, -23, '#d61c4a', '#ff9ab6'],
      [17, -22, '#ee5c84', '#ffd0de'],
      [-10, -30, '#f7a2b8', '#fff0f4'],
      [10, -29, '#cf1642', '#ff8aa8'],
      [-2, -35, '#f9bacb', '#fff5f8'],
      [-6, -20, '#e8436d', '#ffb8cb'],
      [6, -20, '#f486a2', '#ffe0ea'],
      [0, -25, '#d91e4c', '#ffa6be'],
    ];
    for (const [bx, by, c1, c2] of tulips) {
      const sway = Math.sin(t * 3 + bx) * 1.1;
      const tg = ctx.createRadialGradient(bx - 2, by - 4, 1, bx, by, 11);
      tg.addColorStop(0, c2);
      tg.addColorStop(1, c1);
      ctx.fillStyle = tg;
      ctx.beginPath();
      ctx.ellipse(bx + sway, by, 7.2, 10.5, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.beginPath();
      ctx.ellipse(bx + sway - 2, by - 3, 2.2, 4.5, -0.2, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  // Articulated 4'5" Female Friend Rig (53" vs 89" = 0.595 height ratio)
  function drawHerRig(ctx, x, y, H_him, st) {
    const h = H_him * 0.595;
    const s = h / 168;
    const t = st.t || 0;
    const speed = Math.min(1, Math.abs(st.vx || 0) / 260);
    const runCycle = t * 14;

    ctx.save();
    ctx.translate(x, y);

    // Ground shadow
    const airFade = Math.max(0.25, 1 - (st.lift || 0) / 140);
    ctx.fillStyle = `rgba(0,0,0,${0.48 * airFade})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, 22 * s * airFade, 5 * s * airFade, 0, 0, TAU);
    ctx.fill();

    ctx.translate(0, -(st.lift || 0));
    ctx.scale(s * (st.dir || 1), s);

    // Slight forward lean when sprinting, tilt back when scooped up
    const bodyLean = st.held ? -0.18 : speed * 0.16 + (st.dash ? 0.14 : 0);
    const bob = st.held ? Math.sin(t * 16) * 2.5 : st.onGround ? Math.abs(Math.sin(runCycle)) * -5 * speed : -3;

    ctx.translate(0, bob);
    ctx.rotate(bodyLean);

    // Back layer of long wavy chestnut hair (spring trail)
    const hairTrail = st.held ? -10 + Math.sin(t * 14) * 5 : -speed * 14;
    ctx.fillStyle = '#5c301e';
    ctx.beginPath();
    ctx.moveTo(-18, -138);
    ctx.bezierCurveTo(-28 + hairTrail, -108, -26 + hairTrail, -78, -20 + hairTrail * 0.7, -58);
    ctx.lineTo(18 + hairTrail * 0.4, -58);
    ctx.bezierCurveTo(26, -82, 24, -110, 18, -138);
    ctx.closePath();
    ctx.fill();

    // Mini-Militia style Jetpack on her back
    if (st.jetpack) {
      ctx.fillStyle = '#39424e';
      ctx.beginPath(); ctx.roundRect(-22, -100, 11, 28, 4); ctx.fill();
      ctx.fillStyle = '#607082';
      ctx.fillRect(-20, -96, 4, 18);
      if (st.thrust) {
        const fl = 14 + Math.random() * 14;
        const fg = ctx.createLinearGradient(-16, -72, -16, -72 + fl);
        fg.addColorStop(0, '#fff7cc');
        fg.addColorStop(0.4, '#ff9933');
        fg.addColorStop(1, 'rgba(255,60,20,0)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.moveTo(-21, -72);
        ctx.lineTo(-12, -72);
        ctx.lineTo(-16.5, -72 + fl);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Articulated Legs (light-blue wide jeans + black ankle boots)
    const hipY = -54;
    for (const side of [-1, 1]) {
      const ph = runCycle + (side === 1 ? Math.PI : 0);
      let footX, footY;
      if (st.held) {
        // Kicking playfully in mid-air!
        footX = side * 8 + Math.sin(t * 15 + side * 2) * 14;
        footY = -6 + Math.cos(t * 15 + side * 2) * 5;
      } else if (!st.onGround) {
        footX = side * 12;
        footY = -12;
      } else {
        footX = side * 6 + Math.sin(ph) * 19 * speed;
        footY = Math.min(0, Math.cos(ph) * 10 * speed);
      }
      const [kx, ky] = solve2Bone(side * 7, hipY, footX, footY, 27, 27, 1);
      limb(ctx, side * 7, hipY, kx, ky, 7.5, 6.5, '#8db0d2', 'rgba(255,255,255,0.22)');
      limb(ctx, kx, ky, footX, footY - 4, 6.5, 6, '#84a8ca', 'rgba(255,255,255,0.18)');
      // Black ankle boot
      ctx.fillStyle = '#18191e';
      ctx.beginPath();
      ctx.ellipse(footX + 3, footY - 2, 9.5, 4.8, 0, 0, TAU);
      ctx.fill();
    }

    // Beige double-breasted trench coat + teal inner top
    const coatGrad = ctx.createLinearGradient(-18, -104, 18, -46);
    coatGrad.addColorStop(0, '#d8be9f');
    coatGrad.addColorStop(1, '#b99c7c');
    ctx.fillStyle = '#3b5a5c';
    ctx.fillRect(-9, -104, 18, 28);
    ctx.fillStyle = coatGrad;
    ctx.beginPath();
    ctx.moveTo(-15, -104);
    ctx.lineTo(15, -104);
    ctx.lineTo(22 + hairTrail * 0.25, -45);
    ctx.lineTo(-22 + hairTrail * 0.35, -45);
    ctx.closePath();
    ctx.fill();
    // Coat lapels & buttons
    ctx.fillStyle = '#a88a6a';
    ctx.beginPath(); ctx.moveTo(-13, -104); ctx.lineTo(-3, -82); ctx.lineTo(-14, -82); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(13, -104); ctx.lineTo(3, -82); ctx.lineTo(14, -82); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#6e563d';
    for (const by of [-74, -62]) {
      ctx.beginPath(); ctx.arc(-5, by, 1.8, 0, TAU); ctx.arc(5, by, 1.8, 0, TAU); ctx.fill();
    }

    // Back arm
    const reachX = st.hasBouquet ? 20 : (st.reach || st.held) ? 30 : 12 + Math.sin(runCycle + Math.PI) * 14 * speed;
    const reachY = st.hasBouquet ? -88 : (st.reach || st.held) ? -100 : -68;
    const [bex, bey] = solve2Bone(-8, -98, reachX * 0.7, reachY, 16, 15, -1);
    limb(ctx, -8, -98, bex, bey, 4.5, 4, '#b89a7a');
    limb(ctx, bex, bey, reachX * 0.7, reachY, 4, 3.5, '#b89a7a');

    // Head with soft 3D skin gradient + ears + sculpted nose
    ctx.fillStyle = '#dca47e';
    ctx.beginPath(); ctx.ellipse(-16, -122, 3.5, 5.5, 0, 0, TAU); ctx.ellipse(16, -122, 3.5, 5.5, 0, 0, TAU); ctx.fill();
    const skinG = ctx.createRadialGradient(-4, -130, 3, 0, -124, 22);
    skinG.addColorStop(0, '#f6cfb4');
    skinG.addColorStop(0.7, '#e8b592');
    skinG.addColorStop(1, '#d39770');
    ctx.fillStyle = skinG;
    ctx.beginPath(); ctx.ellipse(0, -124, 17, 20.5, 0, 0, TAU); ctx.fill();

    // Nose & rosy cheeks & freckles
    ctx.strokeStyle = 'rgba(170,105,75,0.45)';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(1, -126); ctx.quadraticCurveTo(3, -121, 1, -119); ctx.stroke();
    ctx.fillStyle = 'rgba(236,115,125,0.34)';
    ctx.beginPath(); ctx.arc(-8, -119, 4, 0, TAU); ctx.arc(9, -119, 4, 0, TAU); ctx.fill();

    // Detailed eyes (sclera + iris + pupil + catchlight) & eyebrows
    ctx.strokeStyle = '#3d2216';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-10, -132); ctx.quadraticCurveTo(-5.5, -134.5, -1, -132);
    ctx.moveTo(3, -132); ctx.quadraticCurveTo(7.5, -134.5, 12, -132);
    ctx.stroke();
    for (const ex of [-5.5, 7.5]) {
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.ellipse(ex, -126, 3.4, 2.5, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#4a2b1d';
      ctx.beginPath(); ctx.arc(ex + 0.4, -126, 1.9, 0, TAU); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(ex + 1, -126.7, 0.7, 0, TAU); ctx.fill();
    }
    // Glasses with subtle lens sheen
    ctx.strokeStyle = '#221a17';
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.arc(-5.5, -126, 5.4, 0, TAU);
    ctx.arc(7.5, -126, 5.4, 0, TAU);
    ctx.moveTo(0, -126); ctx.lineTo(2, -126);
    ctx.stroke();

    // Happy / laughing smile
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#8b3a3a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(1, -116, 6.2, 0.08, Math.PI - 0.08);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Front chestnut hair + white clips
    ctx.fillStyle = '#6e3c26';
    ctx.beginPath();
    ctx.arc(0, -130, 18.5, Math.PI, 0);
    ctx.quadraticCurveTo(21, -116, 16, -96);
    ctx.lineTo(12, -112);
    ctx.quadraticCurveTo(0, -128, -13, -110);
    ctx.lineTo(-18, -94);
    ctx.quadraticCurveTo(-22, -116, -18.5, -130);
    ctx.fill();
    ctx.fillStyle = '#f8f6f2';
    ctx.beginPath(); ctx.ellipse(-11, -139, 4, 2, -0.4, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(12, -139, 4, 2, 0.4, 0, TAU); ctx.fill();

    // Front arm
    const [ex, ey] = solve2Bone(10, -98, reachX, reachY, 17, 16, -1);
    limb(ctx, 10, -98, ex, ey, 4.8, 4.2, '#d4b898', 'rgba(255,255,255,0.2)');
    limb(ctx, ex, ey, reachX, reachY, 4.2, 3.6, '#d4b898');
    ctx.fillStyle = '#e8b896';
    ctx.beginPath(); ctx.arc(reachX, reachY, 4.2, 0, TAU); ctx.fill();

    if (st.hasBouquet) {
      drawBouquetProp(ctx, 26, -98, 0.92, t);
    }
    ctx.restore();
  }

  // Articulated 7'5" Male Rig (89")
  function drawHimRig(ctx, x, y, H_him, st) {
    const s = H_him / 270;
    const t = st.t || 0;
    const speed = Math.min(1, Math.abs(st.vx || 0) / 220);
    const walkCycle = t * 9.5;

    ctx.save();
    ctx.translate(x, y);

    const airFade = Math.max(0.2, 1 - (st.lift || 0) / 220);
    ctx.fillStyle = `rgba(0,0,0,${0.52 * airFade})`;
    ctx.beginPath(); ctx.ellipse(0, 0, 32 * s * airFade, 7 * s * airFade, 0, 0, TAU); ctx.fill();

    ctx.translate(0, -(st.lift || 0));
    ctx.scale(s * (st.dir || 1), s);
    if (st.batman) ctx.rotate(0.42);
    const bob = st.batman ? Math.sin(t * 6) * 4 : Math.abs(Math.sin(walkCycle)) * -4 * speed;
    ctx.translate(0, bob);

    // Billowing Batman Cape when flying in!
    if (st.batman || st.capeFade > 0) {
      ctx.save();
      ctx.globalAlpha = st.batman ? 0.96 : (st.capeFade || 0);
      const cw = Math.sin(t * 11) * 14;
      const cg = ctx.createLinearGradient(-90, -180, 10, -40);
      cg.addColorStop(0, '#0c0d12');
      cg.addColorStop(1, '#232632');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.moveTo(-12, -184);
      ctx.bezierCurveTo(-85, -175 + cw, -125, -110 + cw, -112, -48 + cw * 0.6);
      ctx.quadraticCurveTo(-78, -68, -56, -42 + cw * 0.4);
      ctx.quadraticCurveTo(-30, -64, -14, -44);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Legs (light-blue relaxed jeans + black/white sneakers)
    const hipY = -102;
    for (const side of [-1, 1]) {
      const ph = walkCycle + (side === 1 ? Math.PI : 0);
      const footX = side * 10 + Math.sin(ph) * 26 * speed;
      const footY = Math.min(0, Math.cos(ph) * 11 * speed);
      const [kx, ky] = solve2Bone(side * 11, hipY, footX, footY, 50, 50, 1);
      limb(ctx, side * 11, hipY, kx, ky, 11, 9.5, '#8cb0d1', 'rgba(255,255,255,0.22)');
      limb(ctx, kx, ky, footX, footY - 6, 9.5, 8.8, '#83a7c8', 'rgba(255,255,255,0.18)');
      // Black & white sneaker
      ctx.fillStyle = '#18191d';
      ctx.beginPath(); ctx.roundRect(footX - 9, footY - 12, 24, 11, 5); ctx.fill();
      ctx.fillStyle = '#f5f6f8';
      ctx.fillRect(footX - 8, footY - 4, 22, 3.5);
    }

    // Upper body (bends forward when gifting to 4'5" friend)
    ctx.save();
    ctx.translate(0, hipY);
    ctx.rotate((st.bend || 0) * 0.34);

    // White collared half-zip sweatshirt
    const shirtG = ctx.createLinearGradient(-24, -84, 24, 4);
    shirtG.addColorStop(0, '#ffffff');
    shirtG.addColorStop(1, '#dce2ec');
    ctx.fillStyle = shirtG;
    ctx.beginPath();
    ctx.moveTo(-24, -84); ctx.lineTo(24, -84);
    ctx.lineTo(22, 4); ctx.lineTo(-22, 4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#c8d0dc';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-9, -84); ctx.lineTo(0, -72); ctx.lineTo(9, -84); ctx.moveTo(0, -72); ctx.lineTo(0, -56); ctx.stroke();

    // Neck & Head with ears, eyebrows & sculpted nose
    ctx.fillStyle = '#dca27a';
    ctx.fillRect(-7, -96, 14, 15);
    ctx.beginPath(); ctx.ellipse(-20, -116, 4, 6.5, 0, 0, TAU); ctx.ellipse(20, -116, 4, 6.5, 0, 0, TAU); ctx.fill();
    const headG = ctx.createRadialGradient(-5, -122, 4, 0, -116, 26);
    headG.addColorStop(0, '#f3c8aa');
    headG.addColorStop(0.7, '#e4b08b');
    headG.addColorStop(1, '#cf946d');
    ctx.fillStyle = headG;
    ctx.beginPath(); ctx.ellipse(0, -116, 21, 25, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(165,100,70,0.45)';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(1, -118); ctx.quadraticCurveTo(3.5, -112, 1, -110); ctx.stroke();
    ctx.strokeStyle = '#1d1e22';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-14, -129); ctx.quadraticCurveTo(-8, -132, -3, -129);
    ctx.moveTo(4, -129); ctx.quadraticCurveTo(10, -132, 15, -129);
    ctx.stroke();

    // Dark beard & mustache
    ctx.fillStyle = '#1d1e22';
    ctx.beginPath();
    ctx.arc(0, -110, 20.5, 0.18, Math.PI - 0.18);
    ctx.lineTo(-17, -104);
    ctx.quadraticCurveTo(0, -96, 17, -104);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(1, -106, 7.5, 0.1, Math.PI - 0.1); ctx.fill();

    // Black rectangular sunglasses with lens reflection
    ctx.fillStyle = '#12151c';
    ctx.beginPath();
    ctx.roundRect(-16, -126, 15, 10, 3);
    ctx.roundRect(2, -126, 15, 10, 3);
    ctx.fillRect(-2, -123, 5, 2.5);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.32)';
    ctx.fillRect(-13, -124, 6, 2);
    ctx.fillRect(5, -124, 6, 2);

    // Curly dark black hair
    ctx.fillStyle = '#202126';
    for (const [cx, cy, r] of [[-16, -134, 9], [-8, -142, 10], [3, -143, 10], [14, -136, 9], [0, -136, 11], [-18, -125, 7], [18, -125, 7]]) {
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill();
    }

    // Front Arm (holding her, reaching to catch, or holding bouquet)
    const handX = st.holding ? 32 : st.hasBouquet ? 38 : st.reach ? 36 : 18 + Math.sin(walkCycle) * 16 * speed;
    const handY = st.holding ? -46 : st.hasBouquet ? -38 : st.reach ? -66 : -30;
    const [ex, ey] = solve2Bone(16, -74, handX, handY, 28, 26, 1);
    limb(ctx, 16, -74, ex, ey, 7, 6, '#f6f8fb', 'rgba(0,0,0,0.06)');
    limb(ctx, ex, ey, handX, handY, 6, 5.2, '#eef2f7');
    ctx.fillStyle = '#e4b28e';
    ctx.beginPath(); ctx.arc(handX, handY, 5.5, 0, TAU); ctx.fill();

    if (st.hasBouquet) {
      drawBouquetProp(ctx, handX + 10, handY - 12, 1.08, t);
    }

    ctx.restore();
    ctx.restore();
  }

  window.CharRigs = { drawHerRig, drawHimRig, drawBouquetProp };
})();
