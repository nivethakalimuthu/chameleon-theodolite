(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const scoreEl = document.getElementById("scoreEl");
  const angleEl = document.getElementById("angleEl");
  const comboEl = document.getElementById("comboEl");
  const timeEl = document.getElementById("timeEl");
  const levelEl = document.getElementById("levelEl");
  const finalScoreEl = document.getElementById("finalScoreEl");
  const summaryText = document.getElementById("summaryText");
  const startOverlay = document.getElementById("startOverlay");
  const levelOverlay = document.getElementById("levelOverlay");
  const howToOverlay = document.getElementById("howToOverlay");
  const gameOverOverlay = document.getElementById("gameOverOverlay");
  const startBtn = document.getElementById("startBtn");
  const levelSelectBtn = document.getElementById("levelSelectBtn");
  const howToPlayBtn = document.getElementById("howToPlayBtn");
  const levelBackBtn = document.getElementById("levelBackBtn");
  const levelPlayBtn = document.getElementById("levelPlayBtn");
  const howToBackBtn = document.getElementById("howToBackBtn");
  const gameOverMenuBtn = document.getElementById("gameOverMenuBtn");
  const hudMenuBtn = document.getElementById("hudMenuBtn");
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
    { label: "Easy", name: "Easy — Canopy Dawn", time: 60, minSpeed: 55, speedRange: 75, maxTargets: 6, spawnMin: 1.0, spawnRange: 0.9, lockHint: "" },
    { label: "Medium", name: "Medium — Emerald Mist", time: 55, minSpeed: 90, speedRange: 95, maxTargets: 7, spawnMin: 0.8, spawnRange: 0.7, lockHint: "Complete Easy" },
    { label: "Hard", name: "Hard — Sunlit Ruins", time: 50, minSpeed: 125, speedRange: 115, maxTargets: 9, spawnMin: 0.6, spawnRange: 0.5, lockHint: "Complete Medium" },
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
    { name: "Emerald", hex: "#2ecc71", glow: "rgba(46, 204, 113, 0.45)" },
    { name: "Crimson", hex: "#e74c3c", glow: "rgba(231, 76, 60, 0.45)" },
    { name: "Amber", hex: "#f1c40f", glow: "rgba(241, 196, 15, 0.45)" },
    { name: "Cobalt", hex: "#3498db", glow: "rgba(52, 152, 219, 0.45)" },
  ];

  // Ambient fireflies for the colourful jungle background
  const fireflies = Array.from({ length: 18 }, () => ({
    x: Math.random() * W,
    y: 40 + Math.random() * (H - 120),
    r: 1.5 + Math.random() * 2.5,
    phase: Math.random() * Math.PI * 2,
    speed: 1.2 + Math.random() * 1.8,
  }));

  let selectedLevel = 0;
  let state = "start"; // "start" | "playing" | "gameover"
  let score = 0;
  let combo = 1;
  let hits = 0;
  let misses = 0;
  let timeLeft = LEVELS[0].time;
  let colorIndex = 0;

  // Angle in radians: -PI (left) to 0 (right), -PI/2 is straight up
  let aimAngle = -Math.PI / 2;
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

  let targets = [];
  let popups = [];
  let spawnTimer = 0;
  let lastTime = 0;

  function setColor(index) {
    colorIndex = ((index % PALETTE.length) + PALETTE.length) % PALETTE.length;
    swatches.forEach((btn, i) => {
      btn.classList.toggle("active", i === colorIndex);
    });
  }

  function hideAllOverlays() {
    startOverlay.classList.add("hidden");
    levelOverlay.classList.add("hidden");
    howToOverlay.classList.add("hidden");
    gameOverOverlay.classList.add("hidden");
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
    comboEl.textContent = `x${combo}`;
    timeEl.textContent = Math.max(0, Math.ceil(timeLeft));
    levelEl.textContent = LEVELS[selectedLevel].label;
    const deg = Math.round((-aimAngle * 180) / Math.PI);
    angleEl.textContent = `${deg}°`;
  }

  function resetGame() {
    const lvl = LEVELS[selectedLevel];
    score = 0;
    combo = 1;
    hits = 0;
    misses = 0;
    timeLeft = lvl.time;
    aimAngle = -Math.PI / 2;
    tongue.active = false;
    tongue.length = 0;
    targets = [];
    popups = [];
    spawnTimer = 0.25;
    setColor(0);
    for (let i = 0; i < 4; i++) {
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

  function endGame() {
    state = "gameover";
    finalScoreEl.textContent = score;
    summaryText.textContent = `${LEVELS[selectedLevel].name} · Captured ${hits} targets · ${misses} mismatches`;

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
      nextLevelBtn.textContent = `Play ${LEVELS[selectedLevel + 1].label}`;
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
    const radius = 18 + Math.random() * 10;
    const y = 75 + Math.random() * (H - 255);
    const speed = lvl.minSpeed + Math.random() * lvl.speedRange;
    targets.push({
      x: fromLeft ? -radius - 10 : W + radius + 10,
      y,
      vx: fromLeft ? speed : -speed,
      radius,
      colorIndex: cIdx,
      bobPhase: Math.random() * Math.PI * 2,
      bobAmp: 10 + Math.random() * 16,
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
  }

  function update(dt) {
    if (state !== "playing") return;

    // Timer
    timeLeft -= dt;
    if (timeLeft <= 0) {
      timeLeft = 0;
      updateHUD();
      endGame();
      return;
    }

    // Keyboard aiming
    const turnSpeed = 2.0;
    if (keys.left) aimAngle -= turnSpeed * dt;
    if (keys.right) aimAngle += turnSpeed * dt;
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

    // Update tongue
    if (tongue.active) {
      if (tongue.extending) {
        tongue.length += tongue.speed * dt;
        const tipX = PIVOT.x + Math.cos(tongue.angle) * tongue.length;
        const tipY = PIVOT.y + Math.sin(tongue.angle) * tongue.length;

        // Check collision with targets
        for (let i = targets.length - 1; i >= 0; i--) {
          const t = targets[i];
          const dx = tipX - t.x;
          const dy = tipY - t.y;
          if (Math.hypot(dx, dy) <= t.radius + 9) {
            tongue.hitTarget = true;
            tongue.extending = false;
            if (t.colorIndex === colorIndex) {
              const distBonus = Math.round(tongue.length / 25);
              const pts = (10 + distBonus) * combo;
              score += pts;
              hits += 1;
              combo = Math.min(combo + 1, 8);
              addPopup(t.x, t.y - 10, `+${pts}`, PALETTE[t.colorIndex].hex);
              targets.splice(i, 1);
            } else {
              misses += 1;
              combo = 1;
              score = Math.max(0, score - 5);
              addPopup(t.x, t.y - 10, "MISMATCH -5", "#ff9f9f");
            }
            break;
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

    // Update popups
    for (let i = popups.length - 1; i >= 0; i--) {
      const p = popups[i];
      p.y -= 38 * dt;
      p.life -= dt;
      if (p.life <= 0) popups.splice(i, 1);
    }

    updateHUD();
  }

  function drawBackground(now = performance.now()) {
    const t = now * 0.001;

    // Vibrant colourful jungle sky
    const skyGrad = ctx.createLinearGradient(0, 0, 0, H);
    skyGrad.addColorStop(0, "#1c92a6");
    skyGrad.addColorStop(0.32, "#46c29d");
    skyGrad.addColorStop(0.62, "#f2d675");
    skyGrad.addColorStop(1, "#1e6b3a");
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, W, H);

    // Warm sun glow
    const sunGrad = ctx.createRadialGradient(W * 0.72, 115, 18, W * 0.72, 115, 210);
    sunGrad.addColorStop(0, "rgba(255, 248, 196, 0.95)");
    sunGrad.addColorStop(0.35, "rgba(255, 224, 120, 0.4)");
    sunGrad.addColorStop(1, "rgba(255, 224, 120, 0)");
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 0, W, H);

    // Sunbeams
    ctx.save();
    ctx.fillStyle = "rgba(255, 246, 190, 0.09)";
    for (let i = 0; i < 4; i++) {
      const x = 140 + i * 210;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 70, 0);
      ctx.lineTo(x - 60, H);
      ctx.lineTo(x - 160, H);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Distant teal-green hills
    ctx.fillStyle = "#1f6f63";
    ctx.beginPath();
    ctx.moveTo(0, H);
    ctx.lineTo(0, 345);
    ctx.quadraticCurveTo(180, 270, 360, 340);
    ctx.quadraticCurveTo(560, 250, 740, 325);
    ctx.quadraticCurveTo(840, 290, W, 330);
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fill();

    // Mid-ground lush jungle hills
    ctx.fillStyle = "#1a5c34";
    ctx.beginPath();
    ctx.moveTo(0, H);
    ctx.lineTo(0, 405);
    ctx.quadraticCurveTo(210, 345, 430, 415);
    ctx.quadraticCurveTo(680, 340, W, 400);
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fill();

    // Foreground leafy bank
    ctx.fillStyle = "#124224";
    ctx.beginPath();
    ctx.moveTo(0, H);
    ctx.lineTo(0, 470);
    ctx.quadraticCurveTo(260, 435, 480, 475);
    ctx.quadraticCurveTo(720, 435, W, 468);
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fill();

    // Hanging jungle vines & side fronds
    ctx.save();
    ctx.strokeStyle = "#1b8a42";
    ctx.lineWidth = 4;
    const vines = [70, 155, 760, 845];
    vines.forEach((vx, idx) => {
      const sway = Math.sin(t * 1.4 + idx) * 8;
      const len = idx % 2 === 0 ? 150 : 105;
      ctx.beginPath();
      ctx.moveTo(vx, 0);
      ctx.quadraticCurveTo(vx + sway, len * 0.5, vx - sway * 0.5, len);
      ctx.stroke();

      // Little colourful blossoms on vines
      ctx.fillStyle = PALETTE[idx % PALETTE.length].hex;
      ctx.beginPath();
      ctx.arc(vx - sway * 0.5, len, 6, 0, Math.PI * 2);
      ctx.fill();
    });

    // Left & right tropical leaf silhouettes
    const leafColors = ["#27ae60", "#2ecc71", "#16a085"];
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = leafColors[i];
      ctx.beginPath();
      ctx.ellipse(-10, 460 - i * 45, 95 - i * 12, 26, -0.35 + i * 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(W + 10, 460 - i * 45, 95 - i * 12, 26, 0.35 - i * 0.15, 0, Math.PI * 2);
      ctx.fill();
    }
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

  function drawSightline() {
    ctx.save();
    ctx.setLineDash([7, 7]);
    ctx.strokeStyle = PALETTE[colorIndex].glow;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(PIVOT.x, PIVOT.y);
    ctx.lineTo(
      PIVOT.x + Math.cos(aimAngle) * MAX_TONGUE_LEN,
      PIVOT.y + Math.sin(aimAngle) * MAX_TONGUE_LEN
    );
    ctx.stroke();
    ctx.setLineDash([]);

    // Protractor arc around pivot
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

      // Subtle glow
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.radius + 6, 0, Math.PI * 2);
      ctx.fillStyle = c.glow;
      ctx.fill();

      // Body
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.radius, 0, Math.PI * 2);
      ctx.fillStyle = c.hex;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "rgba(255,255,255,0.65)";
      ctx.stroke();

      // Survey crosshair inside target
      ctx.strokeStyle = "rgba(10, 20, 15, 0.65)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(t.x - t.radius * 0.55, t.y);
      ctx.lineTo(t.x + t.radius * 0.55, t.y);
      ctx.moveTo(t.x, t.y - t.radius * 0.55);
      ctx.lineTo(t.x, t.y + t.radius * 0.55);
      ctx.stroke();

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

  function render() {
    drawBackground();
    drawSightline();
    drawTargets();
    drawTongue();
    drawTheodoliteAndChameleon();
    drawPopups();
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000 || 0.016);
    lastTime = now;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  // Input handlers
  canvas.addEventListener("mousemove", (e) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = W / rect.width;
    const scaleY = H / rect.height;
    const mx = (e.clientX - rect.left) * scaleX;
    const my = (e.clientY - rect.top) * scaleY;
    const angle = Math.atan2(my - PIVOT.y, mx - PIVOT.x);
    if (angle < -0.05 && angle > -Math.PI + 0.05) {
      aimAngle = Math.max(MIN_ANGLE, Math.min(MAX_ANGLE, angle));
    }
  });

  canvas.addEventListener("mousedown", (e) => {
    if (e.button === 0) {
      fireTongue();
    } else if (e.button === 2) {
      setColor(colorIndex + 1);
    }
  });

  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  window.addEventListener("keydown", (e) => {
    const k = e.key.toLowerCase();
    if (k === "a" || e.key === "ArrowLeft") keys.left = true;
    if (k === "d" || e.key === "ArrowRight") keys.right = true;
    if (k === "w" || e.key === "ArrowUp" || e.key === "Enter") fireTongue();
    if (e.key === " ") {
      e.preventDefault();
      setColor(colorIndex + 1);
    }
    if (["1", "2", "3", "4"].includes(e.key)) {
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
