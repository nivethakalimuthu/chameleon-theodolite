(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const scoreEl = document.getElementById("scoreEl");
  const hitsEl = document.getElementById("hitsEl");
  const angleEl = document.getElementById("angleEl");
  const comboEl = document.getElementById("comboEl");
  const timeEl = document.getElementById("timeEl");
  const levelEl = document.getElementById("levelEl");
  const colorNameEl = document.getElementById("colorNameEl");
  const finalScoreEl = document.getElementById("finalScoreEl");
  const endTitleEl = document.getElementById("endTitleEl");
  const summaryText = document.getElementById("summaryText");
  const startOverlay = document.getElementById("startOverlay");
  const levelOverlay = document.getElementById("levelOverlay");
  const howToOverlay = document.getElementById("howToOverlay");
  const gameOverOverlay = document.getElementById("gameOverOverlay");
  const pauseOverlay = document.getElementById("pauseOverlay");
  const resumeBtn = document.getElementById("resumeBtn");
  const pauseMenuBtn = document.getElementById("pauseMenuBtn");
  const startBtn = document.getElementById("startBtn");
  const levelSelectBtn = document.getElementById("levelSelectBtn");
  const howToPlayBtn = document.getElementById("howToPlayBtn");
  const levelBackBtn = document.getElementById("levelBackBtn");
  const levelPlayBtn = document.getElementById("levelPlayBtn");
  const howToBackBtn = document.getElementById("howToBackBtn");
  const gameOverMenuBtn = document.getElementById("gameOverMenuBtn");
  const hudMenuBtn = document.getElementById("hudMenuBtn");
  const muteBtn = document.getElementById("muteBtn");
  const restartBtn = document.getElementById("restartBtn");
  const nextLevelBtn = document.getElementById("nextLevelBtn");
  const unlockBanner = document.getElementById("unlockBanner");
  const selectedLevelLabel = document.getElementById("selectedLevelLabel");
  const levelCards = Array.from(document.querySelectorAll(".level-card"));
  const swatches = Array.from(document.querySelectorAll(".swatch"));

  const W = canvas.width;
  const H = canvas.height;
  const PIVOT = { x: W / 2, y: H - 64 };
  const MAX_TONGUE_LEN = 640;
  const UNLOCK_STORAGE_KEY = "chameleon_theodolite_unlocked_level";

  const LEVELS = [
    { label: "Easy", name: "Easy — Canopy Dawn", time: 90, goalHits: 6, minSpeed: 38, speedRange: 30, maxTargets: 3, initialNodes: 3, spawnMin: 1.4, spawnRange: 0.8, lockHint: "", unlimitedAttempts: true },
    { label: "Medium", name: "Medium — Emerald Mist", time: 55, goalHits: 8, minSpeed: 78, speedRange: 68, maxTargets: 6, initialNodes: 4, spawnMin: 0.9, spawnRange: 0.7, lockHint: "Complete Easy", unlimitedAttempts: false },
    { label: "Hard", name: "Hard — Sunlit Ruins", time: 45, goalHits: 10, minSpeed: 125, speedRange: 115, maxTargets: 9, initialNodes: 7, spawnMin: 0.55, spawnRange: 0.45, lockHint: "Complete Medium", unlimitedAttempts: false },
  ];

  // Highest unlocked level index: 0 = Easy, 1 = Medium, 2 = Hard
  let highestUnlocked = 0;
  try {
    const saved = Number(localStorage.getItem(UNLOCK_STORAGE_KEY));
    if (!Number.isNaN(saved) && saved >= 0 && saved < LEVELS.length) {
      highestUnlocked = saved;
    }
  } catch (_) {}

  const PALETTE = [
    { name: "Red", hex: "#e74c3c", glow: "rgba(231, 76, 60, 0.45)" },
    { name: "Blue", hex: "#3498db", glow: "rgba(52, 152, 219, 0.45)" },
    { name: "Green", hex: "#2ecc71", glow: "rgba(46, 204, 113, 0.45)" },
    { name: "Yellow", hex: "#f1c40f", glow: "rgba(241, 196, 15, 0.45)" },
    { name: "Purple", hex: "#9b59b6", glow: "rgba(155, 89, 182, 0.45)" },
    { name: "Cyan", hex: "#00d2d3", glow: "rgba(0, 210, 211, 0.45)" },
  ];

  const CHARGE_TYPES = ["+", "−"];
  const RAIL_YS = [125, 225, 325];

  // Ambient fireflies and drifting leaves for the colourful jungle background
  const fireflies = Array.from({ length: 20 }, () => ({
    x: Math.random() * W,
    y: 40 + Math.random() * (H - 130),
    r: 1.5 + Math.random() * 2.5,
    phase: Math.random() * Math.PI * 2,
    speed: 1.2 + Math.random() * 1.8,
  }));

  const fallingLeaves = Array.from({ length: 10 }, () => ({
    x: Math.random() * W,
    y: Math.random() * H,
    speedY: 16 + Math.random() * 18,
    swayAmp: 14 + Math.random() * 18,
    phase: Math.random() * Math.PI * 2,
    color: ["#2ecc71", "#a3e635", "#facc15", "#ff6b6b", "#1abc9c"][Math.floor(Math.random() * 5)],
    size: 5 + Math.random() * 4,
  }));

  let selectedLevel = 0;
  let state = "start"; // "start" | "playing" | "gameover"
  let score = 0;
  let combo = 1;
  let hits = 0;
  let misses = 0;
  let timeLeft = LEVELS[0].time;
  let colorIndex = 0;
  let lastConnectedCharge = null;

  // Angle in radians: -PI (left) to 0 (right), -PI/2 is straight up
  let aimAngle = -Math.PI / 2;
  let targetAngle = -Math.PI / 2;
  let isDragging = false;
  let pointerMoved = false;
  const MIN_ANGLE = -Math.PI + 0.14;
  const MAX_ANGLE = -0.14;

  const keys = { left: false, right: false };

  let tongue = {
    active: false,
    extending: true,
    length: 0,
    angle: -Math.PI / 2,
    speed: 1150,
    hitTarget: false,
  };

  // Web Audio sound effects (zero external dependencies)
  let audioCtx = null;
  let muted = false;

  function playTone(freq, duration, type = "sine", vol = 0.08, endFreq = null) {
    if (muted) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === "suspended") audioCtx.resume();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
      if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(endFreq, audioCtx.currentTime + duration);
      }
      gain.gain.setValueAtTime(vol, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + duration);
    } catch (_) {}
  }

  const sfx = {
    fire: () => playTone(520, 0.12, "triangle", 0.07, 190),
    color: () => playTone(660, 0.07, "sine", 0.05, 820),
    connect: () => {
      playTone(523, 0.12, "sine", 0.09, 659);
      setTimeout(() => playTone(784, 0.18, "triangle", 0.08, 1046), 60);
    },
    error: () => playTone(180, 0.22, "sawtooth", 0.07, 110),
    win: () => {
      playTone(523, 0.15, "triangle", 0.09);
      setTimeout(() => playTone(659, 0.15, "triangle", 0.09), 110);
      setTimeout(() => playTone(784, 0.25, "triangle", 0.1), 220);
    },
    lose: () => playTone(260, 0.45, "sawtooth", 0.08, 95),
  };

  let particles = [];

  function spawnParticles(x, y, color, count = 14) {
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 65 + Math.random() * 145;
      particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        r: 2.5 + Math.random() * 3.5,
        color,
        life: 0.45 + Math.random() * 0.25,
        maxLife: 0.7,
      });
    }
  }

  let targets = [];
  let predatorEyes = [];
  let obstacles = [];
  let connections = [];
  let popups = [];
  let spawnTimer = 0;
  let predatorTimer = 2.0;
  let lastTime = 0;

  function setColor(index) {
    colorIndex = ((index % PALETTE.length) + PALETTE.length) % PALETTE.length;
    swatches.forEach((btn, i) => {
      btn.classList.toggle("active", i === colorIndex);
    });
    if (colorNameEl) {
      colorNameEl.textContent = PALETTE[colorIndex].name;
      colorNameEl.style.color = PALETTE[colorIndex].hex;
    }
    if (state === "playing") sfx.color();
  }

  function hideAllOverlays() {
    startOverlay.classList.add("hidden");
    levelOverlay.classList.add("hidden");
    howToOverlay.classList.add("hidden");
    pauseOverlay.classList.add("hidden");
    gameOverOverlay.classList.add("hidden");
  }

  function togglePause() {
    if (state === "playing") {
      state = "paused";
      pauseOverlay.classList.remove("hidden");
    } else if (state === "paused") {
      state = "playing";
      pauseOverlay.classList.add("hidden");
      lastTime = performance.now();
    }
  }

  function showMainMenu() {
    state = "start";
    tongue.active = false;
    hideAllOverlays();
    startOverlay.classList.remove("hidden");
  }

  function refreshLevelCards() {
    levelCards.forEach((card, i) => {
      const unlocked = i <= highestUnlocked;
      card.disabled = !unlocked;
      card.classList.toggle("locked", !unlocked);
      card.classList.toggle("active", unlocked && i === selectedLevel);

      const numEl = card.querySelector(".level-num");
      const statusEl = card.querySelector(".level-status");
      if (numEl) numEl.textContent = unlocked ? String(i + 1) : "🔒";
      if (statusEl) statusEl.textContent = unlocked ? "Unlocked" : LEVELS[i].lockHint;
    });
  }

  function selectLevel(index) {
    if (index > highestUnlocked) return;
    selectedLevel = Math.max(0, Math.min(highestUnlocked, index));
    refreshLevelCards();
    selectedLevelLabel.textContent = LEVELS[selectedLevel].name;
    levelEl.textContent = LEVELS[selectedLevel].label;
  }

  function updateHUD() {
    scoreEl.textContent = score;
    if (hitsEl) hitsEl.textContent = hits;
    comboEl.textContent = `x${combo}`;
    timeEl.textContent = Math.max(0, Math.ceil(timeLeft));
    levelEl.textContent = LEVELS[selectedLevel].label;
    const deg = Math.round((-aimAngle * 180) / Math.PI);
    angleEl.textContent = `${deg}°`;
  }

  function buildObstacles() {
    if (selectedLevel === 0) {
      // Level 1 (Easy): fewer obstacles, no dangerous chains
      obstacles = [
        { type: "rock", x: 185, y: 275, w: 62, h: 36 },
        { type: "platform", x: 605, y: 275, w: 105, h: 18 },
      ];
      return;
    }

    obstacles = [
      // Blocking rock
      { type: "rock", x: 185, y: 265, w: 68, h: 40 },
      // Blocking stone/wood platform
      { type: "platform", x: 565, y: 270, w: 130, h: 20 },
      // Dangerous hanging chain
      { type: "chain", x: 438, y: 40, w: 22, h: 115 },
    ];
    if (selectedLevel >= 1) {
      obstacles.push({ type: "rock", x: 690, y: 175, w: 58, h: 36 });
      obstacles.push({ type: "platform", x: 105, y: 185, w: 110, h: 18 });
    }
    if (selectedLevel >= 2) {
      // Narrow laser paths & moving danger zones for Level 3 (Hard)
      obstacles.push({ type: "chain", x: 290, y: 55, w: 22, h: 115, baseX: 290, moveAmp: 24, moveSpeed: 1.8 });
      obstacles.push({ type: "chain", x: 615, y: 50, w: 22, h: 105, baseX: 615, moveAmp: 24, moveSpeed: 2.1 });
      obstacles.push({ type: "platform", x: 342, y: 245, w: 68, h: 18, baseX: 342, moveAmp: 20, moveSpeed: 1.4 });
      obstacles.push({ type: "platform", x: 490, y: 245, w: 68, h: 18, baseX: 490, moveAmp: 20, moveSpeed: 1.4 });
    }
  }

  function pointInObstacle(px, py, obs) {
    return px >= obs.x && px <= obs.x + obs.w && py >= obs.y && py <= obs.y + obs.h;
  }

  function raycastObstacles(startX, startY, dirX, dirY, maxLen) {
    const step = 6;
    for (let d = 0; d <= maxLen; d += step) {
      const px = startX + dirX * d;
      const py = startY + dirY * d;
      for (let i = 0; i < obstacles.length; i++) {
        if (pointInObstacle(px, py, obstacles[i])) {
          return { hit: true, dist: d, x: px, y: py, obstacle: obstacles[i] };
        }
      }
      if (px < 0 || px > W || py < 0) {
        return { hit: false, dist: d, x: px, y: py, obstacle: null };
      }
    }
    return { hit: false, dist: maxLen, x: startX + dirX * maxLen, y: startY + dirY * maxLen, obstacle: null };
  }

  function resetGame() {
    const lvl = LEVELS[selectedLevel];
    score = 0;
    combo = 1;
    hits = 0;
    misses = 0;
    timeLeft = lvl.time;
    lastConnectedCharge = null;
    aimAngle = -Math.PI / 2;
    targetAngle = -Math.PI / 2;
    isDragging = false;
    pointerMoved = false;
    tongue.active = false;
    tongue.length = 0;
    targets = [];
    predatorEyes = [];
    connections = [];
    particles = [];
    popups = [];
    buildObstacles();
    spawnTimer = 0.25;
    predatorTimer = 2.5;
    setColor(0);
    for (let i = 0; i < lvl.initialNodes; i++) {
      spawnTarget();
    }
    updateHUD();
  }

  function startGame() {
    resetGame();
    state = "playing";
    hideAllOverlays();
    lastTime = performance.now();
  }

  function spawnPredatorEye() {
    const r = 16;
    const x = 110 + Math.random() * (W - 220);
    const y = 95 + Math.random() * 260;
    const angle = Math.random() * Math.PI * 2;
    const isEasy = selectedLevel === 0;
    const isMedium = selectedLevel === 1;
    const speed = isEasy
      ? 10 + Math.random() * 10
      : isMedium
      ? 18 + Math.random() * 14
      : 34 + Math.random() * 24;
    predatorEyes.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius: r,
      minRadius: 16,
      maxRadius: isEasy ? 26 : isMedium ? 32 : 40,
      growRate: isEasy ? 1.2 : isMedium ? 2.2 : 4.2,
      blinkPhase: Math.random() * Math.PI * 2,
    });
  }

  function endGame(reason = "", isWin = false) {
    state = "gameover";
    finalScoreEl.textContent = score;

    if (endTitleEl) {
      endTitleEl.textContent = isWin ? "LEVEL COMPLETED!" : "GAME OVER";
      endTitleEl.style.color = isWin ? "#4ae68c" : "#ff6b6b";
    }

    if (!isWin) {
      sfx.lose();
      summaryText.textContent = `${reason || "Time ran out!"} · Connected ${hits}/${LEVELS[selectedLevel].goalHits}`;
      unlockBanner.classList.add("hidden");
      nextLevelBtn.classList.add("hidden");
      gameOverOverlay.classList.remove("hidden");
      return;
    }

    sfx.win();
    summaryText.textContent = `${LEVELS[selectedLevel].name} · All ${hits} connections completed!`;

    let unlockedText = "";
    if (selectedLevel < LEVELS.length - 1 && highestUnlocked < selectedLevel + 1) {
      highestUnlocked = selectedLevel + 1;
      try {
        localStorage.setItem(UNLOCK_STORAGE_KEY, String(highestUnlocked));
      } catch (_) {}
      unlockedText = `Unlocked ${LEVELS[highestUnlocked].label}!`;
    }

    refreshLevelCards();

    if (unlockedText) {
      unlockBanner.textContent = unlockedText;
      unlockBanner.classList.remove("hidden");
    } else {
      unlockBanner.classList.add("hidden");
    }

    if (selectedLevel < LEVELS.length - 1 && selectedLevel + 1 <= highestUnlocked) {
      nextLevelBtn.textContent = `Next Level`;
      nextLevelBtn.classList.remove("hidden");
    } else {
      nextLevelBtn.classList.add("hidden");
    }

    gameOverOverlay.classList.remove("hidden");
  }

  function spawnTarget() {
    const lvl = LEVELS[selectedLevel];
    const fromLeft = Math.random() < 0.5;
    const cIdx = Math.floor(Math.random() * PALETTE.length);
    const radius = 20 + Math.random() * 8;
    const speed = lvl.minSpeed + Math.random() * lvl.speedRange;

    // Pick a rail and ensure no two nodes with the same charge share the same rail
    const railIndex = Math.floor(Math.random() * RAIL_YS.length);
    const railNodes = targets.filter((t) => t.railIndex === railIndex);
    const hasPos = railNodes.some((t) => t.chargeType === "+");
    const hasNeg = railNodes.some((t) => t.chargeType === "−");

    let chargeType;
    if (hasPos && hasNeg) {
      // Rail already has one positive and one negative node; try another rail next spawn
      return;
    } else if (hasPos) {
      chargeType = "−";
    } else if (hasNeg) {
      chargeType = "+";
    } else {
      chargeType = CHARGE_TYPES[Math.floor(Math.random() * CHARGE_TYPES.length)];
    }

    const y = RAIL_YS[railIndex];
    targets.push({
      x: fromLeft ? -radius - 10 : W + radius + 10,
      y,
      railIndex,
      vx: fromLeft ? speed : -speed,
      radius,
      colorIndex: cIdx,
      color: PALETTE[cIdx].name,
      chargeType,
      bobPhase: Math.random() * Math.PI * 2,
      bobAmp: 4,
      baseY: y,
    });
  }

  function addPopup(x, y, text, color) {
    popups.push({ x, y, text, color, life: 0.9, maxLife: 0.9 });
  }

  function fireTongue() {
    if (state !== "playing" || tongue.active) return;
    tongue.active = true;
    tongue.extending = true;
    tongue.length = 28;
    tongue.angle = aimAngle;
    tongue.hitTarget = false;
    sfx.fire();
  }

  function update(dt) {
    if (state !== "playing") return;

    // Timer
    timeLeft -= dt;
    if (timeLeft <= 0) {
      timeLeft = 0;
      updateHUD();
      endGame("Time ran out!", false);
      return;
    }

    // Keyboard aiming
    const turnSpeed = 2.0;
    if (keys.left) {
      targetAngle -= turnSpeed * dt;
    }
    if (keys.right) {
      targetAngle += turnSpeed * dt;
    }
    targetAngle = Math.max(MIN_ANGLE, Math.min(MAX_ANGLE, targetAngle));

    // Smoothly rotate laser toward targetAngle
    const smoothFactor = 1 - Math.exp(-14 * dt);
    aimAngle += (targetAngle - aimAngle) * smoothFactor;
    aimAngle = Math.max(MIN_ANGLE, Math.min(MAX_ANGLE, aimAngle));

    // Spawning
    const lvl = LEVELS[selectedLevel];
    spawnTimer -= dt;
    if (spawnTimer <= 0 && targets.length < lvl.maxTargets) {
      spawnTarget();
      spawnTimer = lvl.spawnMin + Math.random() * lvl.spawnRange;
    }

    // Update targets
    for (let i = targets.length - 1; i >= 0; i--) {
      const t = targets[i];
      t.x += t.vx * dt;
      t.bobPhase += dt * 2.5;
      t.y = t.baseY + Math.sin(t.bobPhase) * t.bobAmp;

      if (t.x < -80 || t.x > W + 80) {
        targets.splice(i, 1);
      }
    }

    // Moving danger zones (Level 3 chains and narrow corridor platforms)
    const nowSec = performance.now() * 0.001;
    obstacles.forEach((obs, idx) => {
      if (obs.moveAmp) {
        obs.x = obs.baseX + Math.sin(nowSec * obs.moveSpeed + idx) * obs.moveAmp;
      }
    });

    // Predator eye spawning & movement
    predatorTimer -= dt;
    const maxPredators = 1 + selectedLevel;
    if (predatorTimer <= 0 && predatorEyes.length < maxPredators) {
      spawnPredatorEye();
      predatorTimer = 4.5 - selectedLevel * 0.7;
    }

    for (let i = predatorEyes.length - 1; i >= 0; i--) {
      const p = predatorEyes[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.blinkPhase += dt * 3;
      if (p.radius < p.maxRadius) {
        p.radius = Math.min(p.maxRadius, p.radius + p.growRate * dt);
      }
      // Bounce softly inside canopy bounds
      if (p.x < 70 || p.x > W - 70) p.vx *= -1;
      if (p.y < 70 || p.y > 380) p.vy *= -1;
    }

    // Update tongue
    if (tongue.active) {
      if (tongue.extending) {
        tongue.length += tongue.speed * dt;
        const tipX = PIVOT.x + Math.cos(tongue.angle) * tongue.length;
        const tipY = PIVOT.y + Math.sin(tongue.angle) * tongue.length;

        // Check collision with blocking obstacles (rocks, platforms, dangerous chains)
        for (let i = 0; i < obstacles.length; i++) {
          const obs = obstacles[i];
          if (pointInObstacle(tipX, tipY, obs)) {
            tongue.extending = false;
            if (obs.type === "chain") {
              misses += 1;
              combo = 1;
              score = Math.max(0, score - 10);
              addPopup(tipX, tipY - 12, "⚠ DANGER CHAIN -10", "#ff6b6b");
            } else {
              addPopup(tipX, tipY - 12, "BLOCKED", "#ffe285");
            }
            break;
          }
        }

        if (tongue.extending) {
          // Check collision with dangerous predator eyes
          for (let i = 0; i < predatorEyes.length; i++) {
            const p = predatorEyes[i];
            if (Math.hypot(tipX - p.x, tipY - p.y) <= p.radius + 6) {
              if (LEVELS[selectedLevel].unlimitedAttempts) {
                tongue.extending = false;
                combo = 1;
                addPopup(p.x, p.y - 16, "TRY AGAIN — AVOID EYES!", "#ffbe3b");
                break;
              }
              tongue.active = false;
              addPopup(p.x, p.y - 16, "PREDATOR ALERT!", "#ff4757");
              endGame("Caught by a Predator Eye!", false);
              return;
            }
          }
        }

        if (tongue.extending) {
          // Check collision with energy nodes
          for (let i = targets.length - 1; i >= 0; i--) {
          const t = targets[i];
          const dx = tipX - t.x;
          const dy = tipY - t.y;
          if (Math.hypot(dx, dy) <= t.radius + 9) {
            tongue.hitTarget = true;
            tongue.extending = false;
            const sameChargeOnRail = targets.some(
              (other) => other !== t && other.railIndex === t.railIndex && other.chargeType === t.chargeType
            );
            const mustAlternateCharge = selectedLevel >= 1 && lastConnectedCharge !== null && lastConnectedCharge === t.chargeType;
            const isCorrect = t.colorIndex === colorIndex && !sameChargeOnRail && !mustAlternateCharge;
            connections.push({
              x1: PIVOT.x + Math.cos(tongue.angle) * 34,
              y1: PIVOT.y + Math.sin(tongue.angle) * 34,
              x2: t.x,
              y2: t.y,
              correct: isCorrect,
              life: 0.55,
              maxLife: 0.55,
            });
            if (isCorrect) {
              lastConnectedCharge = t.chargeType;
              const distBonus = Math.round(tongue.length / 25);
              const pts = (10 + distBonus) * combo;
              score += pts;
              hits += 1;
              combo = Math.min(combo + 1, 8);
              addPopup(t.x, t.y - 10, `CONNECTED +${pts}`, "#2ecc71");
              spawnParticles(t.x, t.y, PALETTE[t.colorIndex].hex, 18);
              sfx.connect();
              targets.splice(i, 1);
              if (hits >= LEVELS[selectedLevel].goalHits) {
                tongue.active = false;
                updateHUD();
                endGame("", true);
                return;
              }
            } else if (mustAlternateCharge) {
              const needed = lastConnectedCharge === "+" ? "−" : "+";
              misses += 1;
              combo = 1;
              score = Math.max(0, score - 5);
              addPopup(t.x, t.y - 12, `⚠ ALTERNATE CHARGE: NEED ${needed}`, "#ffbe3b");
              spawnParticles(t.x, t.y, "#ffbe3b", 10);
              sfx.error();
            } else if (sameChargeOnRail) {
              misses += 1;
              combo = 1;
              score = Math.max(0, score - 5);
              addPopup(t.x, t.y - 12, "⚠ INVALID: SAME CHARGE ON RAIL", "#ff6b6b");
              spawnParticles(t.x, t.y, "#ff6b6b", 10);
              sfx.error();
            } else {
              misses += 1;
              combo = 1;
              score = Math.max(0, score - 5);
              addPopup(t.x, t.y - 10, "⚠ WRONG NODE COLOUR -5", "#e74c3c");
              spawnParticles(t.x, t.y, "#e74c3c", 10);
              sfx.error();
            }
            break;
          }
          }
        }

        if (
          tongue.length >= MAX_TONGUE_LEN ||
          tipX < 0 ||
          tipX > W ||
          tipY < 0
        ) {
          tongue.extending = false;
        }
      } else {
        tongue.length -= tongue.speed * 1.45 * dt;
        if (tongue.length <= 0) {
          tongue.length = 0;
          tongue.active = false;
        }
      }
    }

    // Update connection feedback beams
    for (let i = connections.length - 1; i >= 0; i--) {
      connections[i].life -= dt;
      if (connections[i].life <= 0) connections.splice(i, 1);
    }

    // Update energy particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }

    // Update popups
    for (let i = popups.length - 1; i >= 0; i--) {
      const p = popups[i];
      p.y -= 38 * dt;
      p.life -= dt;
      if (p.life <= 0) popups.splice(i, 1);
    }

    updateHUD();
  }

  function drawJungleTree(x, baseY, height, trunkW, canopyColor, accentColor, sway) {
    // Trunk
    ctx.fillStyle = "#5c3a21";
    ctx.beginPath();
    ctx.moveTo(x - trunkW * 0.65, baseY);
    ctx.quadraticCurveTo(x - trunkW * 0.35 + sway * 0.3, baseY - height * 0.5, x - trunkW * 0.25 + sway, baseY - height);
    ctx.lineTo(x + trunkW * 0.25 + sway, baseY - height);
    ctx.quadraticCurveTo(x + trunkW * 0.35 + sway * 0.3, baseY - height * 0.5, x + trunkW * 0.65, baseY);
    ctx.closePath();
    ctx.fill();

    // Canopy puffs
    const cy = baseY - height;
    const cx = x + sway;
    ctx.fillStyle = canopyColor;
    ctx.beginPath();
    ctx.arc(cx - 28, cy + 8, 30, 0, Math.PI * 2);
    ctx.arc(cx + 28, cy + 8, 28, 0, Math.PI * 2);
    ctx.arc(cx, cy - 10, 36, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.arc(cx - 10, cy - 16, 20, 0, Math.PI * 2);
    ctx.arc(cx + 18, cy - 4, 18, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawFlower(x, y, petalColor, centerColor, scale = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = petalColor;
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 5, Math.sin(a) * 5, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = centerColor;
    ctx.beginPath();
    ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawRock(x, y, rx, ry) {
    ctx.fillStyle = "#4d5d53";
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#6c8073";
    ctx.beginPath();
    ctx.ellipse(x - rx * 0.18, y - ry * 0.25, rx * 0.6, ry * 0.45, -0.15, 0, Math.PI * 2);
    ctx.fill();
    // Moss cap
    ctx.fillStyle = "#34c759";
    ctx.beginPath();
    ctx.ellipse(x - rx * 0.1, y - ry * 0.55, rx * 0.65, ry * 0.3, 0, Math.PI, 0);
    ctx.fill();
  }

  function drawBackground(now = performance.now()) {
    const t = now * 0.001;

    // Vibrant colourful jungle sky
    const skyGrad = ctx.createLinearGradient(0, 0, 0, H);
    skyGrad.addColorStop(0, "#1490a8");
    skyGrad.addColorStop(0.3, "#43c59e");
    skyGrad.addColorStop(0.58, "#f7dc7a");
    skyGrad.addColorStop(1, "#0d2b22");
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, W, H);

    // Warm sun glow
    const sunGrad = ctx.createRadialGradient(W * 0.72, 110, 18, W * 0.72, 110, 220);
    sunGrad.addColorStop(0, "rgba(255, 249, 200, 0.96)");
    sunGrad.addColorStop(0.35, "rgba(255, 224, 120, 0.42)");
    sunGrad.addColorStop(1, "rgba(255, 224, 120, 0)");
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 0, W, H);

    // Drifting sunbeams
    ctx.save();
    ctx.fillStyle = "rgba(255, 246, 190, 0.08)";
    for (let i = 0; i < 4; i++) {
      const shift = Math.sin(t * 0.4 + i) * 18;
      const x = 130 + i * 215 + shift;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 75, 0);
      ctx.lineTo(x - 65, H);
      ctx.lineTo(x - 165, H);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Distant teal-green jungle hills
    ctx.fillStyle = "#1f6f63";
    ctx.beginPath();
    ctx.moveTo(0, H);
    ctx.lineTo(0, 330);
    ctx.quadraticCurveTo(180, 255, 360, 325);
    ctx.quadraticCurveTo(560, 240, 740, 315);
    ctx.quadraticCurveTo(840, 280, W, 320);
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fill();

    // Deep central chasm backdrop with rising glowing mist
    const chasmGrad = ctx.createLinearGradient(0, 360, 0, H);
    chasmGrad.addColorStop(0, "#103b32");
    chasmGrad.addColorStop(0.55, "#071d1a");
    chasmGrad.addColorStop(1, "#030d0c");
    ctx.fillStyle = chasmGrad;
    ctx.fillRect(0, 360, W, H - 360);

    // Rising mist bands inside the deep chasm
    for (let i = 0; i < 3; i++) {
      const mistY = 475 - ((t * 16 + i * 40) % 105);
      const mistAlpha = 0.09 + 0.06 * Math.sin(t + i * 2);
      ctx.fillStyle = `rgba(145, 242, 205, ${mistAlpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(W * 0.5 + Math.sin(t * 0.5 + i) * 45, mistY, 220 - i * 20, 22, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Background jungle trees on the ridges
    drawJungleTree(120, 410, 145, 20, "#198754", "#2ecc71", Math.sin(t * 0.9) * 4);
    drawJungleTree(245, 425, 110, 16, "#147a5e", "#27ae60", Math.sin(t * 1.1 + 1) * 3);
    drawJungleTree(675, 420, 125, 18, "#147a5e", "#27ae60", Math.sin(t * 1.0 + 2) * 3);
    drawJungleTree(800, 405, 155, 22, "#198754", "#2ecc71", Math.sin(t * 0.8 + 0.5) * 4);

    // Deep chasm cliffs (left and right ledges framing the gorge)
    ctx.fillStyle = "#124228";
    ctx.beginPath();
    ctx.moveTo(0, H);
    ctx.lineTo(0, 415);
    ctx.quadraticCurveTo(140, 395, 260, 430);
    ctx.lineTo(315, H);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(W, H);
    ctx.lineTo(W, 410);
    ctx.quadraticCurveTo(760, 390, 640, 428);
    ctx.lineTo(585, H);
    ctx.closePath();
    ctx.fill();

    // Central rocky pillar / bridge ledge holding the theodolite
    ctx.fillStyle = "#184f31";
    ctx.beginPath();
    ctx.moveTo(355, H);
    ctx.lineTo(385, 488);
    ctx.quadraticCurveTo(PIVOT.x, 468, 515, 488);
    ctx.lineTo(545, H);
    ctx.closePath();
    ctx.fill();

    // Mossy rocks along the ledges
    drawRock(95, 442, 34, 18);
    drawRock(210, 462, 26, 14);
    drawRock(700, 460, 28, 15);
    drawRock(815, 438, 36, 19);
    drawRock(405, 518, 22, 12);
    drawRock(498, 520, 24, 13);

    // Colourful jungle flowers on the rocks & banks
    drawFlower(62, 424, "#ff5e7e", "#ffe066", 1.1);
    drawFlower(145, 432, "#feca57", "#ff6b6b", 0.95);
    drawFlower(236, 448, "#54a0ff", "#ffe066", 0.85);
    drawFlower(668, 446, "#ff9ff3", "#ffe066", 0.9);
    drawFlower(760, 426, "#ff6b6b", "#fff2a6", 1.1);
    drawFlower(855, 422, "#feca57", "#e84393", 1.0);

    // Swaying hanging jungle vines with blossoms
    ctx.save();
    ctx.strokeStyle = "#1b8a42";
    ctx.lineWidth = 4;
    const vines = [65, 160, 745, 835];
    vines.forEach((vx, idx) => {
      const sway = Math.sin(t * 1.4 + idx) * 10;
      const len = idx % 2 === 0 ? 155 : 110;
      ctx.beginPath();
      ctx.moveTo(vx, 0);
      ctx.quadraticCurveTo(vx + sway, len * 0.5, vx - sway * 0.5, len);
      ctx.stroke();

      // Tiny vine leaves
      ctx.fillStyle = "#2ecc71";
      ctx.beginPath();
      ctx.ellipse(vx + sway * 0.45 + 7, len * 0.45, 9, 4, 0.4, 0, Math.PI * 2);
      ctx.ellipse(vx + sway * 0.15 - 7, len * 0.72, 9, 4, -0.4, 0, Math.PI * 2);
      ctx.fill();

      drawFlower(vx - sway * 0.5, len, PALETTE[idx % PALETTE.length].hex, "#fff5b8", 0.95);
    });

    // Left & right foreground tropical leaf silhouettes
    const leafColors = ["#27ae60", "#2ecc71", "#16a085"];
    for (let i = 0; i < 3; i++) {
      const leafSway = Math.sin(t * 1.2 + i) * 0.05;
      ctx.fillStyle = leafColors[i];
      ctx.beginPath();
      ctx.ellipse(-10, 455 - i * 45, 95 - i * 12, 26, -0.35 + i * 0.15 + leafSway, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(W + 10, 455 - i * 45, 95 - i * 12, 26, 0.35 - i * 0.15 - leafSway, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Gently falling colourful leaves
    ctx.save();
    fallingLeaves.forEach((leaf) => {
      const ly = (leaf.y + t * leaf.speedY) % (H + 30) - 15;
      const lx = leaf.x + Math.sin(t * 1.5 + leaf.phase) * leaf.swayAmp;
      ctx.translate(lx, ly);
      ctx.rotate(Math.sin(t * 2 + leaf.phase) * 0.7);
      ctx.fillStyle = leaf.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, leaf.size, leaf.size * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    });
    ctx.restore();

    // Glowing fireflies
    ctx.save();
    fireflies.forEach((f) => {
      const alpha = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(t * f.speed + f.phase));
      ctx.fillStyle = `rgba(255, 243, 148, ${alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(f.x, f.y + Math.sin(t + f.phase) * 6, f.r, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();

    // Horizontal energy rails
    ctx.save();
    ctx.strokeStyle = "rgba(255, 240, 180, 0.35)";
    ctx.lineWidth = 3;
    ctx.setLineDash([12, 8]);
    RAIL_YS.forEach((ry) => {
      ctx.beginPath();
      ctx.moveTo(0, ry);
      ctx.lineTo(W, ry);
      ctx.stroke();
    });
    ctx.setLineDash([]);
    ctx.restore();

    // Theodolite survey grid arcs
    ctx.save();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
    ctx.lineWidth = 1;
    for (let r = 100; r <= 600; r += 100) {
      ctx.beginPath();
      ctx.arc(PIVOT.x, PIVOT.y, r, Math.PI, 0);
      ctx.stroke();
    }

    // Radial degree lines
    for (let deg = 15; deg <= 165; deg += 15) {
      const rad = (-deg * Math.PI) / 180;
      ctx.beginPath();
      ctx.moveTo(PIVOT.x, PIVOT.y);
      ctx.lineTo(PIVOT.x + Math.cos(rad) * 620, PIVOT.y + Math.sin(rad) * 620);
      ctx.stroke();
    }

    // Horizon line
    ctx.strokeStyle = "rgba(255, 224, 130, 0.55)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, PIVOT.y);
    ctx.lineTo(W, PIVOT.y);
    ctx.stroke();
    ctx.restore();
  }

  function drawSightline(now = performance.now()) {
    const startX = PIVOT.x + Math.cos(aimAngle) * 34;
    const startY = PIVOT.y + Math.sin(aimAngle) * 34;
    const dirX = Math.cos(aimAngle);
    const dirY = Math.sin(aimAngle);
    const cast = raycastObstacles(startX, startY, dirX, dirY, MAX_TONGUE_LEN);
    const endX = cast.x;
    const endY = cast.y;
    const c = PALETTE[colorIndex];
    const pulse = 0.8 + 0.2 * Math.sin(now * 0.008);

    ctx.save();
    ctx.lineCap = "round";

    // Outer glowing laser aura
    ctx.shadowColor = c.hex;
    ctx.shadowBlur = 18 * pulse;
    ctx.strokeStyle = c.glow;
    ctx.lineWidth = 7 * pulse;
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(endX, endY);
    ctx.stroke();

    // Inner bright laser core
    ctx.shadowBlur = 8;
    ctx.strokeStyle = c.hex;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(endX, endY);
    ctx.stroke();

    // White-hot center filament
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
    ctx.lineWidth = 1.1;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(endX, endY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Glowing muzzle emitter
    ctx.fillStyle = "#fff";
    ctx.shadowColor = c.hex;
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.arc(startX, startY, 5 * pulse, 0, Math.PI * 2);
    ctx.fill();

    // Impact spark where laser hits a blocking obstacle
    if (cast.hit) {
      ctx.fillStyle = cast.obstacle.type === "chain" ? "#ff4757" : "#ffe285";
      ctx.shadowColor = cast.obstacle.type === "chain" ? "#ff4757" : "#f1c40f";
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(endX, endY, 6 * pulse, 0, Math.PI * 2);
      ctx.fill();
    }

    // Protractor arc around pivot
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "rgba(224, 189, 101, 0.55)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(PIVOT.x, PIVOT.y, 68, Math.PI, 0);
    ctx.stroke();
    ctx.restore();
  }

  function drawTargets() {
    targets.forEach((t) => {
      const c = PALETTE[t.colorIndex];
      ctx.save();

      // Outer energy glow
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.radius + 8, 0, Math.PI * 2);
      ctx.fillStyle = c.glow;
      ctx.fill();

      // Charge ring (dashed for negative, solid for positive)
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.radius + 4, 0, Math.PI * 2);
      ctx.strokeStyle = t.chargeType === "+" ? "rgba(255,255,255,0.8)" : "rgba(20,20,30,0.75)";
      ctx.lineWidth = 2;
      if (t.chargeType === "−") ctx.setLineDash([5, 4]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Node core
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.radius, 0, Math.PI * 2);
      ctx.fillStyle = c.hex;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "rgba(255,255,255,0.75)";
      ctx.stroke();

      // Inner specular highlight
      ctx.beginPath();
      ctx.arc(t.x - t.radius * 0.3, t.y - t.radius * 0.3, t.radius * 0.25, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,255,255,0.35)";
      ctx.fill();

      // Charge symbol (+ / −)
      ctx.fillStyle = t.color === "Yellow" ? "#1d1d12" : "#ffffff";
      ctx.font = `bold ${Math.round(t.radius * 0.95)}px Segoe UI, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(t.chargeType, t.x, t.y + 1);

      ctx.restore();
    });
  }

  function drawTongue() {
    if (!tongue.active) return;
    const tipX = PIVOT.x + Math.cos(tongue.angle) * tongue.length;
    const tipY = PIVOT.y + Math.sin(tongue.angle) * tongue.length;

    ctx.save();
    ctx.strokeStyle = "#f48fb1";
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(PIVOT.x, PIVOT.y);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();

    ctx.fillStyle = PALETTE[colorIndex].hex;
    ctx.beginPath();
    ctx.arc(tipX, tipY, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  function drawTheodoliteAndChameleon() {
    const c = PALETTE[colorIndex];
    ctx.save();

    // Tripod legs
    ctx.strokeStyle = "#b89649";
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(PIVOT.x, PIVOT.y + 8);
    ctx.lineTo(PIVOT.x - 42, H - 6);
    ctx.moveTo(PIVOT.x, PIVOT.y + 8);
    ctx.lineTo(PIVOT.x + 42, H - 6);
    ctx.moveTo(PIVOT.x, PIVOT.y + 8);
    ctx.lineTo(PIVOT.x, H - 6);
    ctx.stroke();

    // Rotating scope / chameleon head
    ctx.translate(PIVOT.x, PIVOT.y);
    ctx.rotate(aimAngle);

    // Brass scope tube
    ctx.fillStyle = "#c9a653";
    ctx.strokeStyle = "#5c491d";
    ctx.lineWidth = 2;
    ctx.fillRect(-10, -10, 44, 20);
    ctx.strokeRect(-10, -10, 44, 20);

    // Chameleon crest / body overlay
    ctx.fillStyle = c.hex;
    ctx.beginPath();
    ctx.ellipse(2, 0, 22, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#0e1d16";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Turret eye
    ctx.fillStyle = "#f5f5e9";
    ctx.beginPath();
    ctx.arc(10, -5, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#111";
    ctx.beginPath();
    ctx.arc(12, -5, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Scope lens ring
    ctx.fillStyle = c.hex;
    ctx.strokeStyle = "#f6df98";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(34, 0, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  function drawPopups() {
    ctx.save();
    ctx.font = "bold 16px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    popups.forEach((p) => {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, p.y);
    });
    ctx.restore();
  }

  function drawConnections() {
    ctx.save();
    ctx.lineCap = "round";
    connections.forEach((conn) => {
      const alpha = Math.max(0, conn.life / conn.maxLife);
      const beamColor = conn.correct ? "#2ecc71" : "#e74c3c";
      const glowColor = conn.correct ? "rgba(46, 204, 113, 0.55)" : "rgba(231, 76, 60, 0.55)";
      ctx.globalAlpha = alpha;
      ctx.shadowColor = beamColor;
      ctx.shadowBlur = 18;
      ctx.strokeStyle = glowColor;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(conn.x1, conn.y1);
      ctx.lineTo(conn.x2, conn.y2);
      ctx.stroke();

      ctx.strokeStyle = beamColor;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(conn.x1, conn.y1);
      ctx.lineTo(conn.x2, conn.y2);
      ctx.stroke();

      ctx.fillStyle = beamColor;
      ctx.beginPath();
      ctx.arc(conn.x2, conn.y2, 10 + (1 - alpha) * 16, 0, Math.PI * 2);
      ctx.stroke();
    });
    ctx.restore();
  }

  function drawPredatorEyes() {
    predatorEyes.forEach((p) => {
      ctx.save();
      const pulse = 0.85 + 0.15 * Math.sin(p.blinkPhase);
      // Camouflaged dark-olive danger zone
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(22, 42, 24, 0.58)";
      ctx.fill();
      ctx.strokeStyle = `rgba(255, 71, 87, ${(0.35 * pulse).toFixed(2)})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Pair of glowing slitted predator eyes
      const eyeOffset = p.radius * 0.36;
      const eyeR = Math.max(4, p.radius * 0.22);
      [-eyeOffset, eyeOffset].forEach((ox) => {
        ctx.fillStyle = "#ffbe3b";
        ctx.shadowColor = "#ff4757";
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.ellipse(p.x + ox, p.y, eyeR * 1.15, eyeR * 0.72, 0, 0, Math.PI * 2);
        ctx.fill();

        // Vertical slit pupil
        ctx.shadowBlur = 0;
        ctx.fillStyle = "#120608";
        ctx.beginPath();
        ctx.ellipse(p.x + ox, p.y, eyeR * 0.28, eyeR * 0.65, 0, 0, Math.PI * 2);
        ctx.fill();
      });

      ctx.restore();
    });
  }

  function drawObstacles() {
    obstacles.forEach((obs) => {
      ctx.save();
      if (obs.type === "rock") {
        const cx = obs.x + obs.w / 2;
        const cy = obs.y + obs.h / 2;
        ctx.fillStyle = "#4d5d53";
        ctx.strokeStyle = "#222b25";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(cx, cy, obs.w / 2, obs.h / 2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#34c759";
        ctx.beginPath();
        ctx.ellipse(cx - 4, obs.y + obs.h * 0.28, obs.w * 0.36, obs.h * 0.2, 0, Math.PI, 0);
        ctx.fill();
      } else if (obs.type === "platform") {
        ctx.fillStyle = "#7a542e";
        ctx.strokeStyle = "#3e2813";
        ctx.lineWidth = 2;
        ctx.fillRect(obs.x, obs.y, obs.w, obs.h);
        ctx.strokeRect(obs.x, obs.y, obs.w, obs.h);
        // Stone/moss top edge
        ctx.fillStyle = "#2ecc71";
        ctx.fillRect(obs.x, obs.y, obs.w, 5);
      } else if (obs.type === "chain") {
        const cx = obs.x + obs.w / 2;
        ctx.strokeStyle = "#95a5a6";
        ctx.lineWidth = 4;
        for (let ly = obs.y + 8; ly < obs.y + obs.h; ly += 16) {
          ctx.beginPath();
          ctx.ellipse(cx, ly, 6, 9, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        // Spiked danger tip
        ctx.fillStyle = "#ff4757";
        ctx.beginPath();
        ctx.moveTo(cx - 9, obs.y + obs.h - 4);
        ctx.lineTo(cx + 9, obs.y + obs.h - 4);
        ctx.lineTo(cx, obs.y + obs.h + 12);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    });
  }

  function drawTutorialHint() {
    if (state !== "playing") return;
    let tip = "";
    if (selectedLevel === 0) {
      tip = "1. Aim & rotate: Mouse drag or ← → arrows";
      if (hits === 1) tip = "2. Press C (or 1–6) to match node colour!";
      else if (hits === 2) tip = "3. Press Space or Click to connect nodes!";
      else if (hits >= 3) tip = "Great job! Keep connecting nodes & avoid predator eyes.";
    } else if (lastConnectedCharge !== null) {
      const needed = lastConnectedCharge === "+" ? "−" : "+";
      tip = `Charge Rule: Next node must be ${needed} (opposite of ${lastConnectedCharge})`;
    } else {
      tip = "Charge Rule: Alternate + and − nodes with matching colour!";
    }

    ctx.save();
    ctx.fillStyle = "rgba(9, 26, 19, 0.78)";
    ctx.strokeStyle = "rgba(241, 196, 15, 0.65)";
    ctx.lineWidth = 1.5;
    const bw = 470;
    const bh = 32;
    const bx = (W - bw) / 2;
    const by = 14;
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeRect(bx, by, bw, bh);

    ctx.fillStyle = "#ffe285";
    ctx.font = "bold 14px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(tip, W / 2, by + bh / 2);
    ctx.restore();
  }

  function drawParticles() {
    ctx.save();
    particles.forEach((p) => {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  }

  function render(now) {
    drawBackground(now);
    drawSightline(now);
    drawConnections();
    drawObstacles();
    drawPredatorEyes();
    drawTargets();
    drawTongue();
    drawParticles();
    drawTheodoliteAndChameleon();
    drawPopups();
    drawTutorialHint();
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000 || 0.016);
    lastTime = now;
    update(dt);
    render(now);
    requestAnimationFrame(loop);
  }

  function updateTargetAngleFromEvent(e) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = W / rect.width;
    const scaleY = H / rect.height;
    const mx = (e.clientX - rect.left) * scaleX;
    const my = (e.clientY - rect.top) * scaleY;
    const angle = Math.atan2(my - PIVOT.y, mx - PIVOT.x);
    if (angle < -0.05 && angle > -Math.PI + 0.05) {
      targetAngle = Math.max(MIN_ANGLE, Math.min(MAX_ANGLE, angle));
    }
  }

  // Input handlers (click & drag to smoothly aim, quick click to fire)
  canvas.addEventListener("mousemove", (e) => {
    if (isDragging) {
      pointerMoved = true;
    }
    updateTargetAngleFromEvent(e);
  });

  canvas.addEventListener("mousedown", (e) => {
    if (e.button === 0) {
      isDragging = true;
      pointerMoved = false;
      updateTargetAngleFromEvent(e);
    } else if (e.button === 2) {
      setColor(colorIndex + 1);
    }
  });

  window.addEventListener("mouseup", (e) => {
    if (e.button === 0 && isDragging) {
      isDragging = false;
      if (!pointerMoved) {
        fireTongue();
      }
    }
  });

  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  window.addEventListener("keydown", (e) => {
    const k = e.key.toLowerCase();
    if (k === "a" || e.key === "ArrowLeft") keys.left = true;
    if (k === "d" || e.key === "ArrowRight") keys.right = true;
    if (e.key === " ") {
      e.preventDefault();
      fireTongue();
    }
    if (k === "c") {
      setColor(colorIndex + 1);
    }
    if (k === "r") {
      if (state === "playing" || state === "paused" || state === "gameover") {
        startGame();
      }
    }
    if (k === "p") {
      togglePause();
    }
    if (["1", "2", "3", "4", "5", "6"].includes(e.key)) {
      setColor(Number(e.key) - 1);
    }
  });

  window.addEventListener("keyup", (e) => {
    const k = e.key.toLowerCase();
    if (k === "a" || e.key === "ArrowLeft") keys.left = false;
    if (k === "d" || e.key === "ArrowRight") keys.right = false;
  });

  swatches.forEach((btn) => {
    btn.addEventListener("click", () => {
      setColor(Number(btn.dataset.color));
    });
  });

  startBtn.addEventListener("click", startGame);
  restartBtn.addEventListener("click", startGame);
  levelSelectBtn.addEventListener("click", () => {
    refreshLevelCards();
    hideAllOverlays();
    levelOverlay.classList.remove("hidden");
  });
  nextLevelBtn.addEventListener("click", () => {
    if (selectedLevel + 1 <= highestUnlocked) {
      selectLevel(selectedLevel + 1);
      startGame();
    }
  });
  howToPlayBtn.addEventListener("click", () => {
    hideAllOverlays();
    howToOverlay.classList.remove("hidden");
  });
  levelBackBtn.addEventListener("click", showMainMenu);
  howToBackBtn.addEventListener("click", showMainMenu);
  gameOverMenuBtn.addEventListener("click", showMainMenu);
  hudMenuBtn.addEventListener("click", showMainMenu);
  if (muteBtn) {
    muteBtn.addEventListener("click", () => {
      muted = !muted;
      muteBtn.textContent = muted ? "Sound: Off" : "Sound: On";
    });
  }
  resumeBtn.addEventListener("click", togglePause);
  pauseMenuBtn.addEventListener("click", showMainMenu);
  levelPlayBtn.addEventListener("click", startGame);
  levelCards.forEach((card) => {
    card.addEventListener("click", () => {
      selectLevel(Number(card.dataset.level));
    });
  });

  // Initial render
  selectLevel(0);
  lastTime = performance.now();
  requestAnimationFrame(loop);
})();
