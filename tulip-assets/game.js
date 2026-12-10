(() => {
  const CHASE_DURATION = 30.0;
  const GRAVITY = 1280;
  const JET_ACCEL = 2350;
  const MAX_UP_VEL = 430;
  const BASE_SPEED = 275;
  const DASH_SPEED = 530;

  const introEl = document.getElementById('intro');
  const introWords = Array.from(introEl.querySelectorAll('.w'));
  const outroEl = document.getElementById('outro');
  const outroWords = Array.from(outroEl.querySelectorAll('.w'));
  const youLostEl = document.getElementById('youLost');

  const gcv = document.getElementById('gameCanvas');
  const gctx = gcv.getContext('2d');
  const floorGlow = document.getElementById('floorGlow');
  const gameBar = document.getElementById('gameBar');
  const timerFill = document.getElementById('timerFill');
  const fuelFill = document.getElementById('fuelFill');
  const touchControls = document.getElementById('touchControls');

  const playBtn = document.getElementById('playBtn');
  const replayBtn = document.getElementById('replayBtn');
  const growSlider = document.getElementById('growSlider');

  let W = innerWidth, H = innerHeight, DPR = 1;
  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    gcv.width = W * DPR;
    gcv.height = H * DPR;
  }
  addEventListener('resize', resize);
  resize();

  let introTimers = [], outroTimers = [];
  let outroStarted = false, gameActive = false;
  let gameT = 0, last = performance.now();

  const keys = { left: false, right: false, jet: false };

  const G = {
    // Player (Her, 4'5" with Jetpack)
    herX: W * 0.10,
    herY: 0,
    herVx: 0,
    herVy: 0,
    herDir: 1,
    fuel: 1.0,
    dashTimer: 0,
    dashCd: 0,
    held: false,
    holdTimer: 0,
    invuln: 0,

    // AI Defender (Him, 7'5" -> becomes Batman after 30s!)
    himX: W * 0.62,
    himY: 0,
    himVx: 0,
    himDir: -1,
    himBend: 0,
    batman: false,
    capeFade: 0,
    hasBouquet: 'vase', // 'vase' | 'him' | 'her'
    particles: [],
  };

  // Mini Militia-style floating platforms (normalized x, w, and height above floor)
  function getPlatforms(H_him) {
    return [
      { x: W * 0.20, w: W * 0.14, h: H_him * 0.34 },
      { x: W * 0.38, w: W * 0.15, h: H_him * 0.62 },
      { x: W * 0.56, w: W * 0.13, h: H_him * 0.42 },
      { x: W * 0.30, w: W * 0.11, h: H_him * 0.92 },
    ];
  }

  function resetGame() {
    gameActive = false;
    gameT = 0;
    G.herX = W * 0.10;
    G.herY = 0;
    G.herVx = 0;
    G.herVy = 0;
    G.herDir = 1;
    G.fuel = 1.0;
    G.dashTimer = 0;
    G.dashCd = 0;
    G.held = false;
    G.holdTimer = 0;
    G.invuln = 0;

    G.himX = W * 0.62;
    G.himY = 0;
    G.himVx = 0;
    G.himDir = -1;
    G.himBend = 0;
    G.batman = false;
    G.capeFade = 0;
    G.hasBouquet = 'vase';
    G.particles = [];

    gcv.classList.remove('show');
    floorGlow.classList.remove('show');
    gameBar.classList.remove('show');
    touchControls.classList.remove('show');
    youLostEl.classList.remove('show');
    timerFill.style.width = '100%';
    fuelFill.style.width = '100%';

    outroStarted = false;
    outroTimers.forEach(clearTimeout);
    outroTimers = [];
    outroEl.classList.remove('show');
    outroWords.forEach(w => w.classList.remove('show', 'hide'));
  }

  function startIntro() {
    resetGame();
    window.TulipScene.resetBloom();
    window.TulipScene.setIntroDone(false);
    introEl.classList.remove('done');
    introWords.forEach(w => w.classList.remove('show', 'hide'));
    introTimers.forEach(clearTimeout);
    introTimers = [];

    const step = 1050;
    introWords.forEach((w, i) => {
      const start = 200 + i * step;
      introTimers.push(setTimeout(() => w.classList.add('show'), start));
      introTimers.push(setTimeout(() => { w.classList.remove('show'); w.classList.add('hide'); }, start + 700));
    });
    introTimers.push(setTimeout(() => {
      introEl.classList.add('done');
      window.TulipScene.setIntroDone(true);
    }, 200 + introWords.length * step + 150));
  }

  function startOutro() {
    if (outroStarted) return;
    outroStarted = true;
    outroEl.classList.add('show');
    const step = 1050;
    outroWords.forEach((w, i) => {
      const start = 500 + i * step;
      outroTimers.push(setTimeout(() => w.classList.add('show'), start));
      outroTimers.push(setTimeout(() => { w.classList.remove('show'); w.classList.add('hide'); }, start + 700));
    });
  }

  window.TulipScene.onBloomComplete = () => {
    gameActive = true;
    gameT = 0;
    G.herX = W * 0.10;
    G.himX = W * 0.62;
    window.TulipScene.setPedestal(true);
    gcv.classList.add('show');
    floorGlow.classList.add('show');
    gameBar.classList.add('show');
    touchControls.classList.add('show');
  };

  function scoopHerUp() {
    G.held = true;
    G.holdTimer = 1.65;
    G.herVx = 0;
    G.herVy = 0;
  }

  function triggerDash() {
    if (!gameActive || gameT >= CHASE_DURATION || G.held || G.dashCd > 0) return;
    G.dashTimer = 0.22;
    G.dashCd = 1.0;
  }

  // Controls for HER (4'5" Mini Militia Jetpack Player)
  addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = true;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = true;
    if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W' || e.key === ' ') {
      keys.jet = true;
      if (G.held) G.holdTimer -= 0.12;
      if (e.key === ' ') e.preventDefault();
    }
    if (e.key === 'Shift') triggerDash();
    if (e.key === 'r' || e.key === 'R') replayBtn.click();
  });
  addEventListener('keyup', e => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = false;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = false;
    if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W' || e.key === ' ') keys.jet = false;
  });

  const bindHold = (id, key) => {
    const el = document.getElementById(id);
    el.addEventListener('pointerdown', e => { e.preventDefault(); keys[key] = true; });
    el.addEventListener('pointerup', () => { keys[key] = false; });
    el.addEventListener('pointercancel', () => { keys[key] = false; });
    el.addEventListener('pointerleave', () => { keys[key] = false; });
  };
  bindHold('btnLeft', 'left');
  bindHold('btnRight', 'right');
  bindHold('btnJump', 'jet');
  document.getElementById('btnDash').addEventListener('pointerdown', e => { e.preventDefault(); triggerDash(); });

  function togglePause() {
    const p = !window.TulipScene.isPaused();
    window.TulipScene.setPaused(p);
    playBtn.textContent = p ? 'Play' : 'Pause';
  }
  playBtn.onclick = togglePause;
  replayBtn.onclick = () => {
    if (window.TulipScene.isPaused()) togglePause();
    startIntro();
  };
  growSlider.oninput = () => {
    introTimers.forEach(clearTimeout);
    introEl.classList.add('done');
    window.TulipScene.setIntroDone(true);
    window.TulipScene.setGrowFraction(parseFloat(growSlider.value));
  };

  function drawHeart(ctx, x, y, sz, alpha, col) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = col;
    ctx.translate(x, y);
    ctx.scale(sz, sz);
    ctx.beginPath();
    ctx.moveTo(0, 4);
    ctx.bezierCurveTo(-7, -2, -11, -9, -5, -12);
    ctx.bezierCurveTo(-1, -14, 0, -9, 0, -7);
    ctx.bezierCurveTo(0, -9, 1, -14, 5, -12);
    ctx.bezierCurveTo(11, -9, 7, -2, 0, 4);
    ctx.fill();
    ctx.restore();
  }

  function tick(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;

    const floorY = W < 640 ? H * 0.80 : H * 0.88;
    const H_him = Math.min(290, H * 0.42, W * 0.50);
    const flowerX = W < 640 ? W * 0.78 : W * 0.76;
    const plats = getPlatforms(H_him);

    // Moving Mini-Militia obstacles (laser gates + patrolling drones)
    const lasers = [
      { x: W * 0.36, yMin: H_him * 0.12, yMax: H_him * 0.88, h: H_him * 0.42, active: Math.sin(gameT * 2.8) > -0.35 },
      { x: W * 0.54, yMin: H_him * 0.25, yMax: H_him * 1.05, h: H_him * 0.48, active: Math.cos(gameT * 3.1) > -0.30 },
    ];
    const drones = [
      { x: W * (0.32 + 0.11 * Math.sin(gameT * 2.1)), y: H_him * (0.48 + 0.18 * Math.cos(gameT * 2.7)) },
      { x: W * (0.52 + 0.10 * Math.cos(gameT * 2.4)), y: H_him * (0.72 + 0.16 * Math.sin(gameT * 3.0)) },
    ];

    let onGround = false;
    let thrusting = false;

    if (gameActive && !window.TulipScene.isPaused()) {
      gameT += dt;

      if (gameT < CHASE_DURATION) {
        // ---- 30-SECOND MINI MILITIA CHALLENGE ----
        const rem = Math.max(0, CHASE_DURATION - gameT);
        timerFill.style.width = `${(rem / CHASE_DURATION) * 100}%`;
        fuelFill.style.width = `${G.fuel * 100}%`;

        G.dashCd = Math.max(0, G.dashCd - dt);
        G.dashTimer = Math.max(0, G.dashTimer - dt);
        G.invuln = Math.max(0, G.invuln - dt);

        if (G.held) {
          G.holdTimer -= dt;
          G.herX = G.himX + G.himDir * 22;
          G.herY = G.himY + H_him * 0.36 + Math.sin(now * 0.018) * 3;
          if (G.holdTimer <= 0) {
            G.held = false;
            G.herY = 0;
            G.herX = W * 0.10;
            G.herDir = 1;
            G.fuel = 1.0;
          }
        } else {
          // Horizontal movement
          const inputDir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
          const spd = G.dashTimer > 0 ? DASH_SPEED : BASE_SPEED;
          if (inputDir !== 0) {
            G.herVx = inputDir * spd;
            G.herDir = inputDir;
          } else {
            G.herVx *= 0.82;
          }
          G.herX = Math.max(W * 0.05, Math.min(flowerX - 24, G.herX + G.herVx * dt));

          // Jetpack vertical thrust
          const prevY = G.herY;
          if (keys.jet && G.fuel > 0.02) {
            thrusting = true;
            G.herVy = Math.min(MAX_UP_VEL, G.herVy + JET_ACCEL * dt);
            G.fuel = Math.max(0, G.fuel - 0.36 * dt);
          } else {
            G.herVy -= GRAVITY * dt;
          }
          G.herY += G.herVy * dt;

          // Platform collisions (landing from above)
          for (const pl of plats) {
            if (G.herX >= pl.x && G.herX <= pl.x + pl.w && prevY >= pl.h - 4 && G.herY <= pl.h && G.herVy <= 0) {
              G.herY = pl.h;
              G.herVy = 0;
              onGround = true;
            }
          }
          if (G.herY <= 0) {
            G.herY = 0;
            G.herVy = 0;
            onGround = true;
          }
          if (G.herY > H * 0.72) {
            G.herY = H * 0.72;
            G.herVy = Math.min(0, G.herVy);
          }

          // Recharge fuel on ground/platforms (slow passive recharge in air)
          G.fuel = Math.min(1, G.fuel + (onGround ? 0.55 : 0.10) * dt);

          // Obstacle collisions: Laser gates & Drones knock her back!
          if (G.invuln <= 0) {
            for (const ls of lasers) {
              if (ls.active && Math.abs(G.herX - ls.x) < 18 && G.herY >= ls.yMin - 20 && G.herY <= ls.yMax) {
                G.herVx = -380;
                G.herX = Math.max(W * 0.06, G.herX - 42);
                G.herVy = 220;
                G.invuln = 0.55;
              }
            }
            for (const dr of drones) {
              if (Math.hypot(G.herX - dr.x, G.herY + 35 - dr.y) < 34) {
                G.herVx = -360;
                G.herX = Math.max(W * 0.06, G.herX - 48);
                G.herVy = 240;
                G.invuln = 0.55;
              }
            }
          }

          // 7'5" Guardian AI intercepts her near the flower side
          const guardTarget = Math.max(W * 0.50, Math.min(flowerX - 52, G.herX + 60));
          G.himVx = Math.max(-270, Math.min(270, (guardTarget - G.himX) * 4.2));
          G.himX += G.himVx * dt;
          G.himY += (Math.max(0, G.herY - H_him * 0.25) - G.himY) * 3.5 * dt;
          G.himDir = G.herX >= G.himX ? 1 : -1;

          // Intercept / catch check
          if ((Math.abs(G.herX - G.himX) < 48 && Math.abs(G.herY - G.himY) < H_him * 0.60) || G.herX >= flowerX - 44) {
            if (G.herX >= flowerX - 44) G.himX = G.herX - 20;
            scoopHerUp();
          }
        }
      } else {
        // ---- AFTER 30 SECONDS: "YOU LOST" -> BATMAN FLYING RESCUE ----
        const ft = gameT - CHASE_DURATION;
        touchControls.classList.remove('show');
        gameBar.classList.remove('show');
        G.held = false;

        if (ft < 2.2) {
          // Show YOU LOST message, she stands defeated on left, guardian fades out
          youLostEl.classList.add('show');
          G.herY = Math.max(0, G.herY - 450 * dt);
          G.herX += (W * 0.28 - G.herX) * 0.08;
          G.herVx = 0;
          G.herDir = 1;
          G.himX = -W * 0.25; // Move offscreen ready for Batman swoop!
          G.himY = H * 0.85;
        } else if (ft < 4.4) {
          // BATMAN FLYING ENTRANCE from top-left sky to the tulip pedestal!
          youLostEl.classList.remove('show');
          G.batman = true;
          G.capeFade = 1;
          G.himDir = 1;
          const u = Math.min(1, (ft - 2.2) / 2.2);
          const e = 1 - Math.pow(1 - u, 3);
          G.himX = (-W * 0.10) + (flowerX - 58 - (-W * 0.10)) * e;
          G.himY = (H * 0.78) * (1 - e);
          G.himVx = 280;
          if (Math.random() < 0.45 && G.particles.length < 40) {
            G.particles.push({
              x: G.himX - 30, y: floorY - G.himY - H_him * 0.45,
              vx: -60 - Math.random() * 40, vy: (Math.random() - 0.5) * 30,
              sz: 0.65, col: '#4a5068', a: 0.75,
            });
          }
        } else if (ft < 5.3) {
          // Picks up the glowing WebGL tulip bouquet!
          G.batman = false;
          G.capeFade = Math.max(0, 1 - (ft - 4.4) * 1.4);
          G.himY = 0;
          G.himVx = 0;
          G.himBend = Math.min(1, (ft - 4.4) * 2.0);
          if (ft > 4.8) {
            G.hasBouquet = 'him';
            window.TulipScene.setPicked(true);
          }
        } else if (ft < 7.0) {
          // Flies/walks back to her holding the tulips
          G.himBend = 0;
          G.capeFade = 0;
          G.himDir = -1;
          const tx = G.herX + 76;
          G.himVx = (tx - G.himX) * 2.8;
          G.himX += G.himVx * dt;
        } else {
          // Bends down to her 4'5" height & gives the tulips to her!
          G.himVx = 0;
          G.himDir = -1;
          G.himBend = Math.min(1, (ft - 7.0) * 1.6);
          if (ft > 7.6) {
            G.hasBouquet = 'her';
            if (Math.random() < 0.18 && G.particles.length < 40) {
              G.particles.push({
                x: G.herX + (Math.random() - 0.5) * 100,
                y: floorY - H_him * 0.52,
                vx: (Math.random() - 0.5) * 30,
                vy: 38 + Math.random() * 35,
                sz: 0.7 + Math.random() * 0.6,
                col: Math.random() < 0.5 ? '#ff7aa8' : '#ffd0e0',
                a: 1,
              });
            }
          }
          if (ft > 10.8 && !outroStarted) {
            startOutro();
          }
        }
      }

      G.particles.forEach(p => { p.x += p.vx * dt; p.y -= p.vy * dt; p.a -= 0.30 * dt; });
      G.particles = G.particles.filter(p => p.a > 0);
    }

    // ---- RENDER ARENA, OBSTACLES & CHARACTERS ----
    gctx.clearRect(0, 0, gcv.width, gcv.height);
    if (gameActive) {
      gctx.save();
      gctx.scale(DPR, DPR);

      if (gameT < CHASE_DURATION) {
        // Draw Mini Militia Platforms
        for (const pl of plats) {
          const py = floorY - pl.h;
          const pg = gctx.createLinearGradient(pl.x, py, pl.x, py + 12);
          pg.addColorStop(0, '#464b58');
          pg.addColorStop(1, '#1d2028');
          gctx.fillStyle = pg;
          gctx.strokeStyle = 'rgba(255,210,228,0.28)';
          gctx.lineWidth = 1.5;
          gctx.beginPath();
          gctx.roundRect(pl.x, py, pl.w, 12, 5);
          gctx.fill();
          gctx.stroke();
        }

        // Draw Moving Laser Barriers
        for (const ls of lasers) {
          if (!ls.active) continue;
          const lyTop = floorY - ls.yMax;
          const lyBot = floorY - ls.yMin;
          gctx.strokeStyle = 'rgba(255, 70, 110, 0.85)';
          gctx.lineWidth = 4;
          gctx.shadowColor = '#ff3366';
          gctx.shadowBlur = 12;
          gctx.beginPath();
          gctx.moveTo(ls.x, lyTop);
          gctx.lineTo(ls.x, lyBot);
          gctx.stroke();
          gctx.shadowBlur = 0;
        }

        // Draw Patrolling Shock Drones
        for (const dr of drones) {
          const dy = floorY - dr.y;
          gctx.fillStyle = '#2d323e';
          gctx.strokeStyle = '#ff88aa';
          gctx.lineWidth = 2;
          gctx.beginPath();
          gctx.arc(dr.x, dy, 12, 0, Math.PI * 2);
          gctx.fill();
          gctx.stroke();
          gctx.fillStyle = '#ff4477';
          gctx.beginPath();
          gctx.arc(dr.x, dy, 4.5, 0, Math.PI * 2);
          gctx.fill();
        }
      }

      if (G.hasBouquet === 'vase') {
        gctx.fillStyle = 'rgba(255,215,230,0.08)';
        gctx.beginPath();
        gctx.ellipse(flowerX, floorY, 56, 10, 0, 0, Math.PI * 2);
        gctx.fill();
      }

      // Draw Him (7'5" Guardian / Batman)
      window.CharRigs.drawHimRig(gctx, G.himX, floorY, H_him, {
        t: now * 0.001,
        vx: G.himVx,
        dir: G.himDir,
        lift: G.himY,
        bend: G.himBend,
        batman: G.batman,
        capeFade: G.capeFade,
        holding: G.held,
        reach: !G.held && gameT < CHASE_DURATION && Math.abs(G.herX - G.himX) < 120,
        hasBouquet: G.hasBouquet === 'him',
      });

      // Draw Her (4'5" Player with Jetpack)
      window.CharRigs.drawHerRig(gctx, G.herX, floorY, H_him, {
        t: now * 0.001,
        vx: G.herVx,
        dir: G.herDir,
        lift: G.herY,
        onGround: onGround && !G.held,
        held: G.held,
        jetpack: gameT < CHASE_DURATION,
        thrust: thrusting,
        dash: G.dashTimer > 0,
        reach: gameT < CHASE_DURATION,
        hasBouquet: G.hasBouquet === 'her',
      });

      for (const p of G.particles) {
        drawHeart(gctx, p.x, p.y, p.sz, p.a, p.col);
      }
      gctx.restore();
    }

    requestAnimationFrame(tick);
  }

  startIntro();
  requestAnimationFrame(tick);
})();
