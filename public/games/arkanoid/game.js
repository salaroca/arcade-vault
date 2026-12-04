const canvas = document.getElementById("av-arkanoid-canvas");
const ctx = canvas.getContext("2d");

// ===== SKIN SYSTEM =====
// Opción A (bloques/explosiones): se reutiliza el spritesheet PNG y se recolorea
// con ctx.filter hue-rotate según el skin activo — los 6 colores de bloque siguen
// distinguiéndose entre sí y la legibilidad se mantiene en modo oscuro.
// El fondo, HUD, overlays, paddle y bola se pintan con la paleta --g-* (PAL).
function readPalette() {
  const s = getComputedStyle(canvas);
  return {
    bg: s.getPropertyValue("--g-bg").trim() || "#000",
    primary: s.getPropertyValue("--g-primary").trim() || "#00ff64",
    secondary: s.getPropertyValue("--g-secondary").trim() || "#00cc50",
    accent: s.getPropertyValue("--g-accent").trim() || "#ff00aa",
    text: s.getPropertyValue("--g-text").trim() || "#fff",
    skinId: (s.getPropertyValue("--g-skin-id").trim() || "default").replace(/["']/g, ""),
  };
}
const SKIN_HUE = { default: "0deg", neon: "180deg", retro: "-60deg" };
let PAL = readPalette();
function currentSkinHue() {
  return SKIN_HUE[PAL.skinId] || "0deg";
}
window.addEventListener("av:skinchange", () => {
  PAL = readPalette();
});

const PADDLE_SPEED = 400;
const BLOCK_COLS = 10;
const BLOCK_ROWS = 6;
const BLOCK_W = 64;
const BLOCK_H = 24;
const BLOCK_COLORS = ["red", "yellow", "cyan", "magenta", "hotpink", "green"];
const BLOCKS_ORIGIN_X = (800 - BLOCK_COLS * BLOCK_W) / 2;
const BLOCKS_ORIGIN_Y = 80;
const BASE_BALL_VX = 200;
const BASE_BALL_VY = -300;

const paddle = { x: 0, y: 560, w: 81, h: 14 };
const ball = { x: 0, y: 0, w: 16, h: 16, vx: 200, vy: -300 };

const bounceSound = new Audio("/games/arkanoid/assets/sounds/ball-bounce.mp3");
const breakSound = new Audio("/games/arkanoid/assets/sounds/break-sound.mp3");

let blocks = [];
let explosions = [];
let lives = 3;
let score = 0;
let gameState = "playing";
let currentLevel = 1;
let isPaused = false;
let _gameOverFired = false;
let animId;

const keys = { ArrowLeft: false, ArrowRight: false };

function initPaddle() {
  paddle.x = (canvas.width - paddle.w) / 2;
}

function initBall() {
  const speed = LEVELS[currentLevel - 1].speed;
  ball.x = paddle.x + (paddle.w - ball.w) / 2;
  ball.y = paddle.y - ball.h;
  ball.vx = BASE_BALL_VX * speed;
  ball.vy = BASE_BALL_VY * speed;
}

function loadLevel(n) {
  currentLevel = n;
  const level = LEVELS[n - 1];
  blocks = level.blocks.map((b) => ({
    x: BLOCKS_ORIGIN_X + b.col * BLOCK_W,
    y: BLOCKS_ORIGIN_Y + b.row * BLOCK_H,
    w: BLOCK_W,
    h: BLOCK_H,
    color: b.color,
    alive: true,
  }));
  explosions = [];
  ball.x = paddle.x + (paddle.w - ball.w) / 2;
  ball.y = paddle.y - ball.h;
  ball.vx = BASE_BALL_VX * level.speed;
  ball.vy = BASE_BALL_VY * level.speed;
}

function collideAABB(block) {
  return (
    ball.x < block.x + block.w &&
    ball.x + ball.w > block.x &&
    ball.y < block.y + block.h &&
    ball.y + ball.h > block.y
  );
}

canvas.addEventListener("click", (e) => {
  if (!isPaused) return;
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  const mx = (e.clientX - rect.left) * scaleX;
  const my = (e.clientY - rect.top) * scaleY;
  for (let i = 0; i < 5; i++) {
    const bx = PAUSE_BTN_ROW_X + i * (PAUSE_BTN_W + PAUSE_BTN_GAP);
    if (
      mx >= bx &&
      mx <= bx + PAUSE_BTN_W &&
      my >= PAUSE_BTN_Y &&
      my <= PAUSE_BTN_Y + PAUSE_BTN_H
    ) {
      loadLevel(i + 1);
      isPaused = false;
      return;
    }
  }
});

canvas.addEventListener("mousemove", (e) => {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const mouseX = (e.clientX - rect.left) * scaleX;
  paddle.x = Math.max(0, Math.min(canvas.width - paddle.w, mouseX - paddle.w / 2));
});

document.addEventListener("keydown", (e) => {
  if (e.key in keys) keys[e.key] = true;
  if ((e.key === "p" || e.key === "P" || e.key === "Escape") && gameState === "playing") {
    isPaused = !isPaused;
  }
});

document.addEventListener("keyup", (e) => {
  if (e.key in keys) keys[e.key] = false;
});

function update(dt) {
  if (gameState !== "playing") return;

  // Paddle
  if (keys.ArrowLeft) paddle.x = Math.max(0, paddle.x - PADDLE_SPEED * dt);
  if (keys.ArrowRight) paddle.x = Math.min(canvas.width - paddle.w, paddle.x + PADDLE_SPEED * dt);

  // Ball movement
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;

  // Wall bounces (left, right, top)
  if (ball.x <= 0) {
    ball.x = 0;
    ball.vx = Math.abs(ball.vx);
    bounceSound.cloneNode().play();
  }
  if (ball.x + ball.w >= canvas.width) {
    ball.x = canvas.width - ball.w;
    ball.vx = -Math.abs(ball.vx);
    bounceSound.cloneNode().play();
  }
  if (ball.y <= 0) {
    ball.y = 0;
    ball.vy = Math.abs(ball.vy);
    bounceSound.cloneNode().play();
  }

  // Paddle bounce
  if (
    ball.vy > 0 &&
    ball.x + ball.w > paddle.x &&
    ball.x < paddle.x + paddle.w &&
    ball.y + ball.h >= paddle.y &&
    ball.y + ball.h <= paddle.y + paddle.h + 8
  ) {
    ball.y = paddle.y - ball.h;
    ball.vy = -Math.abs(ball.vy);
    bounceSound.cloneNode().play();
  }

  // Block collisions
  for (const block of blocks) {
    if (!block.alive) continue;
    if (collideAABB(block)) {
      block.alive = false;
      explosions.push({
        x: block.x,
        y: block.y,
        w: block.w,
        h: block.h,
        color: block.color,
        elapsed: 0,
      });
      score += 10;
      window.dispatchEvent(new CustomEvent("av:scoreupdate", { detail: { score } }));
      ball.vy = -ball.vy;
      breakSound.cloneNode().play();
      if (blocks.every((b) => !b.alive)) {
        if (currentLevel < 5) {
          loadLevel(currentLevel + 1);
        } else {
          gameState = "win";
          if (!_gameOverFired) {
            _gameOverFired = true;
            window.dispatchEvent(new CustomEvent("av:gameover", { detail: { score } }));
          }
        }
      }
      break; // one block per frame
    }
  }

  // Explosions
  for (const exp of explosions) exp.elapsed += dt * 1000;
  explosions = explosions.filter((exp) => exp.elapsed < EXPLOSION_DURATION);

  // Ball lost
  if (ball.y > canvas.height) {
    lives--;
    if (lives <= 0) {
      lives = 0;
      gameState = "gameover";
      if (!_gameOverFired) {
        _gameOverFired = true;
        window.dispatchEvent(new CustomEvent("av:gameover", { detail: { score } }));
      }
    } else {
      window.dispatchEvent(new CustomEvent("av:livesupdate", { detail: { lives } }));
      initBall();
    }
  }
}

function drawOverlay(message) {
  ctx.fillStyle = "rgba(0, 0, 0, 0.6)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = PAL.text;
  ctx.font = "bold 64px monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(message, canvas.width / 2, canvas.height / 2);
}

const PAUSE_BTN_W = 60;
const PAUSE_BTN_H = 40;
const PAUSE_BTN_GAP = 12;
const PAUSE_BTN_Y = 340;
const PAUSE_BTN_ROW_X = (canvas.width - (5 * PAUSE_BTN_W + 4 * PAUSE_BTN_GAP)) / 2;

function drawPauseOverlay() {
  ctx.fillStyle = "rgba(0, 0, 0, 0.65)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = PAL.text;
  ctx.font = "bold 56px monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("PAUSA", canvas.width / 2, 260);

  ctx.font = "bold 16px monospace";
  ctx.fillText("Saltar al nivel:", canvas.width / 2, 310);

  for (let i = 0; i < 5; i++) {
    const bx = PAUSE_BTN_ROW_X + i * (PAUSE_BTN_W + PAUSE_BTN_GAP);
    const isActive = i + 1 === currentLevel;
    ctx.fillStyle = isActive ? PAL.accent : "#444";
    ctx.strokeStyle = PAL.text;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(bx, PAUSE_BTN_Y, PAUSE_BTN_W, PAUSE_BTN_H, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = isActive ? PAL.bg : PAL.text;
    ctx.font = "bold 20px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(i + 1, bx + PAUSE_BTN_W / 2, PAUSE_BTN_Y + PAUSE_BTN_H / 2);
  }
}

function draw() {
  ctx.fillStyle = PAL.bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Bloques y explosiones: spritesheet recoloreado con hue-rotate (Opción A)
  const hue = currentSkinHue();
  ctx.filter = `hue-rotate(${hue}) saturate(1.2)`;
  for (const block of blocks) {
    if (block.alive) drawSprite(ctx, "block_" + block.color, block.x, block.y, block.w, block.h);
  }
  for (const exp of explosions) {
    const frameIndex = Math.min(Math.floor((exp.elapsed / EXPLOSION_DURATION) * 4), 3);
    drawFrame(ctx, EXPLOSION_FRAMES[exp.color][frameIndex], exp.x, exp.y, exp.w, exp.h);
  }
  ctx.filter = "none";

  // Paddle y bola: pintados con la paleta del skin
  ctx.fillStyle = PAL.primary;
  ctx.fillRect(paddle.x, paddle.y, paddle.w, paddle.h);
  ctx.fillStyle = PAL.accent;
  ctx.beginPath();
  ctx.arc(ball.x + ball.w / 2, ball.y + ball.h / 2, ball.w / 2, 0, Math.PI * 2);
  ctx.fill();

  if (gameState === "playing") {
    ctx.fillStyle = PAL.text;
    ctx.font = "bold 18px monospace";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText("Score: " + score, 10, 10);
    ctx.textAlign = "center";
    ctx.fillText("Nivel: " + currentLevel, canvas.width / 2, 10);
    const ballSize = 16;
    const ballSpacing = 4;
    ctx.fillStyle = PAL.accent;
    for (let i = 0; i < lives; i++) {
      const bx = canvas.width - 10 - (lives - i) * (ballSize + ballSpacing);
      ctx.beginPath();
      ctx.arc(bx + ballSize / 2, 10 + ballSize / 2, ballSize / 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (gameState === "gameover") drawOverlay("GAME OVER");
  if (gameState === "win") drawOverlay("¡Completaste el juego!");
  if (isPaused) drawPauseOverlay();
}

let lastTime = null;

function loop(timestamp) {
  if (lastTime === null) lastTime = timestamp;
  const dt = (timestamp - lastTime) / 1000;
  lastTime = timestamp;

  if (!isPaused) update(dt);
  draw();

  animId = requestAnimationFrame(loop);
}

window.AV_ARKANOID = {
  pause() {
    if (!isPaused) isPaused = true;
  },
  resume() {
    if (isPaused) isPaused = false;
  },
  restart() {
    _gameOverFired = false;
    gameState = "playing";
    lives = 3;
    score = 0;
    lastTime = null;
    initPaddle();
    loadLevel(1);
    if (animId) cancelAnimationFrame(animId);
    animId = requestAnimationFrame(loop);
  },
  destroy() {
    if (animId) cancelAnimationFrame(animId);
  },
};

loadSpritesheet(() => {
  initPaddle();
  loadLevel(1);
  animId = requestAnimationFrame(loop);
});
