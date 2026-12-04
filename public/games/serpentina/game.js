(function () {
  if (window.AV_SERPENTINA) window.AV_SERPENTINA.destroy();

  const COLS = 20,
    ROWS = 20,
    CELL = 24;
  const fruitKeys = Object.keys(window.SPRITE_ATLAS.fruits);

  const fruitsImg = new Image();
  fruitsImg.src = "/games/serpentina/fruits.png";

  const canvas = document.getElementById("av-serpentina-canvas");
  const ctx = canvas.getContext("2d");

  function readPalette() {
    const s = getComputedStyle(canvas);
    return {
      bg: s.getPropertyValue("--g-bg").trim() || "#0a0a14",
      bgGrid: s.getPropertyValue("--g-bg-grid").trim() || "rgba(0,255,100,0.05)",
      primary: s.getPropertyValue("--g-primary").trim() || "#00ff64",
      secondary: s.getPropertyValue("--g-secondary").trim() || "#00cc50",
      accent: s.getPropertyValue("--g-accent").trim() || "#ff00aa",
    };
  }
  let PAL = readPalette();
  window.addEventListener("av:skinchange", () => {
    PAL = readPalette();
  });

  let snake, dir, nextDir, fruit, score, speed, lives, level, fruitsEaten, fruitsForNextLevel;
  let tickTimer = null;
  let _paused = false;
  let _gameOverFired = false;

  function placeFood() {
    const key = fruitKeys[Math.floor(Math.random() * fruitKeys.length)];
    let x, y;
    do {
      x = Math.floor(Math.random() * COLS);
      y = Math.floor(Math.random() * ROWS);
    } while (snake.some((s) => s.x === x && s.y === y));
    return { x, y, key };
  }

  function initGame() {
    clearTimeout(tickTimer);
    snake = [
      { x: 12, y: 10 },
      { x: 11, y: 10 },
      { x: 10, y: 10 },
    ];
    dir = { x: 1, y: 0 };
    nextDir = { x: 1, y: 0 };
    score = 0;
    speed = 150;
    lives = 3;
    level = 1;
    fruitsEaten = 0;
    fruitsForNextLevel = 10;
    _paused = false;
    _gameOverFired = false;
    fruit = placeFood();
    tick();
  }

  function tick() {
    if (!_paused) update();
    draw();
    if (!_gameOverFired) tickTimer = setTimeout(tick, speed);
  }

  function update() {
    dir = nextDir;
    const head = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };

    let wrapped = false;
    if (head.x < 0) {
      head.x = COLS - 1;
      wrapped = true;
    } else if (head.x >= COLS) {
      head.x = 0;
      wrapped = true;
    }
    if (head.y < 0) {
      head.y = ROWS - 1;
      wrapped = true;
    } else if (head.y >= ROWS) {
      head.y = 0;
      wrapped = true;
    }

    if (snake.some((s) => s.x === head.x && s.y === head.y)) {
      lives--;
      window.dispatchEvent(new CustomEvent("av:livesupdate", { detail: { lives } }));
      if (lives <= 0) {
        triggerGameOver();
      } else {
        respawn();
      }
      return;
    }

    snake.unshift(head);

    if (head.x === fruit.x && head.y === fruit.y) {
      score += 10;
      speed = Math.max(60, speed - 2);
      fruit = placeFood();
      fruitsEaten++;
      window.dispatchEvent(new CustomEvent("av:scoreupdate", { detail: { score } }));
      if (fruitsEaten >= fruitsForNextLevel) {
        fruitsEaten = 0;
        fruitsForNextLevel++;
        level++;
        lives = Math.min(6, lives + 1);
        respawn();
        window.dispatchEvent(new CustomEvent("av:levelupdate", { detail: { level } }));
        window.dispatchEvent(new CustomEvent("av:livesupdate", { detail: { lives } }));
      }
    } else {
      snake.pop();
    }
  }

  function respawn() {
    snake = [
      { x: 12, y: 10 },
      { x: 11, y: 10 },
      { x: 10, y: 10 },
    ];
    dir = { x: 1, y: 0 };
    nextDir = { x: 1, y: 0 };
    fruitsEaten = 0;
  }

  function triggerGameOver() {
    _gameOverFired = true;
    window.dispatchEvent(new CustomEvent("av:gameover", { detail: { score } }));
  }

  function draw() {
    ctx.fillStyle = PAL.bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = PAL.bgGrid;
    ctx.lineWidth = 0.5;
    for (let x = 0; x <= COLS; x++) {
      ctx.beginPath();
      ctx.moveTo(x * CELL, 0);
      ctx.lineTo(x * CELL, canvas.height);
      ctx.stroke();
    }
    for (let y = 0; y <= ROWS; y++) {
      ctx.beginPath();
      ctx.moveTo(0, y * CELL);
      ctx.lineTo(canvas.width, y * CELL);
      ctx.stroke();
    }

    drawFruit();
    drawSnake();
  }

  function drawFruit() {
    const sp = window.SPRITE_ATLAS.fruits[fruit.key];
    if (fruitsImg.complete && fruitsImg.naturalWidth > 0 && sp) {
      ctx.drawImage(
        fruitsImg,
        sp.x,
        sp.y,
        sp.w,
        sp.h,
        fruit.x * CELL + 2,
        fruit.y * CELL + 2,
        CELL - 4,
        CELL - 4
      );
    } else {
      ctx.fillStyle = PAL.accent;
      ctx.fillRect(fruit.x * CELL + 4, fruit.y * CELL + 4, CELL - 8, CELL - 8);
    }
  }

  function drawSnake() {
    for (let i = snake.length - 1; i >= 0; i--) {
      const seg = snake[i];
      const isHead = i === 0;
      const margin = isHead ? 1 : 2;
      ctx.fillStyle = isHead ? PAL.primary : PAL.secondary;
      if (isHead) {
        ctx.shadowColor = PAL.primary;
        ctx.shadowBlur = 8;
      }
      ctx.beginPath();
      ctx.roundRect(
        seg.x * CELL + margin,
        seg.y * CELL + margin,
        CELL - margin * 2,
        CELL - margin * 2,
        isHead ? 4 : 3
      );
      ctx.fill();
      ctx.shadowBlur = 0;
    }
  }

  function handleKeyDown(e) {
    const map = {
      ArrowUp: { x: 0, y: -1 },
      ArrowDown: { x: 0, y: 1 },
      ArrowLeft: { x: -1, y: 0 },
      ArrowRight: { x: 1, y: 0 },
      w: { x: 0, y: -1 },
      s: { x: 0, y: 1 },
      a: { x: -1, y: 0 },
      d: { x: 1, y: 0 },
    };
    const nd = map[e.key];
    if (!nd) return;
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) {
      e.preventDefault();
    }
    if (nd.x !== -dir.x || nd.y !== -dir.y) nextDir = nd;
  }

  document.addEventListener("keydown", handleKeyDown);

  window.AV_SERPENTINA = {
    pause() {
      _paused = true;
    },
    resume() {
      _paused = false;
    },
    restart() {
      initGame();
    },
    destroy() {
      clearTimeout(tickTimer);
      document.removeEventListener("keydown", handleKeyDown);
    },
  };

  initGame();
})();
