(function (global) {
  "use strict";

  const LOGICAL_W = 1080;
  const LOGICAL_H = 620;
  const ARCHER_X = 112;
  const ARCHER_Y = 326;
  const SHOOT_COOLDOWN_MS = 140;

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const btnLevel1 = document.getElementById("btnLevel1");
  const btnLevel2 = document.getElementById("btnLevel2");
  const btnLevel3 = document.getElementById("btnLevel3");
  const btnPause = document.getElementById("btnPause");
  const btnMute = document.getElementById("btnMute");
  const btnRestart = document.getElementById("btnRestart");

  const BEST_SCORES_KEY = "rhythm_archer_best_scores_v1";

  function loadBestScores() {
    try {
      const raw = global.localStorage.getItem(BEST_SCORES_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (_) {
      return {};
    }
  }

  function saveBestScore(levelId, score, rank) {
    try {
      const current = loadBestScores();
      const prev = current[levelId];
      if (!prev || score > prev.score) {
        current[levelId] = { score, rank };
        global.localStorage.setItem(BEST_SCORES_KEY, JSON.stringify(current));
      }
      return current;
    } catch (_) {
      return {};
    }
  }

  const audio = new global.RhythmAudio();
  const LEVELS = global.RHYTHM_LEVELS;

  // High-DPI setup while keeping logical 1080x620 coordinates
  function configureCanvasResolution() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(LOGICAL_W * dpr);
    canvas.height = Math.round(LOGICAL_H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  configureCanvasResolution();
  window.addEventListener("resize", configureCanvasResolution);

  // Game state
  const state = {
    mode: "TITLE", // TITLE | PLAYING | PAUSED | WON | LOST
    levelId: 1,
    level: LEVELS[1],
    waveIndex: 0,
    waveBannerTimer: 0,
    waveIntroAnim: 0,

    // Clock & Rhythm
    elapsedMs: 0,
    lastFrameTime: 0,
    lastBeatIndex: -1,
    beatPulse: 0, // 1.0 right on beat, decays to 0
    timeRemaining: 48,
    lastShotTimestamp: -999,

    // Player & Aim
    mouseX: 720,
    mouseY: 310,
    bowAngle: 0,
    bowRecoil: 0,

    // Resources & Scoring
    arrowsLeft: null,
    score: 0,
    combo: 0,
    maxCombo: 0,
    perfectCount: 0,
    goodCount: 0,
    offBeatCount: 0,
    targetsDestroyed: 0,
    totalTargets: 0,
    loseReason: "",
    bestScores: loadBestScores(),

    // Entities
    targets: [],
    switches: [],
    gates: [],
    disabledShieldGroups: new Set(),
    arrows: [],
    particles: [],
    floatingTexts: [],
    shockwaves: [],

    // Feedback
    lastJudgment: null, // { text, color, timer }
    screenShake: 0,
    overlayButtons: []
  };

  function getTotalTargetsForLevel(level) {
    return level.waves.reduce((sum, w) => sum + w.targets.length, 0);
  }

  function loadWave(waveIdx) {
    const wave = state.level.waves[waveIdx];
    state.waveIndex = waveIdx;
    state.waveBannerTimer = 2.6;
    state.waveIntroAnim = 0;

    state.gates = wave.gates.map((g) => ({
      ...g,
      openProgress: g.open ? 1 : 0
    }));

    state.switches = wave.switches.map((s) => ({
      ...s,
      pulse: 0
    }));

    state.targets = wave.targets.map((t) => ({
      ...t,
      hp: t.hp || 1,
      maxHp: t.maxHp || t.hp || 1,
      baseX: t.x,
      baseY: t.y,
      hitFlash: 0,
      scale: 0.1
    }));

    state.disabledShieldGroups.clear();
  }

  function startLevel(levelId, autoPlay) {
    const level = LEVELS[levelId] || LEVELS[1];
    state.levelId = level.id;
    state.level = level;
    state.mode = autoPlay ? "PLAYING" : "TITLE";

    state.elapsedMs = 0;
    state.lastBeatIndex = -1;
    state.beatPulse = 0;
    state.timeRemaining = level.timeLimit;
    state.lastShotTimestamp = -999;

    state.arrowsLeft = level.arrowCap;
    state.score = 0;
    state.combo = 0;
    state.maxCombo = 0;
    state.perfectCount = 0;
    state.goodCount = 0;
    state.offBeatCount = 0;
    state.targetsDestroyed = 0;
    state.totalTargets = getTotalTargetsForLevel(level);
    state.loseReason = "";

    state.arrows = [];
    state.particles = [];
    state.floatingTexts = [];
    state.shockwaves = [];
    state.lastJudgment = null;
    state.screenShake = 0;
    state.bowRecoil = 0;

    loadWave(0);
    updateTopBarUI();
  }

  function updateTopBarUI() {
    btnLevel1.classList.toggle("active", state.levelId === 1);
    btnLevel2.classList.toggle("active", state.levelId === 2);
    btnLevel3.classList.toggle("active", state.levelId === 3);
    btnPause.textContent = state.mode === "PAUSED" ? "Resume" : "Pause";
    btnPause.disabled = state.mode !== "PLAYING" && state.mode !== "PAUSED";
  }

  function togglePause() {
    if (state.mode === "PLAYING") {
      state.mode = "PAUSED";
      updateTopBarUI();
    } else if (state.mode === "PAUSED") {
      state.mode = "PLAYING";
      updateTopBarUI();
    }
  }

  function computeRank() {
    const totalShots = state.perfectCount + state.goodCount + state.offBeatCount;
    const onBeatPct =
      totalShots > 0 ? ((state.perfectCount + state.goodCount) / totalShots) * 100 : 0;
    const perfectPct = totalShots > 0 ? (state.perfectCount / totalShots) * 100 : 0;
    if (onBeatPct >= 90 && perfectPct >= 50) return "S";
    if (onBeatPct >= 80) return "A";
    if (onBeatPct >= 65) return "B";
    return "C";
  }

  // Beat math
  function getBeatDurationMs() {
    return 60000 / state.level.bpm;
  }

  function getBeatPhase() {
    const beatMs = getBeatDurationMs();
    return (state.elapsedMs % beatMs) / beatMs; // 0..1
  }

  function evaluateShotTiming() {
    const beatMs = getBeatDurationMs();
    const phase = getBeatPhase();
    const distBeats = Math.min(phase, 1 - phase);
    const distMs = distBeats * beatMs;

    if (distMs <= state.level.perfectMs) {
      return { judgment: "PERFECT", distMs };
    }
    if (distMs <= state.level.goodMs) {
      return { judgment: "GOOD", distMs };
    }
    return { judgment: "OFF_BEAT", distMs };
  }

  // Swept collision helpers
  function segmentCircleIntersect(x1, y1, x2, y2, cx, cy, r) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const fx = x1 - cx;
    const fy = y1 - cy;

    const a = dx * dx + dy * dy;
    if (a < 1e-6) {
      return fx * fx + fy * fy <= r * r ? 0 : null;
    }

    const b = 2 * (fx * dx + fy * dy);
    const c = fx * fx + fy * fy - r * r;
    const disc = b * b - 4 * a * c;
    if (disc < 0) return null;

    const sqrtDisc = Math.sqrt(disc);
    const t1 = (-b - sqrtDisc) / (2 * a);
    const t2 = (-b + sqrtDisc) / (2 * a);

    if (t1 >= 0 && t1 <= 1) return t1;
    if (t2 >= 0 && t2 <= 1) return t2;
    if (t1 < 0 && t2 > 1) return 0;
    return null;
  }

  function segmentRectIntersect(x1, y1, x2, y2, rx, ry, rw, rh) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    let t0 = 0;
    let t1 = 1;

    const checks = [
      [-dx, x1 - rx],
      [dx, rx + rw - x1],
      [-dy, y1 - ry],
      [dy, ry + rh - y1]
    ];

    for (let i = 0; i < 4; i++) {
      const p = checks[i][0];
      const q = checks[i][1];
      if (Math.abs(p) < 1e-8) {
        if (q < 0) return null;
      } else {
        const r = q / p;
        if (p < 0) {
          if (r > t1) return null;
          if (r > t0) t0 = r;
        } else {
          if (r < t0) return null;
          if (r < t1) t1 = r;
        }
      }
    }
    return t0 <= t1 ? t0 : null;
  }

  // Visual effects helpers
  function spawnParticles(x, y, color, count, speedScale) {
    const n = count || 12;
    const scale = speedScale || 1;
    for (let i = 0; i < n; i++) {
      const angle = (Math.PI * 2 * i) / n + (Math.random() - 0.5) * 0.45;
      const speed = (90 + Math.random() * 210) * scale;
      state.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.35 + Math.random() * 0.3,
        maxLife: 0.65,
        radius: 2.2 + Math.random() * 3.2,
        color
      });
    }
  }

  function spawnFloatingText(x, y, text, color, size) {
    state.floatingTexts.push({
      x,
      y,
      vy: -54,
      text,
      color,
      size: size || 16,
      life: 0.85,
      maxLife: 0.85
    });
  }

  function spawnShockwave(x, y, color, maxR) {
    state.shockwaves.push({
      x,
      y,
      r: 8,
      maxR: maxR || 70,
      color,
      life: 0.36,
      maxLife: 0.36
    });
  }

  function setJudgmentBanner(judgment) {
    if (judgment === "PERFECT") {
      state.lastJudgment = { text: "PERFECT!", color: "#ffd166", timer: 0.65 };
    } else if (judgment === "GOOD") {
      state.lastJudgment = { text: "GOOD", color: "#38e8ff", timer: 0.55 };
    } else {
      state.lastJudgment = { text: "OFF-BEAT!", color: "#ff4d7d", timer: 0.65 };
    }
  }

  // Shooting
  function tryShoot() {
    audio.unlock();

    if (state.mode === "TITLE") {
      startLevel(state.levelId, true);
      return;
    }
    if (state.mode !== "PLAYING") return;

    const nowPerf = performance.now();
    if (nowPerf - state.lastShotTimestamp < SHOOT_COOLDOWN_MS) return;

    if (state.arrowsLeft !== null && state.arrowsLeft <= 0) {
      return;
    }

    state.lastShotTimestamp = nowPerf;
    if (state.arrowsLeft !== null) {
      state.arrowsLeft -= 1;
    }

    const { judgment } = evaluateShotTiming();
    if (judgment === "PERFECT") {
      state.perfectCount += 1;
    } else if (judgment === "GOOD") {
      state.goodCount += 1;
    } else {
      state.offBeatCount += 1;
      state.combo = 0;
    }

    setJudgmentBanner(judgment);
    audio.playShoot(judgment);

    const dx = state.mouseX - ARCHER_X;
    const dy = state.mouseY - ARCHER_Y;
    const angle = Math.atan2(dy, dx);
    state.bowAngle = angle;
    state.bowRecoil = 1;

    const speed =
      judgment === "PERFECT" ? 1820 : judgment === "GOOD" ? 1520 : 940;

    const tipX = ARCHER_X + Math.cos(angle) * 30;
    const tipY = ARCHER_Y + Math.sin(angle) * 30;

    state.arrows.push({
      x: tipX,
      y: tipY,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      angle,
      judgment,
      trail: [{ x: tipX, y: tipY }],
      alive: true
    });

    if (judgment === "OFF_BEAT") {
      spawnFloatingText(ARCHER_X + 35, ARCHER_Y - 34, "OFF-BEAT!", "#ff4d7d", 14);
    }
  }

  // Collision resolution for one arrow step
  function stepArrow(arrow, dt) {
    const oldX = arrow.x;
    const oldY = arrow.y;
    const newX = oldX + arrow.vx * dt;
    const newY = oldY + arrow.vy * dt;

    let bestHit = null; // { t, type, obj }

    // 1. Closed Gates
    for (let i = 0; i < state.gates.length; i++) {
      const gate = state.gates[i];
      if (gate.open) continue;
      const t = segmentRectIntersect(oldX, oldY, newX, newY, gate.x, gate.y, gate.w, gate.h);
      if (t !== null && (!bestHit || t < bestHit.t)) {
        bestHit = { t, type: "gate", obj: gate };
      }
    }

    // 2. Switches
    for (let i = 0; i < state.switches.length; i++) {
      const sw = state.switches[i];
      const t = segmentCircleIntersect(oldX, oldY, newX, newY, sw.x, sw.y, sw.r + 4);
      if (t !== null && (!bestHit || t < bestHit.t)) {
        bestHit = { t, type: "switch", obj: sw };
      }
    }

    // 3. Targets
    for (let i = 0; i < state.targets.length; i++) {
      const tgt = state.targets[i];
      const hitRadius = tgt.r * Math.max(0.5, tgt.scale) + 5;
      const t = segmentCircleIntersect(oldX, oldY, newX, newY, tgt.x, tgt.y, hitRadius);
      if (t !== null && (!bestHit || t < bestHit.t)) {
        bestHit = { t, type: "target", obj: tgt, index: i };
      }
    }

    if (!bestHit) {
      arrow.x = newX;
      arrow.y = newY;
      arrow.trail.push({ x: newX, y: newY });
      if (arrow.trail.length > 9) arrow.trail.shift();

      if (newX < -40 || newX > LOGICAL_W + 40 || newY < -40 || newY > LOGICAL_H + 40) {
        arrow.alive = false;
      }
      return;
    }

    // Compute exact impact point
    const hitX = oldX + (newX - oldX) * bestHit.t;
    const hitY = oldY + (newY - oldY) * bestHit.t;
    arrow.alive = false;

    if (bestHit.type === "gate") {
      audio.playHit("OFF_BEAT");
      spawnParticles(hitX, hitY, bestHit.obj.color, 10, 0.85);
      spawnFloatingText(hitX, hitY - 12, "GATE BLOCKED!", "#ff6b8b", 14);
      return;
    }

    if (bestHit.type === "switch") {
      const sw = bestHit.obj;
      if (arrow.judgment === "OFF_BEAT") {
        audio.playHit("OFF_BEAT");
        spawnParticles(hitX, hitY, "#ff4d7d", 10, 0.8);
        spawnFloatingText(sw.x, sw.y - 26, "OFF-BEAT!", "#ff4d7d", 15);
        return;
      }

      if (!sw.active) {
        sw.active = true;
        sw.pulse = 1;
        audio.playSwitch();
        spawnShockwave(sw.x, sw.y, sw.color, 90);
        spawnParticles(sw.x, sw.y, sw.color, 18, 1.15);

        if (sw.kind === "gate") {
          const linkedGate = state.gates.find((g) => g.id === sw.targetId);
          if (linkedGate) {
            linkedGate.open = true;
            spawnShockwave(
              linkedGate.x + linkedGate.w / 2,
              linkedGate.y + linkedGate.h / 2,
              linkedGate.color,
              95
            );
            spawnFloatingText(sw.x, sw.y - 30, "GATE OPEN!", sw.color, 16);
          }
        } else if (sw.kind === "shield") {
          state.disabledShieldGroups.add(sw.targetId);
          spawnFloatingText(sw.x, sw.y - 30, "SHIELDS DOWN!", sw.color, 16);
          state.targets.forEach((t) => {
            if (t.shieldedBy === sw.targetId) {
              spawnParticles(t.x, t.y, "#38e8ff", 14, 1.0);
              spawnShockwave(t.x, t.y, "#38e8ff", 58);
            }
          });
        }

        // Reward on-beat switch hit with combo + points
        state.combo += 1;
        state.maxCombo = Math.max(state.maxCombo, state.combo);
        const mult = Math.min(4, 1 + Math.floor(state.combo / 3));
        const pts = (arrow.judgment === "PERFECT" ? 120 : 80) * mult;
        state.score += pts;
        spawnFloatingText(sw.x, sw.y - 50, `+${pts}`, "#ffd166", 14);
      } else {
        audio.playHit("GOOD");
        spawnParticles(hitX, hitY, sw.color, 8, 0.7);
        spawnFloatingText(sw.x, sw.y - 26, "ALREADY ACTIVE", "#93a4c8", 13);
      }
      return;
    }

    if (bestHit.type === "target") {
      const tgt = bestHit.obj;
      const isShielded = tgt.shieldedBy && !state.disabledShieldGroups.has(tgt.shieldedBy);

      if (isShielded) {
        audio.playHit("OFF_BEAT");
        spawnParticles(hitX, hitY, "#38e8ff", 12, 0.9);
        spawnShockwave(tgt.x, tgt.y, "#38e8ff", 46);
        spawnFloatingText(tgt.x, tgt.y - 28, "SHIELDED!", "#38e8ff", 15);
        return;
      }

      if (arrow.judgment === "OFF_BEAT") {
        audio.playHit("OFF_BEAT");
        tgt.hitFlash = 0.25;
        spawnParticles(hitX, hitY, "#ff4d7d", 9, 0.75);
        spawnFloatingText(tgt.x, tgt.y - 26, "OFF-BEAT! NO DMG", "#ff4d7d", 14);
        return;
      }

      // Valid rhythmic hit!
      tgt.hp -= 1;
      state.combo += 1;
      state.maxCombo = Math.max(state.maxCombo, state.combo);
      const mult = Math.min(4, 1 + Math.floor(state.combo / 3));
      const burstColor = arrow.judgment === "PERFECT" ? "#ffd166" : "#38e8ff";

      if (tgt.hp > 0) {
        audio.playBossDamage();
        tgt.hitFlash = 0.28;
        const chipPts = (arrow.judgment === "PERFECT" ? 180 : 120) * mult;
        state.score += chipPts;
        state.screenShake = 4;
        spawnParticles(hitX, hitY, burstColor, 14, 1.0);
        spawnShockwave(tgt.x, tgt.y, burstColor, 54);
        spawnFloatingText(
          tgt.x,
          tgt.y - 34,
          `${arrow.judgment}! CORE HP ${tgt.hp}/${tgt.maxHp} (+${chipPts})`,
          burstColor,
          15
        );
        return;
      }

      audio.playHit(arrow.judgment);
      const basePts = tgt.isBoss
        ? arrow.judgment === "PERFECT"
          ? 350
          : 250
        : arrow.judgment === "PERFECT"
        ? 150
        : 100;
      const gained = basePts * mult;
      state.score += gained;
      state.targetsDestroyed += 1;
      state.screenShake = tgt.isBoss ? 8 : arrow.judgment === "PERFECT" ? 5 : 2.5;

      spawnParticles(tgt.x, tgt.y, burstColor, tgt.isBoss ? 34 : arrow.judgment === "PERFECT" ? 22 : 14, tgt.isBoss ? 1.45 : 1.2);
      spawnShockwave(tgt.x, tgt.y, burstColor, tgt.isBoss ? 95 : arrow.judgment === "PERFECT" ? 68 : 48);
      spawnFloatingText(
        tgt.x,
        tgt.y - 24,
        `${tgt.isBoss ? "CORE SHATTERED!" : arrow.judgment + "!"} +${gained}`,
        burstColor,
        tgt.isBoss ? 20 : arrow.judgment === "PERFECT" ? 18 : 15
      );

      state.targets.splice(bestHit.index, 1);

      // Advance wave or win
      if (state.targets.length === 0) {
        if (state.waveIndex + 1 < state.level.waves.length) {
          loadWave(state.waveIndex + 1);
        } else {
          // Time & remaining arrow efficiency bonus
          const timeBonus = Math.round(state.timeRemaining * 15);
          const arrowBonus = state.arrowsLeft !== null ? state.arrowsLeft * 40 : 0;
          state.score += timeBonus + arrowBonus;
          state.mode = "WON";
          state.bestScores = saveBestScore(state.levelId, state.score, computeRank());
          updateTopBarUI();
          audio.playWin();
        }
      }
    }
  }

  // Main update loop
  function update(dt) {
    // Bow aim follows mouse smoothly even on title
    const dx = state.mouseX - ARCHER_X;
    const dy = state.mouseY - ARCHER_Y;
    state.bowAngle = Math.atan2(dy, dx);
    state.bowRecoil = Math.max(0, state.bowRecoil - dt * 6);

    if (state.mode !== "PLAYING") return;

    const dtMs = dt * 1000;
    state.elapsedMs += dtMs;
    state.timeRemaining = Math.max(0, state.timeRemaining - dt);
    state.waveBannerTimer = Math.max(0, state.waveBannerTimer - dt);
    state.waveIntroAnim = Math.min(1, state.waveIntroAnim + dt * 3.2);
    state.screenShake = Math.max(0, state.screenShake - dt * 22);

    // Beat trigger
    const beatMs = getBeatDurationMs();
    const beatIdx = Math.floor(state.elapsedMs / beatMs);
    if (beatIdx > state.lastBeatIndex) {
      state.lastBeatIndex = beatIdx;
      state.beatPulse = 1;
      audio.playBeat(beatIdx, state.levelId);
    } else {
      state.beatPulse = Math.max(0, state.beatPulse - dt * 3.8);
    }

    if (state.lastJudgment) {
      state.lastJudgment.timer -= dt;
      if (state.lastJudgment.timer <= 0) state.lastJudgment = null;
    }

    // Update gates
    for (let i = 0; i < state.gates.length; i++) {
      const g = state.gates[i];
      if (g.open && g.openProgress < 1) {
        g.openProgress = Math.min(1, g.openProgress + dt * 4.5);
      }
    }

    // Update switches
    for (let i = 0; i < state.switches.length; i++) {
      const s = state.switches[i];
      s.pulse = Math.max(0, s.pulse - dt * 2.5);
    }

    // Update targets (scale in + smooth motion)
    const tSec = state.elapsedMs / 1000;
    for (let i = 0; i < state.targets.length; i++) {
      const tgt = state.targets[i];
      tgt.scale = Math.min(1, tgt.scale + dt * 4.2);
      tgt.hitFlash = Math.max(0, tgt.hitFlash - dt);
      if (tgt.move) {
        const offset = Math.sin(tSec * tgt.move.speed + tgt.move.phase) * tgt.move.amp;
        if (tgt.move.axis === "x") {
          tgt.x = tgt.baseX + offset;
        } else {
          tgt.y = tgt.baseY + offset;
        }
      }
    }

    // Update arrows
    for (let i = state.arrows.length - 1; i >= 0; i--) {
      const arrow = state.arrows[i];
      stepArrow(arrow, dt);
      if (!arrow.alive) {
        state.arrows.splice(i, 1);
      }
    }

    // Update particles
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy *= 0.96;
      p.life -= dt;
      if (p.life <= 0) state.particles.splice(i, 1);
    }

    // Update shockwaves
    for (let i = state.shockwaves.length - 1; i >= 0; i--) {
      const sw = state.shockwaves[i];
      sw.life -= dt;
      const progress = 1 - sw.life / sw.maxLife;
      sw.r = 10 + (sw.maxR - 10) * progress;
      if (sw.life <= 0) state.shockwaves.splice(i, 1);
    }

    // Update floating texts
    for (let i = state.floatingTexts.length - 1; i >= 0; i--) {
      const ft = state.floatingTexts[i];
      ft.y += ft.vy * dt;
      ft.life -= dt;
      if (ft.life <= 0) state.floatingTexts.splice(i, 1);
    }

    // Lose checks
    if (state.mode === "PLAYING") {
      if (state.timeRemaining <= 0) {
        state.mode = "LOST";
        state.loseReason = "TIME EXPIRED!";
        updateTopBarUI();
        audio.playLose();
      } else if (
        state.arrowsLeft !== null &&
        state.arrowsLeft <= 0 &&
        state.arrows.length === 0 &&
        state.targetsDestroyed < state.totalTargets
      ) {
        state.mode = "LOST";
        state.loseReason = "OUT OF ARROWS!";
        updateTopBarUI();
        audio.playLose();
      }
    }
  }

  // Drawing helpers
  function drawBackground() {
    const grad = ctx.createLinearGradient(0, 0, 0, LOGICAL_H);
    grad.addColorStop(0, "#0b1326");
    grad.addColorStop(1, "#070b15");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

    // Subtle rhythmic grid
    const gridAlpha = 0.045 + state.beatPulse * 0.04;
    ctx.strokeStyle = `rgba(86, 156, 255, ${gridAlpha.toFixed(3)})`;
    ctx.lineWidth = 1;
    const step = 48;
    for (let x = step; x < LOGICAL_W; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 64);
      ctx.lineTo(x, 548);
      ctx.stroke();
    }
    for (let y = 96; y < 548; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(LOGICAL_W, y);
      ctx.stroke();
    }

    // Archer pedestal platform
    ctx.fillStyle = "#14203b";
    ctx.strokeStyle = "rgba(56, 232, 255, 0.35)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(54, ARCHER_Y + 34, 116, 20, 8);
    ctx.fill();
    ctx.stroke();
  }

  function drawEnergyLinks() {
    // Draw dashed lines connecting each switch to its linked gate or shielded targets
    ctx.save();
    ctx.setLineDash([7, 7]);
    ctx.lineDashOffset = -(state.elapsedMs * 0.04);
    ctx.lineWidth = 2;

    for (let i = 0; i < state.switches.length; i++) {
      const sw = state.switches[i];
      ctx.strokeStyle = sw.active ? "rgba(105, 240, 174, 0.25)" : `${sw.color}55`;

      if (sw.kind === "gate") {
        const g = state.gates.find((gate) => gate.id === sw.targetId);
        if (g) {
          ctx.beginPath();
          ctx.moveTo(sw.x, sw.y);
          ctx.lineTo(g.x + g.w / 2, g.y + g.h / 2);
          ctx.stroke();
        }
      } else if (sw.kind === "shield") {
        for (let j = 0; j < state.targets.length; j++) {
          const tgt = state.targets[j];
          if (tgt.shieldedBy === sw.targetId) {
            ctx.beginPath();
            ctx.moveTo(sw.x, sw.y);
            ctx.lineTo(tgt.x, tgt.y);
            ctx.stroke();
          }
        }
      }
    }
    ctx.restore();
  }

  function drawGates() {
    for (let i = 0; i < state.gates.length; i++) {
      const g = state.gates[i];
      const slideOffset = g.h * g.openProgress;
      const drawH = Math.max(0, g.h - slideOffset);

      // Gate top/bottom anchors
      ctx.fillStyle = "#263452";
      ctx.fillRect(g.x - 4, g.y - 8, g.w + 8, 10);
      ctx.fillRect(g.x - 4, g.y + g.h - 2, g.w + 8, 10);

      if (drawH > 2) {
        ctx.save();
        ctx.fillStyle = `${g.color}38`;
        ctx.strokeStyle = g.color;
        ctx.lineWidth = 2.5;
        ctx.shadowColor = g.color;
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.roundRect(g.x, g.y, g.w, drawH, 5);
        ctx.fill();
        ctx.stroke();

        // Energy slats
        ctx.strokeStyle = "#ffffff88";
        ctx.lineWidth = 1.5;
        for (let sy = g.y + 18; sy < g.y + drawH - 12; sy += 24) {
          ctx.beginPath();
          ctx.moveTo(g.x + 5, sy);
          ctx.lineTo(g.x + g.w - 5, sy);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Label
      ctx.fillStyle = g.open ? "#69f0ae" : "#ff8fa8";
      ctx.font = "bold 11px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(g.open ? "OPEN" : g.label, g.x + g.w / 2, g.y - 14);
    }
  }

  function drawSwitches() {
    for (let i = 0; i < state.switches.length; i++) {
      const sw = state.switches[i];
      const beatGlow = sw.active ? 0 : state.beatPulse * 5;
      const r = sw.r + beatGlow * 0.4;

      ctx.save();
      ctx.translate(sw.x, sw.y);

      // Outer ring
      ctx.beginPath();
      ctx.arc(0, 0, r + 5, 0, Math.PI * 2);
      ctx.strokeStyle = sw.active ? "#69f0ae" : sw.color;
      ctx.lineWidth = 2;
      ctx.globalAlpha = sw.active ? 0.85 : 0.45 + state.beatPulse * 0.45;
      ctx.stroke();

      // Crystal diamond body
      ctx.globalAlpha = 1;
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = sw.active ? "#1c4a3a" : "#19223b";
      ctx.strokeStyle = sw.active ? "#69f0ae" : sw.color;
      ctx.lineWidth = 3;
      ctx.shadowColor = sw.active ? "#69f0ae" : sw.color;
      ctx.shadowBlur = sw.active ? 10 : 12 + state.beatPulse * 8;
      const size = r * 1.15;
      ctx.beginPath();
      ctx.roundRect(-size / 2, -size / 2, size, size, 5);
      ctx.fill();
      ctx.stroke();

      // Center core
      ctx.fillStyle = sw.active ? "#69f0ae" : sw.color;
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Label below
      ctx.fillStyle = sw.active ? "#69f0ae" : "#e5edff";
      ctx.font = "bold 11px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(sw.active ? "ACTIVATED" : sw.label, sw.x, sw.y + r + 22);
    }
  }

  function drawTargets() {
    for (let i = 0; i < state.targets.length; i++) {
      const tgt = state.targets[i];
      const pulseScale = 1 + state.beatPulse * 0.1;
      const r = tgt.r * tgt.scale * pulseScale;
      const isShielded = tgt.shieldedBy && !state.disabledShieldGroups.has(tgt.shieldedBy);

      ctx.save();
      ctx.translate(tgt.x, tgt.y);

      // Beat halo
      ctx.beginPath();
      ctx.arc(0, 0, r + 6 + state.beatPulse * 4, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255, 209, 102, ${(0.22 + state.beatPulse * 0.55).toFixed(2)})`;
      ctx.lineWidth = 2;
      ctx.stroke();

      // Target rings (bullseye sprite or Rhythm Core Boss)
      if (tgt.isBoss) {
        ctx.fillStyle = tgt.hitFlash > 0 ? "#ffffff" : "#9d4edd";
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#16102e";
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#ff4d7d";
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.48, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#ffd166";
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.24, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = tgt.hitFlash > 0 ? "#ff4d7d" : "#ff5e7e";
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#f7f9ff";
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.66, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#ffd166";
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2);
        ctx.fill();
      }

      // Crisp outline
      ctx.strokeStyle = tgt.isBoss ? "#ffd166" : "#ffffff";
      ctx.lineWidth = tgt.isBoss ? 3 : 2;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();

      // Boss / multi-HP pips above target
      if (tgt.maxHp > 1) {
        const pipW = 16;
        const gap = 5;
        const totalW = tgt.maxHp * pipW + (tgt.maxHp - 1) * gap;
        const startX = -totalW / 2;
        const pipY = -r - 18;
        for (let h = 0; h < tgt.maxHp; h++) {
          ctx.fillStyle = h < tgt.hp ? "#ffd166" : "rgba(255, 255, 255, 0.16)";
          ctx.strokeStyle = "#ffffff88";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.roundRect(startX + h * (pipW + gap), pipY, pipW, 7, 3);
          ctx.fill();
          ctx.stroke();
        }
      }

      // Rotating Hex Shield if shielded
      if (isShielded) {
        ctx.save();
        ctx.rotate(state.elapsedMs * 0.0014);
        ctx.strokeStyle = "#38e8ff";
        ctx.fillStyle = "rgba(56, 232, 255, 0.14)";
        ctx.lineWidth = 2.5;
        ctx.shadowColor = "#38e8ff";
        ctx.shadowBlur = 12;
        const sr = r + 11;
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (Math.PI * 2 * k) / 6;
          const px = Math.cos(a) * sr;
          const py = Math.sin(a) * sr;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();
    }
  }

  function drawArcher() {
    ctx.save();
    ctx.translate(ARCHER_X, ARCHER_Y);

    // Beat aura around archer
    ctx.beginPath();
    ctx.arc(0, 0, 34 + state.beatPulse * 6, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(56, 232, 255, ${(0.18 + state.beatPulse * 0.38).toFixed(2)})`;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Quiver on back
    ctx.save();
    ctx.rotate(-0.32);
    ctx.fillStyle = "#8a5a3c";
    ctx.strokeStyle = "#d9a066";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-22, -14, 10, 30, 3);
    ctx.fill();
    ctx.stroke();
    // Fletchings peeking out
    ctx.fillStyle = "#38e8ff";
    ctx.fillRect(-21, -20, 3, 6);
    ctx.fillStyle = "#ffd166";
    ctx.fillRect(-16, -20, 3, 6);
    ctx.restore();

    // Body / Cloak
    ctx.fillStyle = "#1d3557";
    ctx.strokeStyle = "#38e8ff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-14, 34);
    ctx.lineTo(-10, -4);
    ctx.lineTo(10, -4);
    ctx.lineTo(14, 34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Head / Hood
    ctx.fillStyle = "#26466d";
    ctx.beginPath();
    ctx.arc(0, -14, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Visor glow
    ctx.fillStyle = "#ffd166";
    ctx.fillRect(3, -17, 7, 4);

    // Rotating Bow
    ctx.save();
    ctx.rotate(state.bowAngle);
    const recoilOffset = -state.bowRecoil * 6;
    ctx.translate(16 + recoilOffset, 0);

    // Bow limb arc
    ctx.strokeStyle = "#ffd166";
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, 0, 24, -Math.PI * 0.42, Math.PI * 0.42);
    ctx.stroke();

    // Bowstring
    const pull = state.bowRecoil > 0.1 ? 0 : -6;
    ctx.strokeStyle = "#cbe8ff";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(Math.cos(-Math.PI * 0.42) * 24, Math.sin(-Math.PI * 0.42) * 24);
    ctx.lineTo(pull, 0);
    ctx.lineTo(Math.cos(Math.PI * 0.42) * 24, Math.sin(Math.PI * 0.42) * 24);
    ctx.stroke();

    // Nocked arrow preview if player has arrows
    if (state.arrowsLeft === null || state.arrowsLeft > 0) {
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pull, 0);
      ctx.lineTo(26, 0);
      ctx.stroke();
      ctx.fillStyle = "#38e8ff";
      ctx.beginPath();
      ctx.moveTo(30, 0);
      ctx.lineTo(22, -4);
      ctx.lineTo(22, 4);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
    ctx.restore();

    // Subtle aim sightline
    if (state.mode === "PLAYING") {
      ctx.save();
      ctx.setLineDash([4, 9]);
      ctx.strokeStyle = "rgba(56, 232, 255, 0.22)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(ARCHER_X + Math.cos(state.bowAngle) * 46, ARCHER_Y + Math.sin(state.bowAngle) * 46);
      ctx.lineTo(state.mouseX, state.mouseY);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawArrows() {
    for (let i = 0; i < state.arrows.length; i++) {
      const a = state.arrows[i];
      const color =
        a.judgment === "PERFECT"
          ? "#ffd166"
          : a.judgment === "GOOD"
          ? "#38e8ff"
          : "#ff4d7d";

      // Trail
      if (a.trail.length > 1) {
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = a.judgment === "PERFECT" ? 4 : 2.5;
        ctx.globalAlpha = 0.55;
        ctx.beginPath();
        ctx.moveTo(a.trail[0].x, a.trail[0].y);
        for (let k = 1; k < a.trail.length; k++) {
          ctx.lineTo(a.trail[k].x, a.trail[k].y);
        }
        ctx.stroke();
        ctx.restore();
      }

      // Arrow body
      ctx.save();
      ctx.translate(a.x, a.y);
      ctx.rotate(a.angle);
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-18, 0);
      ctx.lineTo(10, 0);
      ctx.stroke();

      // Tip
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(15, 0);
      ctx.lineTo(6, -4.5);
      ctx.lineTo(6, 4.5);
      ctx.closePath();
      ctx.fill();

      // Fletching
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(-18, 0);
      ctx.lineTo(-24, -4);
      ctx.lineTo(-20, 0);
      ctx.lineTo(-24, 4);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }
  }

  function drawEffects() {
    for (let i = 0; i < state.shockwaves.length; i++) {
      const sw = state.shockwaves[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, sw.life / sw.maxLife);
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    for (let i = 0; i < state.particles.length; i++) {
      const p = state.particles[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (let i = 0; i < state.floatingTexts.length; i++) {
      const ft = state.floatingTexts[i];
      ctx.save();
      ctx.globalAlpha = Math.min(1, (ft.life / ft.maxLife) * 1.4);
      ctx.fillStyle = ft.color;
      ctx.font = `bold ${ft.size}px Segoe UI, sans-serif`;
      ctx.textAlign = "center";
      ctx.shadowColor = "rgba(0,0,0,0.85)";
      ctx.shadowBlur = 4;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
  }

  function drawCrosshairBeatRing() {
    if (state.mode !== "PLAYING") return;

    const phase = getBeatPhase(); // 0 -> 1 between beats
    // Ring shrinks from r=38 down to r=12 as phase approaches 1.0 (next beat)
    const shrinkR = 12 + (1 - phase) * 28;
    const timing = evaluateShotTiming();
    const inWindow = timing.judgment !== "OFF_BEAT";

    ctx.save();
    ctx.translate(state.mouseX, state.mouseY);

    // Outer shrinking beat ring
    ctx.beginPath();
    ctx.arc(0, 0, shrinkR, 0, Math.PI * 2);
    ctx.strokeStyle =
      timing.judgment === "PERFECT"
        ? "#ffd166"
        : timing.judgment === "GOOD"
        ? "#38e8ff"
        : "rgba(255, 255, 255, 0.35)";
    ctx.lineWidth = inWindow ? 2.5 : 1.5;
    ctx.stroke();

    // Inner fixed target reticle
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.strokeStyle = inWindow ? "#ffd166" : "rgba(236, 242, 255, 0.7)";
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = "#ffd166";
    ctx.fill();

    ctx.restore();
  }

  function drawTopHUD() {
    // Top HUD bar background
    ctx.fillStyle = "rgba(10, 16, 32, 0.9)";
    ctx.fillRect(0, 0, LOGICAL_W, 64);
    ctx.strokeStyle = "rgba(56, 232, 255, 0.25)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, 64);
    ctx.lineTo(LOGICAL_W, 64);
    ctx.stroke();

    // Level & BPM Badge
    ctx.fillStyle = "#38e8ff";
    ctx.font = "bold 13px Segoe UI, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(`LEVEL ${state.levelId} • ${state.level.bpm} BPM`, 22, 25);

    ctx.fillStyle = "#93a4c8";
    ctx.font = "12px Segoe UI, sans-serif";
    const wave = state.level.waves[state.waveIndex];
    ctx.fillText(wave ? wave.title : "", 22, 46);

    // Targets Progress
    drawHudCard(280, 10, 160, 44, "TARGETS", `${state.targetsDestroyed} / ${state.totalTargets}`, "#69f0ae");

    // Quiver / Arrows Cap
    let arrowText = "∞ UNLIMITED";
    let arrowColor = "#38e8ff";
    if (state.arrowsLeft !== null) {
      arrowText = `${state.arrowsLeft} / ${state.level.arrowCap}`;
      if (state.arrowsLeft <= 3) arrowColor = "#ff4d7d";
      else if (state.arrowsLeft <= 7) arrowColor = "#ffd166";
    }
    drawHudCard(456, 10, 165, 44, "QUIVER CAP", arrowText, arrowColor);

    // Score & Combo
    const mult = Math.min(4, 1 + Math.floor(state.combo / 3));
    drawHudCard(
      637,
      10,
      205,
      44,
      `SCORE  •  COMBO x${mult} (${state.combo})`,
      state.score.toLocaleString(),
      "#ffd166"
    );

    // Timer
    const tVal = `${state.timeRemaining.toFixed(1)}s`;
    const tColor =
      state.timeRemaining <= 7
        ? "#ff4d7d"
        : state.timeRemaining <= 15
        ? "#ffd166"
        : "#ecf2ff";
    drawHudCard(858, 10, 200, 44, "TIME REMAINING", tVal, tColor);
  }

  function drawHudCard(x, y, w, h, label, value, valueColor) {
    ctx.fillStyle = "rgba(22, 34, 62, 0.78)";
    ctx.strokeStyle = "rgba(147, 164, 200, 0.2)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#93a4c8";
    ctx.font = "bold 10px Segoe UI, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(label, x + 11, y + 16);

    ctx.fillStyle = valueColor;
    ctx.font = "bold 16px Segoe UI, sans-serif";
    ctx.fillText(value, x + 11, y + 36);
  }

  function drawWaveTipBanner() {
    if (state.mode !== "PLAYING") return;
    const wave = state.level.waves[state.waveIndex];
    if (!wave || !wave.tip) return;

    // In Level 1 (guided) keep tip visible nicely at top-center; in Level 2 show strongly during first seconds or faintly after
    const alpha = state.level.guided
      ? 0.92
      : state.waveBannerTimer > 0
      ? 0.95
      : 0.55;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = "rgba(12, 20, 40, 0.85)";
    ctx.strokeStyle = state.level.guided ? "rgba(255, 209, 102, 0.5)" : "rgba(56, 232, 255, 0.4)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(230, 74, 620, 30, 15);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = state.level.guided ? "#ffd166" : "#ecf2ff";
    ctx.font = "600 13px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(wave.tip, LOGICAL_W / 2, 94);
    ctx.restore();
  }

  function drawBeatMetronomeBar() {
    const barY = 552;
    const barH = 68;
    const centerX = LOGICAL_W / 2;
    const centerY = barY + 34;

    ctx.fillStyle = "rgba(10, 16, 32, 0.92)";
    ctx.fillRect(0, barY, LOGICAL_W, barH);
    ctx.strokeStyle = "rgba(56, 232, 255, 0.25)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, barY);
    ctx.lineTo(LOGICAL_W, barY);
    ctx.stroke();

    // Track lane
    const trackHalfW = 290;
    ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
    ctx.beginPath();
    ctx.roundRect(centerX - trackHalfW, centerY - 6, trackHalfW * 2, 12, 6);
    ctx.fill();

    // Sweet spot zone in center
    ctx.fillStyle = "rgba(255, 209, 102, 0.16)";
    ctx.beginPath();
    ctx.roundRect(centerX - 38, centerY - 12, 76, 24, 6);
    ctx.fill();

    // Moving converging beat markers (2 beats ahead on each side)
    const phase = getBeatPhase(); // 0..1
    for (let k = 0; k < 2; k++) {
      const distFrac = (k + (1 - phase)) / 2; // 1.0 -> 0.0
      const offset = distFrac * trackHalfW;
      const markerAlpha = Math.min(1, 1.15 - distFrac * 0.7);

      ctx.save();
      ctx.globalAlpha = markerAlpha;
      ctx.fillStyle = distFrac < 0.18 ? "#ffd166" : "#38e8ff";

      // Left marker
      ctx.beginPath();
      ctx.roundRect(centerX - offset - 3, centerY - 13, 6, 26, 3);
      ctx.fill();

      // Right marker
      ctx.beginPath();
      ctx.roundRect(centerX + offset - 3, centerY - 13, 6, 26, 3);
      ctx.fill();
      ctx.restore();
    }

    // Center Beat Diamond
    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.rotate(Math.PI / 4);
    const dSize = 16 + state.beatPulse * 6;
    ctx.fillStyle = state.beatPulse > 0.35 ? "#ffd166" : "#1a2b4d";
    ctx.strokeStyle = "#ffd166";
    ctx.lineWidth = 2.5;
    ctx.shadowColor = "#ffd166";
    ctx.shadowBlur = state.beatPulse * 14;
    ctx.beginPath();
    ctx.roundRect(-dSize / 2, -dSize / 2, dSize, dSize, 3);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Left / Right labels on metronome bar
    ctx.fillStyle = "#93a4c8";
    ctx.font = "bold 12px Segoe UI, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("BEAT METRONOME • FIRE ON DIAMOND PULSE", 24, centerY + 4);

    if (state.lastJudgment) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, state.lastJudgment.timer * 2);
      ctx.fillStyle = state.lastJudgment.color;
      ctx.font = "bold 18px Segoe UI, sans-serif";
      ctx.textAlign = "right";
      ctx.fillText(state.lastJudgment.text, LOGICAL_W - 28, centerY + 6);
      ctx.restore();
    } else {
      ctx.fillStyle = "#6c7fa6";
      ctx.font = "12px Segoe UI, sans-serif";
      ctx.textAlign = "right";
      ctx.fillText("PERFECT ±" + state.level.perfectMs + "ms", LOGICAL_W - 28, centerY + 4);
    }
  }

  function drawOverlayCard() {
    state.overlayButtons = [];
    if (state.mode === "PLAYING") {
      canvas.style.cursor = "crosshair";
      return;
    }

    ctx.save();
    ctx.fillStyle = "rgba(5, 9, 18, 0.74)";
    ctx.fillRect(0, 64, LOGICAL_W, LOGICAL_H - 64);

    const cardW = 540;
    const cardH = 340;
    const cx = LOGICAL_W / 2 - cardW / 2;
    const cy = LOGICAL_H / 2 - cardH / 2 + 8;

    ctx.fillStyle = "#101a30";
    ctx.strokeStyle =
      state.mode === "WON"
        ? "#69f0ae"
        : state.mode === "LOST"
        ? "#ff4d7d"
        : "#38e8ff";
    ctx.lineWidth = 2.5;
    ctx.shadowColor = "rgba(0, 0, 0, 0.65)";
    ctx.shadowBlur = 30;
    ctx.beginPath();
    ctx.roundRect(cx, cy, cardW, cardH, 16);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.textAlign = "center";

    if (state.mode === "TITLE") {
      ctx.fillStyle = "#38e8ff";
      ctx.font = "bold 13px Segoe UI, sans-serif";
      ctx.fillText(`STAGE ${state.levelId} BRIEFING`, LOGICAL_W / 2, cy + 44);

      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 30px Segoe UI, sans-serif";
      ctx.fillText(state.level.name, LOGICAL_W / 2, cy + 84);

      ctx.fillStyle = "#b9c7e6";
      ctx.font = "15px Segoe UI, sans-serif";
      ctx.fillText(state.level.subtitle, LOGICAL_W / 2, cy + 118);

      const bullets =
        state.levelId === 1
          ? [
              "• Aim with Mouse, shoot with Left Click or Spacebar.",
              "• Fire IN TIME with the beat pulse (off-beat shots deal 0 damage!).",
              "• Clear all 12 targets before the 48s timer runs out."
            ]
          : state.levelId === 2
          ? [
              "• Shoot Ruby & Cyan Switches ON-BEAT to open gates and drop shields.",
              "• Strict Quiver Cap: only 20 Arrows for the entire stage!",
              "• Clear all 10 targets before running out of arrows or time."
            ]
          : [
              "• Fast 128 BPM tempo with dual-gate chambers & shielded targets.",
              "• Strict Quiver Cap: 25 Arrows — defeat the 3-HP Rhythm Core Boss!",
              "• Clear all 11 targets before running out of arrows or time."
            ];

      ctx.textAlign = "left";
      ctx.fillStyle = "#dce6ff";
      ctx.font = "14px Segoe UI, sans-serif";
      bullets.forEach((line, idx) => {
        ctx.fillText(line, cx + 48, cy + 166 + idx * 28);
      });

      drawCanvasButton(
        LOGICAL_W / 2 - 115,
        cy + 266,
        230,
        46,
        `START LEVEL ${state.levelId}`,
        "#ffd166",
        "#151004",
        () => startLevel(state.levelId, true)
      );
    } else if (state.mode === "PAUSED") {
      ctx.fillStyle = "#38e8ff";
      ctx.font = "bold 14px Segoe UI, sans-serif";
      ctx.fillText(`LEVEL ${state.levelId} • ${state.level.bpm} BPM`, LOGICAL_W / 2, cy + 56);

      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 34px Segoe UI, sans-serif";
      ctx.fillText("GAME PAUSED", LOGICAL_W / 2, cy + 104);

      ctx.fillStyle = "#93a4c8";
      ctx.font = "15px Segoe UI, sans-serif";
      ctx.fillText("Press P or click Resume to lock back into the beat.", LOGICAL_W / 2, cy + 150);

      drawCanvasButton(
        LOGICAL_W / 2 - 195,
        cy + 240,
        180,
        46,
        "▶ RESUME",
        "#69f0ae",
        "#061810",
        () => togglePause()
      );
      drawCanvasButton(
        LOGICAL_W / 2 + 15,
        cy + 240,
        180,
        46,
        "↻ RESTART",
        "#ffd166",
        "#151004",
        () => startLevel(state.levelId, true)
      );
    } else if (state.mode === "WON") {
      ctx.fillStyle = state.levelId === 3 ? "#ffd166" : "#69f0ae";
      ctx.font = "bold 14px Segoe UI, sans-serif";
      ctx.fillText(
        state.levelId === 3 ? "GRAND VICTORY • ALL 3 STAGES CLEARED!" : "STAGE CLEARED!",
        LOGICAL_W / 2,
        cy + 46
      );

      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 32px Segoe UI, sans-serif";
      ctx.fillText(
        state.levelId === 1
          ? "Rhythm Rules Mastered!"
          : state.levelId === 2
          ? "Switches & Cap Conquered!"
          : "Master Rhythm Archer!",
        LOGICAL_W / 2,
        cy + 88
      );

      drawStatsSummary(cx, cy + 114, true);

      if (state.levelId < 3) {
        const nextId = state.levelId + 1;
        drawCanvasButton(
          LOGICAL_W / 2 - 195,
          cy + 268,
          180,
          44,
          `REPLAY LEVEL ${state.levelId}`,
          "#24355a",
          "#ecf2ff",
          () => startLevel(state.levelId, true)
        );
        drawCanvasButton(
          LOGICAL_W / 2 + 15,
          cy + 268,
          180,
          44,
          `NEXT: LEVEL ${nextId} →`,
          "#69f0ae",
          "#061810",
          () => startLevel(nextId, true)
        );
      } else {
        drawCanvasButton(
          LOGICAL_W / 2 - 195,
          cy + 268,
          180,
          44,
          "REPLAY FINALE",
          "#ffd166",
          "#151004",
          () => startLevel(3, true)
        );
        drawCanvasButton(
          LOGICAL_W / 2 + 15,
          cy + 268,
          180,
          44,
          "NEW RUN (LVL 1)",
          "#24355a",
          "#ecf2ff",
          () => startLevel(1, true)
        );
      }
    } else if (state.mode === "LOST") {
      ctx.fillStyle = "#ff4d7d";
      ctx.font = "bold 14px Segoe UI, sans-serif";
      ctx.fillText(state.loseReason || "STAGE FAILED", LOGICAL_W / 2, cy + 46);

      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 30px Segoe UI, sans-serif";
      ctx.fillText("Keep Locked to the Beat!", LOGICAL_W / 2, cy + 88);

      drawStatsSummary(cx, cy + 114, false);

      drawCanvasButton(
        LOGICAL_W / 2 - 115,
        cy + 268,
        230,
        46,
        "↻ RETRY LEVEL",
        "#ff4d7d",
        "#ffffff",
        () => startLevel(state.levelId, true)
      );
    }

    const hoveringBtn = state.overlayButtons.some(
      (b) =>
        state.mouseX >= b.x &&
        state.mouseX <= b.x + b.w &&
        state.mouseY >= b.y &&
        state.mouseY <= b.y + b.h
    );
    canvas.style.cursor = hoveringBtn ? "pointer" : "default";

    ctx.restore();
  }

  function drawStatsSummary(cx, topY, isWin) {
    const totalShots = state.perfectCount + state.goodCount + state.offBeatCount;
    const onBeatPct =
      totalShots > 0
        ? Math.round(((state.perfectCount + state.goodCount) / totalShots) * 100)
        : 0;
    const best = state.bestScores[state.levelId];
    const scoreText = isWin
      ? `${state.score.toLocaleString()} (Rank ${computeRank()})`
      : state.score.toLocaleString();

    const rows = [
      ["Score", scoreText],
      ["Targets Cleared", `${state.targetsDestroyed} / ${state.totalTargets}`],
      ["Beat Accuracy", `${onBeatPct}% (${state.perfectCount} Perfect, ${state.goodCount} Good)`],
      ["Max Combo", `x${state.maxCombo}`]
    ];
    if (state.arrowsLeft !== null) {
      rows.push(["Arrows Remaining", `${state.arrowsLeft} / ${state.level.arrowCap}`]);
    } else if (best) {
      rows.push(["Best Score", `${best.score.toLocaleString()} (Rank ${best.rank})`]);
    }

    ctx.fillStyle = "rgba(8, 13, 24, 0.7)";
    ctx.beginPath();
    ctx.roundRect(cx + 46, topY, 448, 132, 10);
    ctx.fill();

    rows.forEach((row, idx) => {
      const ry = topY + 26 + idx * 24;
      ctx.textAlign = "left";
      ctx.fillStyle = "#93a4c8";
      ctx.font = "14px Segoe UI, sans-serif";
      ctx.fillText(row[0], cx + 68, ry);

      ctx.textAlign = "right";
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 14px Segoe UI, sans-serif";
      ctx.fillText(row[1], cx + 472, ry);
    });
  }

  function drawCanvasButton(x, y, w, h, label, bg, fg, onClick) {
    const hovered =
      state.mouseX >= x &&
      state.mouseX <= x + w &&
      state.mouseY >= y &&
      state.mouseY <= y + h;

    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();

    if (hovered) {
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    ctx.fillStyle = fg;
    ctx.font = "bold 15px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(label, x + w / 2, y + h / 2 + 5);

    state.overlayButtons.push({ x, y, w, h, onClick });
  }

  function render() {
    ctx.save();
    if (state.screenShake > 0) {
      const sx = (Math.random() - 0.5) * state.screenShake * 1.5;
      const sy = (Math.random() - 0.5) * state.screenShake * 1.5;
      ctx.translate(sx, sy);
    }

    drawBackground();
    drawEnergyLinks();
    drawGates();
    drawSwitches();
    drawTargets();
    drawArcher();
    drawArrows();
    drawEffects();
    drawCrosshairBeatRing();
    ctx.restore();

    drawTopHUD();
    drawWaveTipBanner();
    drawBeatMetronomeBar();
    drawOverlayCard();
  }

  function frame(now) {
    if (!state.lastFrameTime) state.lastFrameTime = now;
    const dt = Math.min(0.05, (now - state.lastFrameTime) / 1000);
    state.lastFrameTime = now;

    update(dt);
    render();
    requestAnimationFrame(frame);
  }

  // Input listeners
  function updateMouseCoords(e) {
    const rect = canvas.getBoundingClientRect();
    state.mouseX = ((e.clientX - rect.left) / rect.width) * LOGICAL_W;
    state.mouseY = ((e.clientY - rect.top) / rect.height) * LOGICAL_H;
  }

  canvas.addEventListener("mousemove", updateMouseCoords);

  canvas.addEventListener("mousedown", (e) => {
    if (e.button !== 0) return;
    updateMouseCoords(e);
    audio.unlock();

    if (state.mode !== "PLAYING") {
      for (let i = 0; i < state.overlayButtons.length; i++) {
        const b = state.overlayButtons[i];
        if (
          state.mouseX >= b.x &&
          state.mouseX <= b.x + b.w &&
          state.mouseY >= b.y &&
          state.mouseY <= b.y + b.h
        ) {
          b.onClick();
          return;
        }
      }
      return;
    }

    tryShoot();
  });

  window.addEventListener("keydown", (e) => {
    if (e.code === "Space") {
      e.preventDefault();
      if (!e.repeat) tryShoot();
    } else if (e.key === "p" || e.key === "P" || e.key === "Escape") {
      togglePause();
    } else if (e.key === "r" || e.key === "R") {
      audio.unlock();
      startLevel(state.levelId, true);
    } else if (e.key === "m" || e.key === "M") {
      const muted = audio.toggleMute();
      btnMute.textContent = muted ? "Audio: OFF" : "Audio: ON";
      btnMute.classList.toggle("muted", muted);
    } else if (e.key === "1") {
      audio.unlock();
      startLevel(1, true);
    } else if (e.key === "2") {
      audio.unlock();
      startLevel(2, true);
    } else if (e.key === "3") {
      audio.unlock();
      startLevel(3, true);
    }
  });

  btnLevel1.addEventListener("click", () => {
    audio.unlock();
    startLevel(1, state.mode === "PLAYING");
  });

  btnLevel2.addEventListener("click", () => {
    audio.unlock();
    startLevel(2, state.mode === "PLAYING");
  });

  btnLevel3.addEventListener("click", () => {
    audio.unlock();
    startLevel(3, state.mode === "PLAYING");
  });

  btnPause.addEventListener("click", () => {
    audio.unlock();
    togglePause();
  });

  btnRestart.addEventListener("click", () => {
    audio.unlock();
    startLevel(state.levelId, true);
  });

  btnMute.addEventListener("click", () => {
    audio.unlock();
    const muted = audio.toggleMute();
    btnMute.textContent = muted ? "Audio: OFF" : "Audio: ON";
    btnMute.classList.toggle("muted", muted);
  });

  // Boot into Level 1 briefing screen
  startLevel(1, false);
  requestAnimationFrame(frame);
})(window);
