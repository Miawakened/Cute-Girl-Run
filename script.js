const BEST_SCORE_KEY = "cuteGirlRunBestScore";
const BASE_OBSTACLE_SPEED = 2.5;
const MAX_OBSTACLE_SPEED = 14;
const BASE_SPAWN_MS = 1500;
const MIN_SPAWN_MS = 750;
const CLOUD_IMAGE =
  "images/png-clipart-color-clouds-pink-cloud-illustration-removebg-preview (1).png";
const MAX_SKY_CLOUDS = 5;
const CLOUD_SPAWN_MIN_MS = 2800;
const CLOUD_SPAWN_MAX_MS = 5500;
const STAR_SPAWN_MS = 15000;

const game = document.getElementById("game");
const dino = document.getElementById("dino");
const hud = document.getElementById("hud");
const scoreEl = document.getElementById("score");
const bestScoreHud = document.getElementById("bestScoreHud");
const bestScoreStart = document.getElementById("bestScoreStart");
const startScreen = document.getElementById("startScreen");
const playButton = document.getElementById("playButton");
const gameOverEl = document.getElementById("gameOver");
const finalScoreEl = document.getElementById("finalScore");
const gameOverBest = document.getElementById("gameOverBest");
const resetButton = document.getElementById("resetButton");
const parallax = document.getElementById("parallax");

let audioCtx = null;
let isJumping = false;
let score = 0;
let bestScore = 0;
let obstacles = [];
let stars = [];
let gameRunning = false;
let lastSpawnTime = 0;
let lastStarSpawnTime = 0;
let spawnTimerId = null;
let lastJumpInput = 0;
let skyClouds = [];
let nextCloudSpawnAt = 0;
let gameStartedAt = 0;
let lastSpeedLevel = 0;

function randomBetween(min, max) {
  return min + Math.random() * (max - min);
}

function scheduleNextCloudSpawn(fromTime = performance.now()) {
  nextCloudSpawnAt = fromTime + randomBetween(CLOUD_SPAWN_MIN_MS, CLOUD_SPAWN_MAX_MS);
}

function spawnSkyCloud() {
  if (skyClouds.length >= MAX_SKY_CLOUDS) {
    return;
  }

  const img = document.createElement("img");
  img.className = "sky-cloud";
  img.src = CLOUD_IMAGE;
  img.alt = "";

  const width = randomBetween(75, 125);
  const topPercent = randomBetween(6, 44);
  const startX = window.innerWidth + width + randomBetween(20, 80);

  img.style.width = `${width}px`;
  img.style.top = `${topPercent}%`;

  parallax.appendChild(img);

  skyClouds.push({
    el: img,
    x: startX,
    width,
    drift: randomBetween(0.22, 0.55),
    floatPhase: Math.random() * Math.PI * 2,
    floatSpeed: randomBetween(0.015, 0.035),
    floatAmp: randomBetween(3, 10),
  });
}

function updateSkyClouds() {
  const now = performance.now();
  const speedLevel = Math.floor((now - gameStartedAt) / 20000);
  if (speedLevel !== lastSpeedLevel) {
    lastSpeedLevel = speedLevel;
    updateWorldSpeed();
  }
  const menuOrPlaying =
    gameRunning ||
    startScreen.classList.contains("is-visible") ||
    gameOverEl.classList.contains("is-visible");

  if (menuOrPlaying && skyClouds.length < MAX_SKY_CLOUDS && now >= nextCloudSpawnAt) {
    spawnSkyCloud();
    scheduleNextCloudSpawn(now);
  }

  const speedBoost = gameRunning ? getObstacleSpeed() * 0.04 : 0;

  for (let i = skyClouds.length - 1; i >= 0; i -= 1) {
    const cloud = skyClouds[i];
    cloud.x -= cloud.drift + speedBoost;
    cloud.floatPhase += cloud.floatSpeed;
    const floatY = Math.sin(cloud.floatPhase) * cloud.floatAmp;
    cloud.el.style.transform = `translate3d(${cloud.x}px, ${floatY}px, 0)`;

    if (cloud.x + cloud.width < -40) {
      cloud.el.remove();
      skyClouds.splice(i, 1);
    }
  }

  requestAnimationFrame(updateSkyClouds);
}

function loadBestScore() {
  const stored = localStorage.getItem(BEST_SCORE_KEY);
  bestScore = stored ? Number.parseInt(stored, 10) || 0 : 0;
  updateBestScoreDisplay();
}

function saveBestScore(value) {
  if (value > bestScore) {
    bestScore = value;
    localStorage.setItem(BEST_SCORE_KEY, String(bestScore));
    updateBestScoreDisplay();
  }
}

function updateBestScoreDisplay() {
  bestScoreHud.textContent = `Best: ${bestScore}`;
  bestScoreStart.textContent = String(bestScore);
}

function getObstacleSpeed() {
  const elapsedSeconds = (performance.now() - gameStartedAt) / 1000;
  const speedLevel = Math.floor(elapsedSeconds / 20);
  return Math.min(BASE_OBSTACLE_SPEED + speedLevel * 0.5, MAX_OBSTACLE_SPEED);
}

function getSpawnInterval() {
  return 2500;
}

function updateWorldSpeed() {
  const speed = getObstacleSpeed();
  const groundDuration = Math.max(0.85, 2.4 - speed * 0.12);
  document.documentElement.style.setProperty("--ground-duration", `${groundDuration}s`);
}

function ensureAudio() {
  if (!audioCtx) {
    audioCtx = new AudioContext();
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume();
  }
}

function playJumpSound() {
  try {
    ensureAudio();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "sine";
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    const t = audioCtx.currentTime;
    osc.frequency.setValueAtTime(380, t);
    osc.frequency.exponentialRampToValueAtTime(720, t + 0.09);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    osc.start(t);
    osc.stop(t + 0.15);
  } catch {
    /* audio optional */
  }
}

function tryJump() {
  const now = Date.now();
  if (now - lastJumpInput < 250) {
    return;
  }
  if (!gameRunning || isJumping) {
    return;
  }
  lastJumpInput = now;
  jump();
}

function jump() {
  isJumping = true;
  dino.classList.add("is-jumping");
  playJumpSound();

  let jumpHeight = 0;
  const jumpInterval = setInterval(() => {
    if (jumpHeight >= 150) {
      clearInterval(jumpInterval);
      fall();
    } else {
      jumpHeight += 10;
      dino.style.bottom = `${50 + jumpHeight}px`;
    }
  }, 30);
}

function fall() {
  let jumpHeight = Number.parseInt(dino.style.bottom.replace("px", ""), 10);
  const fallInterval = setInterval(() => {
    if (jumpHeight <= 50) {
      clearInterval(fallInterval);
      dino.style.bottom = "50px";
      dino.classList.remove("is-jumping");
      isJumping = false;
    } else {
      jumpHeight -= 10;
      dino.style.bottom = `${jumpHeight}px`;
    }
  }, 30);
}

function spawnObstacle() {
  const obstacle = document.createElement("div");
  obstacle.classList.add("obstacle");
  const isTriple = Math.random() < 0.5;
  obstacle.classList.add(isTriple ? "triple-cactus" : "single-cactus");
  obstacle.style.right = "0px";
  game.appendChild(obstacle);
  obstacles.push(obstacle);
}

function spawnStar() {
  if (stars.length > 0) {
    return;
  }

  const star = document.createElement("div");
  star.classList.add("obstacle", "hazard-star");
  star.style.right = "0px";
  const floatHeight = randomBetween(115, 145);
  star.style.bottom = `${floatHeight}px`;
  game.appendChild(star);
  stars.push(star);
}

function hitsDino(targetEl) {
  const dinoRect = dino.getBoundingClientRect();
  const targetRect = targetEl.getBoundingClientRect();
  const pad = 6;
  return (
    dinoRect.right - pad > targetRect.left + pad &&
    dinoRect.left + pad < targetRect.right - pad &&
    dinoRect.bottom - pad > targetRect.top + pad &&
    dinoRect.top + pad < targetRect.bottom - pad
  );
}

function moveObstacles() {
  const speed = getObstacleSpeed();
  for (let i = obstacles.length - 1; i >= 0; i -= 1) {
    const obstacle = obstacles[i];
    const rightPos = Number.parseInt(obstacle.style.right.replace("px", ""), 10) || 0;
    if (rightPos >= window.innerWidth) {
      obstacle.remove();
      obstacles.splice(i, 1);
      score += 1;
      scoreEl.textContent = `Score: ${score}`;
      updateWorldSpeed();
    } else {
      obstacle.style.right = `${rightPos + speed}px`;
      if (hitsDino(obstacle)) {
        gameRunning = false;
        endGame();
        return;
      }
    }
  }
}

function moveStars() {
  const speed = getObstacleSpeed();
  for (let i = stars.length - 1; i >= 0; i -= 1) {
    const star = stars[i];
    const rightPos = Number.parseInt(star.style.right.replace("px", ""), 10) || 0;
    if (rightPos >= window.innerWidth) {
      star.remove();
      stars.splice(i, 1);
    } else {
      star.style.right = `${rightPos + speed}px`;
      if (hitsDino(star)) {
        gameRunning = false;
        endGame();
        return;
      }
    }
  }
}

function scheduleSpawnLoop() {
  if (!gameRunning) {
    return;
  }
  const now = performance.now();
  if (now - lastSpawnTime >= getSpawnInterval()) {
    spawnObstacle();
    lastSpawnTime = now;
  }
  if (now - lastStarSpawnTime >= STAR_SPAWN_MS) {
    spawnStar();
    lastStarSpawnTime = now;
  }
  spawnTimerId = requestAnimationFrame(scheduleSpawnLoop);
}

function gameLoop() {
  if (!gameRunning) {
    return;
  }
  moveObstacles();
  if (gameRunning) {
    moveStars();
  }
  requestAnimationFrame(gameLoop);
}

function startGame() {
  ensureAudio();
  score = 0;
  scoreEl.textContent = "Score: 0";
  obstacles.forEach((obstacle) => obstacle.remove());
  stars.forEach((star) => star.remove());
  obstacles = [];
  stars = [];
  lastSpawnTime = performance.now() - (getSpawnInterval() - 1200);
  lastStarSpawnTime = performance.now();
  gameStartedAt = performance.now();
  lastSpeedLevel = 0;
  dino.style.bottom = "50px";
  dino.classList.remove("is-jumping");
  isJumping = false;

  startScreen.classList.remove("is-visible");
  gameOverEl.classList.remove("is-visible");
  hud.hidden = false;
  game.classList.add("is-playing");

  updateWorldSpeed();
  gameRunning = true;
  gameLoop();
  scheduleSpawnLoop();
}

function endGame() {
  stars.forEach((star) => star.remove());
  stars = [];
  const wasNewBest = score > bestScore;
  saveBestScore(score);
  finalScoreEl.textContent = String(score);
  gameOverBest.textContent =
    wasNewBest && score > 0 ? "New best score!" : `Best Score: ${bestScore}`;
  game.classList.remove("is-playing");
  gameOverEl.classList.add("is-visible");
  if (spawnTimerId) {
    cancelAnimationFrame(spawnTimerId);
    spawnTimerId = null;
  }
}

function resetGame() {
  startGame();
}

window.addEventListener("keydown", (e) => {
  if (e.code === "Space") {
    e.preventDefault();
    tryJump();
  }
});

game.addEventListener(
  "touchstart",
  (e) => {
    if (e.target.closest("button")) {
      return;
    }
    e.preventDefault();
    tryJump();
  },
  { passive: false }
);

game.addEventListener("click", (e) => {
  if (e.target.closest("button")) {
    return;
  }
  tryJump();
});

playButton.addEventListener("click", startGame);
resetButton.addEventListener("click", resetGame);

loadBestScore();
updateWorldSpeed();
scheduleNextCloudSpawn(performance.now() + 800);
requestAnimationFrame(updateSkyClouds);
