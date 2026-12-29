(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const scoreEl = document.getElementById("scoreEl");
  const angleEl = document.getElementById("angleEl");
  const comboEl = document.getElementById("comboEl");
  const timeEl = document.getElementById("timeEl");
  const finalScoreEl = document.getElementById("finalScoreEl");
  const summaryText = document.getElementById("summaryText");
  const startOverlay = document.getElementById("startOverlay");
  const gameOverOverlay = document.getElementById("gameOverOverlay");
  const startBtn = document.getElementById("startBtn");
  const restartBtn = document.getElementById("restartBtn");
  const swatches = Array.from(document.querySelectorAll(".swatch"));

  const W = canvas.width;
  const H = canvas.height;
  const PIVOT = { x: W / 2, y: H - 64 };
  const MAX_TONGUE_LEN = 640;
  const ROUND_TIME = 60;

  const PALETTE = [
    { name: "Emerald", hex: "#2ecc71", glow: "rgba(46, 204, 113, 0.45)" },
    { name: "Crimson", hex: "#e74c3c", glow: "rgba(231, 76, 60, 0.45)" },
    { name: "Amber", hex: "#f1c40f", glow: "rgba(241, 196, 15, 0.45)" },
    { name: "Cobalt", hex: "#3498db", glow: "rgba(52, 152, 219, 0.45)" },
  ];

  let state = "start"; // "start" | "playing" | "gameover"
  let score = 0;
  let combo = 1;
  let hits = 0;
  let misses = 0;
  let timeLeft = ROUND_TIME;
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

  function updateHUD() {
    scoreEl.textContent = score;
    comboEl.textContent = `x${combo}`;
    timeEl.textContent = Math.max(0, Math.ceil(timeLeft));
    const deg = Math.round((-aimAngle * 180) / Math.PI);
    angleEl.textContent = `${deg}°`;
  }

  function resetGame() {
    score = 0;
    combo = 1;
    hits = 0;
    misses = 0;
    timeLeft = ROUND_TIME;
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
    startOverlay.classList.add("hidden");
    gameOverOverlay.classList.add("hidden");
    lastTime = performance.now();
  }

  function endGame() {
    state = "gameover";
    finalScoreEl.textContent = score;
    summaryText.textContent = `Captured ${hits} targets · ${misses} mismatches`;
    gameOverOverlay.classList.remove("hidden");
  }

  function spawnTarget() {
    const fromLeft = Math.random() < 0.5;
    const cIdx = Math.floor(Math.random() * PALETTE.length);
    const radius = 18 + Math.random() * 10;
    const y = 75 + Math.random() * (H - 255);
    const speed = 55 + Math.random() * 85;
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
    spawnTimer -= dt;
    if (spawnTimer <= 0 && targets.length < 7) {
      spawnTarget();
      spawnTimer = 1.0 + Math.random() * 0.9;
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

  function drawBackground() {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, "#10241d");
    grad.addColorStop(0.75, "#193329");
    grad.addColorStop(1, "#0d1a14");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Theodolite survey grid arcs
    ctx.save();
    ctx.strokeStyle = "rgba(182, 206, 178, 0.12)";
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
    ctx.strokeStyle = "rgba(196, 171, 108, 0.35)";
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

  // Initial render
  lastTime = performance.now();
  requestAnimationFrame(loop);
})();
