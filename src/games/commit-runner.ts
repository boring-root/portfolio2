/**
 * Commit Runner — a tiny, dependency-free endless side-scroller.
 *
 * A little developer sprite auto-runs along the ground of the hero panel,
 * hopping spiky "bugs" and collecting glowing "gems" for points. Hitting a bug
 * ends the run; your best score is saved to localStorage. Pauses when
 * off-screen or when the tab is hidden, and falls back to a static scene for
 * reduced-motion users.
 */

export type GameState = 'running' | 'over';

export interface RunResult {
  score: number;
  durationMs: number;
}

export interface CommitRunnerOptions {
  /** Element that receives pointer input (the game panel). */
  container: HTMLElement;
  /** Optional on-screen jump button for touch devices. */
  jumpButton?: HTMLElement | null;
  /** Called once, after the visitor jumps for the first time. */
  onFirstJump?: () => void;
  /** Called whenever the score or best score changes. */
  onScore?: (score: number, best: number) => void;
  /** Called when the run state changes (start / game over). */
  onStateChange?: (state: GameState, score: number, best: number) => void;
  /** Called once when a run ends, before onStateChange('over'). */
  onRunEnd?: (result: RunResult) => void;
}

export interface CommitRunnerHandle {
  destroy: () => void;
  restart: () => void;
}

interface Palette {
  bg: string;
  ground: string;
  groundLine: string;
  skylineBack: string;
  skylineFront: string;
  runner: string;
  eye: string;
  bug: string;
  gem: string;
  sparkle: string;
}

interface Bug {
  x: number;
  w: number;
  h: number;
}

interface Gem {
  x: number;
  y: number;
  r: number;
  phase: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  r: number;
}

interface Floater {
  x: number;
  y: number;
  text: string;
  life: number;
  max: number;
}

const GEM_VALUE = 10;
const BEST_KEY = 'commit-runner:best';

const clamp = (v: number, min: number, max: number) =>
  Math.max(min, Math.min(max, v));

const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function readPalette(): Palette {
  const cs = getComputedStyle(document.documentElement);
  const v = (name: string, fallback: string) =>
    cs.getPropertyValue(name).trim() || fallback;
  const gem = v('--game-gem', v('--game-commit', '#e8a900'));
  return {
    bg: v('--game-bg', '#f4f3f1'),
    ground: v('--game-ground', '#e2e1de'),
    groundLine: v('--game-ground-line', '#bcbbb5'),
    skylineBack: v('--game-skyline-back', '#e9e8e6'),
    skylineFront: v('--game-skyline-front', '#dad9d6'),
    runner: v('--game-runner', '#21201c'),
    eye: v('--game-runner-eye', '#f9f9f8'),
    bug: v('--game-bug', '#e8590c'),
    gem,
    sparkle: v('--game-sparkle', gem),
  };
}

function loadBest(): number {
  try {
    const raw = localStorage.getItem(BEST_KEY);
    const n = raw ? parseInt(raw, 10) : 0;
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

function saveBest(value: number) {
  try {
    localStorage.setItem(BEST_KEY, String(value));
  } catch {
    /* ignore */
  }
}

export function initCommitRunner(
  canvas: HTMLCanvasElement,
  opts: CommitRunnerOptions
): CommitRunnerHandle {
  const ctx = canvas.getContext('2d');
  if (!ctx) return { destroy: () => {}, restart: () => {} };

  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)');

  let palette = readPalette();

  let width = 0;
  let height = 0;
  let dpr = 1;
  let groundY = 0;
  let groundH = 0;

  let clock = 0;
  let scrollSpeed = 220;
  let backOffset = 0;
  let frontOffset = 0;
  let scrollDist = 0;

  let score = 0;
  let best = loadBest();
  let phase: GameState = 'running';
  let runElapsed = 0;
  let speedMul = 1;

  const GRAVITY = 2200;

  const runner = {
    x: 0,
    w: 30,
    h: 44,
    offsetY: 0, // height above the ground
    vy: 0,
    onGround: true,
    stumble: 0,
    runPhase: 0,
  };

  const bugs: Bug[] = [];
  const gems: Gem[] = [];
  const particles: Particle[] = [];
  const floaters: Floater[] = [];
  let bugTimer = 1.8;
  let gemTimer = 0.8;

  let firstJumped = false;
  let inView = true;
  let hidden = document.hidden;
  let blurred = false;
  let rafId: number | null = null;
  let last = 0;

  function emitScore() {
    opts.onScore?.(score, best);
  }

  function emitState() {
    opts.onStateChange?.(phase, score, best);
  }

  function measure() {
    const rect = canvas.getBoundingClientRect();
    width = Math.max(1, rect.width);
    height = Math.max(1, rect.height);
    dpr = clamp(window.devicePixelRatio || 1, 1, 3);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);

    groundH = clamp(height * 0.16, 26, 54);
    groundY = height - groundH;

    runner.h = clamp(height * 0.3, 26, 58);
    runner.w = runner.h * 0.68;
    runner.x = Math.max(20, width * 0.16);

    scrollSpeed = clamp(width * 0.55, 170, 320);
  }

  const jumpHeight = () => clamp(height * 0.34, 70, 150);

  function spawnBug() {
    const h = clamp(height * 0.14, 18, 30);
    bugs.push({ x: width + 24, w: h * 1.25, h });
  }

  function spawnGem() {
    const r = clamp(height * 0.05, 7, 13);
    const jh = jumpHeight();
    let cy: number;
    if (Math.random() < 0.55) {
      // Ground-level gem — collected while running.
      cy = groundY - r - 4;
    } else {
      // Air gem — reachable near the jump arc.
      cy = groundY - r - jh * 0.62 - Math.random() * jh * 0.18;
    }
    gems.push({
      x: width + 24,
      y: cy,
      r,
      phase: Math.random() * Math.PI * 2,
    });
  }

  function burst(x: number, y: number, color: string, count: number) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 40 + Math.random() * 120;
      particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 40,
        life: 0.5,
        max: 0.5,
        r: 1.5 + Math.random() * 2.5,
      });
    }
    // keep the color association simple: tint handled by caller via sparkle
    void color;
  }

  function addFloater(x: number, y: number, text: string) {
    floaters.push({ x, y, text, life: 0.9, max: 0.9 });
  }

  function jump() {
    if (phase !== 'running') return;
    if (runner.stumble > 0) return;
    if (runner.onGround) {
      runner.vy = -Math.sqrt(2 * GRAVITY * jumpHeight());
      runner.onGround = false;
      if (!firstJumped) {
        firstJumped = true;
        opts.onFirstJump?.();
      }
    }
  }

  function endRun() {
    if (phase === 'over') return;
    phase = 'over';
    if (score > best) {
      best = score;
      saveBest(best);
    }
    opts.onRunEnd?.({ score, durationMs: Math.round(runElapsed * 1000) });
    emitScore();
    emitState();
  }

  function restart() {
    score = 0;
    phase = 'running';
    runElapsed = 0;
    speedMul = 1;
    bugs.length = 0;
    gems.length = 0;
    particles.length = 0;
    floaters.length = 0;
    bugTimer = 1.6;
    gemTimer = 0.8;
    runner.offsetY = 0;
    runner.vy = 0;
    runner.onGround = true;
    runner.stumble = 0;
    emitScore();
    emitState();
    sync();
    render();
  }

  function update(dt: number) {
    clock += dt;
    const reduced = prefersReduced.matches;

    if (phase === 'over') {
      // Let any in-flight particles settle, but freeze the world.
      updateParticles(dt);
      return;
    }

    if (!reduced) runElapsed += dt;
    speedMul = reduced ? 1 : Math.min(1.8, 1 + runElapsed * 0.011);
    const speed = reduced ? 0 : scrollSpeed * speedMul;

    // Parallax + ground scroll
    backOffset += speed * 0.22 * dt;
    frontOffset += speed * 0.45 * dt;
    scrollDist += speed * dt;

    // Runner physics
    if (!runner.onGround) {
      runner.offsetY -= runner.vy * dt;
      runner.vy += GRAVITY * dt;
      if (runner.offsetY <= 0) {
        runner.offsetY = 0;
        runner.vy = 0;
        runner.onGround = true;
      }
    }
    if (runner.onGround && !reduced) {
      runner.runPhase += dt * (speed / 42 + 6);
    }
    if (runner.stumble > 0) runner.stumble = Math.max(0, runner.stumble - dt);

    if (reduced) return;

    // Spawning (cadence tightens with difficulty)
    bugTimer -= dt * speedMul;
    if (bugTimer <= 0) {
      spawnBug();
      bugTimer = 1.5 + Math.random() * 1.5;
    }
    gemTimer -= dt * speedMul;
    if (gemTimer <= 0) {
      spawnGem();
      // Occasionally drop a little cluster of gems.
      if (Math.random() < 0.25) spawnGem();
      gemTimer = 1.1 + Math.random() * 1.2;
    }

    const runnerLeft = runner.x;
    const runnerRight = runner.x + runner.w;
    const runnerBottom = groundY - runner.offsetY;
    const runnerTop = runnerBottom - runner.h;

    // Bugs
    for (let i = bugs.length - 1; i >= 0; i--) {
      const b = bugs[i];
      b.x -= speed * dt;
      if (b.x + b.w < -40) {
        bugs.splice(i, 1);
        continue;
      }
      const bLeft = b.x;
      const bRight = b.x + b.w;
      const bTop = groundY - b.h;
      const hitX = runnerRight > bLeft && runnerLeft < bRight;
      const hitY = runnerBottom > bTop && runnerTop < groundY;
      if (hitX && hitY) {
        runner.stumble = 0.4;
        burst(b.x + b.w / 2, groundY - b.h / 2, palette.sparkle, 10);
        bugs.splice(i, 1);
        endRun();
        return;
      }
    }

    // Gems
    const margin = 6;
    for (let i = gems.length - 1; i >= 0; i--) {
      const g = gems[i];
      g.x -= speed * 0.92 * dt;
      if (g.x + g.r < -40) {
        gems.splice(i, 1);
        continue;
      }
      const bob = Math.sin(clock * 2 + g.phase) * 4;
      const gy = g.y + bob;
      const gemLeft = g.x - g.r;
      const gemRight = g.x + g.r;
      const gemTop = gy - g.r;
      const gemBottom = gy + g.r;
      const overlap =
        runnerRight + margin > gemLeft &&
        runnerLeft - margin < gemRight &&
        runnerBottom + margin > gemTop &&
        runnerTop - margin < gemBottom;
      if (overlap) {
        gems.splice(i, 1);
        score += GEM_VALUE;
        if (score > best) {
          best = score;
          saveBest(best);
          emitScore();
        } else {
          emitScore();
        }
        burst(g.x, gy, palette.gem, 12);
        addFloater(g.x, gy, `+${GEM_VALUE}`);
      }
    }

    updateParticles(dt);
  }

  function updateParticles(dt: number) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.vy += 420 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    for (let i = floaters.length - 1; i >= 0; i--) {
      const f = floaters[i];
      f.life -= dt;
      if (f.life <= 0) {
        floaters.splice(i, 1);
        continue;
      }
      f.y -= 40 * dt;
    }
  }

  function drawSkyline(
    color: string,
    unit: number,
    seed: number,
    baseH: number,
    varH: number,
    offset: number
  ) {
    ctx!.fillStyle = color;
    const start = Math.floor(offset / unit) - 1;
    for (let i = start; ; i++) {
      const x = i * unit - offset;
      if (x > width) break;
      if (x + unit < -40) continue;
      const r = hash(i * 1.7 + seed);
      const bh = baseH + r * varH;
      const bw = unit * 0.72;
      roundRect(ctx!, x, groundY - bh, bw, bh, 3);
      ctx!.fill();
    }
  }

  function drawRunner() {
    const r = runner;
    const bottom = groundY - r.offsetY;
    const top = bottom - r.h;
    const cx = r.x + r.w / 2;

    let scaleX = 1;
    let scaleY = 1;
    if (r.stumble > 0) {
      const t = r.stumble / 0.4;
      scaleX = 1 + 0.18 * t;
      scaleY = 1 - 0.18 * t;
    }

    ctx!.save();
    if (scaleX !== 1 || scaleY !== 1) {
      ctx!.translate(cx, bottom);
      ctx!.scale(scaleX, scaleY);
      ctx!.translate(-cx, -bottom);
    }

    // Legs
    ctx!.strokeStyle = palette.runner;
    ctx!.lineWidth = Math.max(3, r.w * 0.13);
    ctx!.lineCap = 'round';
    const inAir = !r.onGround;
    const swing =
      inAir || prefersReduced.matches ? 0 : Math.sin(r.runPhase) * r.w * 0.28;
    const legTop = bottom - r.h * 0.22;
    ctx!.beginPath();
    ctx!.moveTo(cx - r.w * 0.18, legTop);
    ctx!.lineTo(cx - r.w * 0.18 + swing, bottom);
    ctx!.moveTo(cx + r.w * 0.18, legTop);
    ctx!.lineTo(cx + r.w * 0.18 - swing, bottom);
    ctx!.stroke();

    // Body
    ctx!.fillStyle = palette.runner;
    roundRect(ctx!, r.x, top + r.h * 0.26, r.w, r.h * 0.62, r.w * 0.3);
    ctx!.fill();

    // Head
    const headR = r.w * 0.44;
    const headCx = cx;
    const headCy = top + headR;
    ctx!.beginPath();
    ctx!.arc(headCx, headCy, headR, 0, Math.PI * 2);
    ctx!.fill();

    // Antenna
    ctx!.strokeStyle = palette.runner;
    ctx!.lineWidth = Math.max(2, r.w * 0.08);
    ctx!.beginPath();
    ctx!.moveTo(headCx, headCy - headR);
    ctx!.lineTo(headCx, headCy - headR - headR * 0.5);
    ctx!.stroke();
    ctx!.fillStyle = palette.gem;
    ctx!.beginPath();
    ctx!.arc(
      headCx,
      headCy - headR - headR * 0.55,
      Math.max(2, r.w * 0.09),
      0,
      Math.PI * 2
    );
    ctx!.fill();

    // Eyes
    ctx!.fillStyle = palette.eye;
    const eyeR = Math.max(1.5, r.w * 0.09);
    const eyeDx = headR * 0.42;
    ctx!.beginPath();
    ctx!.arc(headCx - eyeDx, headCy - eyeR, eyeR, 0, Math.PI * 2);
    ctx!.arc(headCx + eyeDx, headCy - eyeR, eyeR, 0, Math.PI * 2);
    ctx!.fill();

    ctx!.restore();
  }

  function drawBug(b: Bug) {
    const x = b.x;
    const y = groundY;
    const w = b.w;
    const h = b.h;

    ctx!.fillStyle = palette.bug;
    roundRect(ctx!, x, y - h * 0.7, w, h * 0.7, h * 0.28);
    ctx!.fill();
    // Spikes
    ctx!.beginPath();
    const spikes = 3;
    for (let i = 0; i < spikes; i++) {
      const sx = x + (w / (spikes + 1)) * (i + 1);
      ctx!.moveTo(sx - w * 0.07, y - h * 0.68);
      ctx!.lineTo(sx, y - h * 0.98);
      ctx!.lineTo(sx + w * 0.07, y - h * 0.68);
    }
    ctx!.fill();
    // Eyes
    ctx!.fillStyle = palette.bg;
    const er = Math.max(1.2, h * 0.08);
    ctx!.beginPath();
    ctx!.arc(x + w * 0.38, y - h * 0.42, er, 0, Math.PI * 2);
    ctx!.arc(x + w * 0.62, y - h * 0.42, er, 0, Math.PI * 2);
    ctx!.fill();
  }

  function drawGem(g: Gem) {
    const bob = prefersReduced.matches ? 0 : Math.sin(clock * 2 + g.phase) * 4;
    const cx = g.x;
    const cy = g.y + bob;
    const r = g.r;

    ctx!.save();
    ctx!.shadowColor = palette.gem;
    ctx!.shadowBlur = r * 1.8;
    ctx!.fillStyle = palette.gem;
    // Diamond
    ctx!.beginPath();
    ctx!.moveTo(cx, cy - r);
    ctx!.lineTo(cx + r * 0.82, cy - r * 0.08);
    ctx!.lineTo(cx, cy + r);
    ctx!.lineTo(cx - r * 0.82, cy - r * 0.08);
    ctx!.closePath();
    ctx!.fill();
    ctx!.shadowBlur = 0;
    // Facet highlight
    ctx!.fillStyle = 'rgba(255, 255, 255, 0.6)';
    ctx!.beginPath();
    ctx!.moveTo(cx, cy - r);
    ctx!.lineTo(cx + r * 0.82, cy - r * 0.08);
    ctx!.lineTo(cx, cy - r * 0.08);
    ctx!.closePath();
    ctx!.fill();
    ctx!.restore();
  }

  function drawFloaters() {
    ctx!.save();
    ctx!.textAlign = 'center';
    ctx!.textBaseline = 'middle';
    ctx!.font = `600 ${Math.max(12, clamp(height * 0.045, 12, 18))}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    for (const f of floaters) {
      ctx!.globalAlpha = Math.max(0, f.life / f.max);
      ctx!.fillStyle = palette.gem;
      ctx!.fillText(f.text, f.x, f.y);
    }
    ctx!.restore();
  }

  function render() {
    const reduced = prefersReduced.matches;
    ctx!.clearRect(0, 0, width, height);

    // Sky
    ctx!.fillStyle = palette.bg;
    ctx!.fillRect(0, 0, width, height);

    // Parallax skyline
    const backUnit = clamp(width / 12, 56, 96);
    const frontUnit = clamp(width / 8, 76, 130);
    drawSkyline(
      palette.skylineBack,
      backUnit,
      3,
      height * 0.12,
      height * 0.16,
      reduced ? backUnit * 0.5 : backOffset
    );
    drawSkyline(
      palette.skylineFront,
      frontUnit,
      9,
      height * 0.08,
      height * 0.2,
      reduced ? frontUnit * 0.5 : frontOffset
    );

    // Ground
    ctx!.fillStyle = palette.ground;
    ctx!.fillRect(0, groundY, width, groundH);

    // Scrolling dashes
    ctx!.strokeStyle = palette.groundLine;
    ctx!.lineWidth = 2;
    ctx!.setLineDash([10, 16]);
    ctx!.lineDashOffset = reduced ? 0 : -scrollDist;
    ctx!.beginPath();
    ctx!.moveTo(0, groundY + groundH * 0.55);
    ctx!.lineTo(width, groundY + groundH * 0.55);
    ctx!.stroke();
    ctx!.setLineDash([]);

    // Ground edge
    ctx!.strokeStyle = palette.groundLine;
    ctx!.lineWidth = 2;
    ctx!.beginPath();
    ctx!.moveTo(0, groundY);
    ctx!.lineTo(width, groundY);
    ctx!.stroke();

    if (!reduced) {
      for (const g of gems) drawGem(g);
      for (const b of bugs) drawBug(b);

      // Particles
      for (const p of particles) {
        ctx!.globalAlpha = Math.max(0, p.life / p.max);
        ctx!.fillStyle = palette.sparkle;
        ctx!.beginPath();
        ctx!.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx!.fill();
      }
      ctx!.globalAlpha = 1;
    }

    drawRunner();
    drawFloaters();
  }

  function frame(now: number) {
    rafId = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    render();
  }

  function start() {
    if (rafId !== null) return;
    last = performance.now();
    rafId = requestAnimationFrame(frame);
  }

  function stop() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function sync() {
    const shouldRun = inView && !hidden && !blurred;
    if (shouldRun) start();
    else stop();
  }

  // ----- Input -----
  const onPointerDown = (e: PointerEvent) => {
    const target = e.target as HTMLElement | null;
    if (
      target &&
      target.closest(
        'a, button, input, textarea, select, label, form, [data-game-ui]'
      )
    ) {
      return;
    }
    opts.container.focus({ preventScroll: true });
    if (phase === 'over') restart();
    else jump();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const k = e.key;
    const isJump = k === ' ' || k === 'ArrowUp' || k === 'w' || k === 'W';
    const isRestart = k === 'Enter';
    if (!isJump && !isRestart) return;

    const ae = document.activeElement as HTMLElement | null;
    if (
      ae &&
      (ae.isContentEditable ||
        ae.closest('input, textarea, select, button, a, [contenteditable="true"]'))
    ) {
      return;
    }

    const focused = opts.container === ae || opts.container.contains(ae);
    const ambient =
      inView &&
      (k === ' ' || k === 'Enter') &&
      (ae === document.body || ae === document.documentElement);

    if (!focused && !ambient) return;

    if (phase === 'over') {
      if (isJump || isRestart) {
        e.preventDefault();
        restart();
      }
      return;
    }

    if (!isJump) return;
    e.preventDefault();
    jump();
  };

  const onJumpButton = (e: Event) => {
    e.preventDefault();
    if (phase === 'over') restart();
    else jump();
  };

  const onVisibility = () => {
    hidden = document.hidden;
    sync();
  };
  const onBlur = () => {
    blurred = true;
    sync();
  };
  const onFocus = () => {
    blurred = false;
    sync();
  };

  const onReducedChange = () => {
    render();
  };

  // ----- Observers -----
  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        inView = entry.isIntersecting;
      }
      sync();
    },
    { threshold: 0.15 }
  );
  io.observe(canvas);

  const ro = new ResizeObserver(() => {
    measure();
    render();
  });
  ro.observe(canvas);

  let themeObserver: MutationObserver | null = null;
  if (typeof MutationObserver !== 'undefined') {
    themeObserver = new MutationObserver(() => {
      palette = readPalette();
      render();
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
  }

  // ----- Wire up -----
  opts.container.addEventListener('pointerdown', onPointerDown);
  opts.jumpButton?.addEventListener('pointerdown', onJumpButton);
  window.addEventListener('keydown', onKeyDown);
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('blur', onBlur);
  window.addEventListener('focus', onFocus);
  prefersReduced.addEventListener?.('change', onReducedChange);

  measure();
  emitScore();
  emitState();
  render();
  sync();

  return {
    restart,
    destroy: () => {
      stop();
      io.disconnect();
      ro.disconnect();
      themeObserver?.disconnect();
      opts.container.removeEventListener('pointerdown', onPointerDown);
      opts.jumpButton?.removeEventListener('pointerdown', onJumpButton);
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
      prefersReduced.removeEventListener?.('change', onReducedChange);
    },
  };
}
