/**
 * Scribble canvas — draw on the background with an ink pen.
 * Adapted from findjuris/particles.js, themed for SecureSign (brass on obsidian).
 */

const SCRIBBLE_COLOR = "#C8A97E";
const SCRIBBLE_OPACITY = 0.35;
const STORAGE_KEY = "securesign_scribbles";
const MAX_SCRIBBLES = 100;
const ERASE_RADIUS = 20;
const PARTICLE_SYMBOLS = ["§", "⚖", "✓", "¶", "◎", "⬡"];

interface Point {
  x: number;
  y: number;
  pressure: number;
}

interface ScribbleData {
  points: Point[];
}

// ─── Procedural pen sound ────────────────────────────────────

class PenSound {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private noiseNode: AudioBufferSourceNode | null = null;
  private gainNode: GainNode | null = null;
  private filterNode: BiquadFilterNode | null = null;
  private playing = false;

  /** Lazily init AudioContext (must be triggered by user gesture). */
  private ensure(): boolean {
    if (this.ctx) return true;
    try {
      this.ctx = new AudioContext();
      return true;
    } catch {
      return false;
    }
  }

  /** Get or create a looping white noise buffer (cached). */
  private getNoiseBuffer(): AudioBuffer {
    if (this.noiseBuffer) return this.noiseBuffer;
    const ctx = this.ctx!;
    const len = ctx.sampleRate * 2; // 2 seconds of noise
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buf;
    return buf;
  }

  start() {
    if (this.playing || !this.ensure()) return;
    const ctx = this.ctx!;
    if (ctx.state === "suspended") ctx.resume();

    // Noise source
    this.noiseNode = ctx.createBufferSource();
    this.noiseNode.buffer = this.getNoiseBuffer();
    this.noiseNode.loop = true;

    // Bandpass filter — gives pen-on-paper character
    this.filterNode = ctx.createBiquadFilter();
    this.filterNode.type = "bandpass";
    this.filterNode.frequency.value = 3000;
    this.filterNode.Q.value = 0.5;

    // Gain — starts silent, modulated by speed
    this.gainNode = ctx.createGain();
    this.gainNode.gain.value = 0;

    this.noiseNode.connect(this.filterNode);
    this.filterNode.connect(this.gainNode);
    this.gainNode.connect(ctx.destination);
    this.noiseNode.start();
    this.playing = true;
  }

  /** Update sound based on drawing speed (0 = still, 1+ = fast). */
  update(speed: number) {
    if (!this.playing || !this.gainNode || !this.filterNode || !this.ctx) return;
    const t = this.ctx.currentTime;

    // Volume: louder when faster, capped. Very gentle.
    const vol = Math.min(0.06, speed * 0.04);
    this.gainNode.gain.setTargetAtTime(vol, t, 0.03);

    // Filter: higher pitch when faster
    const freq = 2000 + Math.min(speed * 2000, 6000);
    this.filterNode.frequency.setTargetAtTime(freq, t, 0.05);
  }

  stop() {
    if (!this.playing) return;
    if (this.gainNode && this.ctx) {
      this.gainNode.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    }
    // Let gain fade out before disconnecting
    setTimeout(() => {
      this.noiseNode?.stop();
      this.noiseNode?.disconnect();
      this.filterNode?.disconnect();
      this.gainNode?.disconnect();
      this.noiseNode = null;
      this.filterNode = null;
      this.gainNode = null;
      this.playing = false;
    }, 150);
  }
}

// ─── Visual classes ──────────────────────────────────────────

class Particle {
  x: number;
  y: number;
  size: number;
  speedX: number;
  speedY: number;
  opacity: number;
  rotation: number;
  rotationSpeed: number;
  symbol: string;

  constructor(x: number, y: number) {
    this.x = x;
    this.y = y;
    this.size = Math.random() * 12 + 8;
    this.speedX = (Math.random() - 0.5) * 1.5;
    this.speedY = Math.random() * -2 - 1;
    this.opacity = 1;
    this.rotation = Math.random() * 360;
    this.rotationSpeed = (Math.random() - 0.5) * 3;
    this.symbol = PARTICLE_SYMBOLS[Math.floor(Math.random() * PARTICLE_SYMBOLS.length)];
  }

  update() {
    this.x += this.speedX;
    this.y += this.speedY;
    this.opacity -= 0.012;
    this.rotation += this.rotationSpeed;
    this.size *= 0.98;
  }

  draw(ctx: CanvasRenderingContext2D) {
    ctx.save();
    ctx.globalAlpha = this.opacity * SCRIBBLE_OPACITY;
    ctx.translate(this.x, this.y);
    ctx.rotate((this.rotation * Math.PI) / 180);
    ctx.font = `${this.size}px serif`;
    ctx.fillStyle = SCRIBBLE_COLOR;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(this.symbol, 0, 0);
    ctx.restore();
  }
}

class Scribble {
  points: Point[] = [];
  private lastPoint: { x: number; y: number } | null = null;
  private lastTimestamp = Date.now();

  addPoint(x: number, y: number): number {
    const now = Date.now();
    const timeDelta = now - this.lastTimestamp;

    let speed = 0;
    if (this.lastPoint) {
      const dx = x - this.lastPoint.x;
      const dy = y - this.lastPoint.y;
      speed = timeDelta > 0 ? Math.sqrt(dx * dx + dy * dy) / timeDelta : 0;
    }

    const minPressure = 0.4;
    const maxPressure = 1.5;
    const speedThreshold = 0.8;
    const pressureFromSpeed = Math.max(minPressure, Math.min(maxPressure, maxPressure - speed * speedThreshold));
    const jitter = (Math.random() - 0.5) * 0.2;
    const finalPressure = Math.max(minPressure, Math.min(maxPressure, pressureFromSpeed + jitter));

    this.points.push({ x, y, pressure: finalPressure });
    this.lastPoint = { x, y };
    this.lastTimestamp = now;
    return speed;
  }

  draw(ctx: CanvasRenderingContext2D) {
    if (this.points.length === 0) return;
    ctx.save();
    ctx.fillStyle = SCRIBBLE_COLOR;
    ctx.globalAlpha = SCRIBBLE_OPACITY;

    // Single point → ink dot
    if (this.points.length === 1) {
      const p = this.points[0];
      const r = 2.0 * p.pressure;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    ctx.beginPath();
    for (let i = 1; i < this.points.length; i++) {
      const p1 = this.points[i - 1];
      const p2 = this.points[i];
      const baseWidth = 2.0;
      const w1 = baseWidth * p1.pressure;
      const w2 = baseWidth * p2.pressure;
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const len = Math.sqrt(dx * dx + dy * dy);

      if (len > 0) {
        const nx = -dy / len;
        const ny = dx / len;
        ctx.moveTo(p1.x + nx * w1, p1.y + ny * w1);
        ctx.lineTo(p2.x + nx * w2, p2.y + ny * w2);
        ctx.lineTo(p2.x - nx * w2, p2.y - ny * w2);
        ctx.lineTo(p1.x - nx * w1, p1.y - ny * w1);
        ctx.closePath();
      }
    }
    ctx.fill();
    ctx.restore();
  }
}

// ─── Main init ───────────────────────────────────────────────

export function initScribbleCanvas() {
  const canvas = document.getElementById("scribble-canvas") as HTMLCanvasElement | null;
  if (!canvas) return;

  const ctx = canvas.getContext("2d")!;
  const particles: Particle[] = [];
  const scribbles: Scribble[] = [];
  const penSound = new PenSound();
  let isDrawing = false;
  let isErasing = false;
  let mouseIsDown = false;
  let currentScribble: Scribble | null = null;
  let lastSpawnTime = 0;
  let animating = false;
  let needsRedraw = false;

  function resizeCanvas() {
    canvas!.width = window.innerWidth;
    canvas!.height = window.innerHeight;
    needsRedraw = true;
    ensureAnimating();
  }
  resizeCanvas();
  window.addEventListener("resize", resizeCanvas);

  // Persistence
  function loadScribbles() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (!saved) return;
      const data: ScribbleData[] = JSON.parse(saved);
      for (const d of data.slice(-MAX_SCRIBBLES)) {
        const s = new Scribble();
        s.points = d.points;
        scribbles.push(s);
      }
      updateClearBtn();
      if (scribbles.length > 0) {
        needsRedraw = true;
        ensureAnimating();
      }
    } catch { /* ignore corrupt data */ }
  }

  function saveScribbles() {
    try {
      const capped = scribbles.slice(-MAX_SCRIBBLES);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(capped.map((s) => ({ points: s.points }))));
    } catch { /* quota exceeded, etc */ }
  }

  // Clear button
  function updateClearBtn() {
    const btn = document.getElementById("clear-scribbles-btn");
    if (btn) btn.classList.toggle("visible", scribbles.length >= 3);
  }

  let isClearing = false;
  function clearScribbles() {
    if (isClearing || scribbles.length === 0) return;
    isClearing = true;
    const iv = setInterval(() => {
      if (scribbles.length > 0) {
        scribbles.pop();
        updateClearBtn();
        needsRedraw = true;
        ensureAnimating();
      } else {
        clearInterval(iv);
        isClearing = false;
        localStorage.removeItem(STORAGE_KEY);
      }
    }, 50);
  }

  const clearBtn = document.getElementById("clear-scribbles-btn");
  if (clearBtn) clearBtn.addEventListener("click", clearScribbles);

  // Hit testing — don't draw on interactive elements
  function isOverWritableArea(x: number, y: number): boolean {
    const target = document.elementFromPoint(x, y);
    if (!target) return false;
    if (target === canvas) return true;
    const interactive = 'button, a, input, textarea, select, [role="button"], summary, .btn-link, .copy-inline';
    if ((target as Element).matches?.(interactive)) return false;
    if ((target as Element).closest?.(interactive)) return false;
    return true;
  }

  // Drawing
  function startDrawing(x: number, y: number) {
    isDrawing = true;
    currentScribble = new Scribble();
    currentScribble.addPoint(x, y);
    scribbles.push(currentScribble);
    while (scribbles.length > MAX_SCRIBBLES) scribbles.shift();
    penSound.start();
    ensureAnimating();
  }

  function continueDrawing(x: number, y: number) {
    if (isDrawing && currentScribble) {
      const speed = currentScribble.addPoint(x, y);
      penSound.update(speed);
      needsRedraw = true;
    }
  }

  function stopDrawing() {
    isDrawing = false;
    currentScribble = null;
    penSound.stop();
    if (scribbles.length > 0) {
      saveScribbles();
      updateClearBtn();
    }
  }

  // Point-to-line-segment squared distance
  function distToSegment2(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    if (len2 === 0) return (px - ax) * (px - ax) + (py - ay) * (py - ay);
    let t = ((px - ax) * dx + (py - ay) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const cx = ax + t * dx;
    const cy = ay + t * dy;
    return (px - cx) * (px - cx) + (py - cy) * (py - cy);
  }

  // Erasing — right-click hold + drag removes segments near cursor.
  // Tests against line segments between points, not just points themselves.
  function eraseAt(x: number, y: number) {
    let changed = false;
    const r2 = ERASE_RADIUS * ERASE_RADIUS;

    for (let i = scribbles.length - 1; i >= 0; i--) {
      const pts = scribbles[i].points;

      // Single-point scribble (ink dot)
      if (pts.length === 1) {
        if (distToSegment2(x, y, pts[0].x, pts[0].y, pts[0].x, pts[0].y) <= r2) {
          scribbles.splice(i, 1);
          changed = true;
        }
        continue;
      }

      // Split into surviving runs — segments where eraser doesn't reach
      const segments: Point[][] = [];
      let current: Point[] = [];
      let hasHit = false;
      for (let j = 0; j < pts.length - 1; j++) {
        if (distToSegment2(x, y, pts[j].x, pts[j].y, pts[j + 1].x, pts[j + 1].y) <= r2) {
          hasHit = true;
          if (current.length >= 2) segments.push(current);
          current = [];
        } else {
          if (current.length === 0) current.push(pts[j]);
          current.push(pts[j + 1]);
        }
      }
      if (current.length >= 2) segments.push(current);
      if (!hasHit) continue;

      changed = true;
      // Replace original with surviving segments (inserted in correct order)
      scribbles.splice(i, 1, ...segments.map((seg) => {
        const s = new Scribble();
        s.points = seg;
        return s;
      }));
    }

    if (changed) {
      needsRedraw = true;
      ensureAnimating();
      updateClearBtn();
    }
  }

  function drawEraserCursor(x: number, y: number) {
    ctx.save();
    ctx.strokeStyle = SCRIBBLE_COLOR;
    ctx.globalAlpha = 0.4;
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(x, y, ERASE_RADIUS, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  /** Start animation loop if not already running. */
  function ensureAnimating() {
    if (!animating) {
      animating = true;
      requestAnimationFrame(animate);
    }
  }

  // Prevent context menu on canvas so right-click can erase
  document.addEventListener("contextmenu", (e) => {
    if (isOverWritableArea(e.clientX, e.clientY)) e.preventDefault();
  });

  // Track eraser cursor position for visual feedback
  let eraserX = 0;
  let eraserY = 0;

  // Mouse events
  document.addEventListener("mousedown", (e) => {
    if (!isOverWritableArea(e.clientX, e.clientY)) return;

    if (e.button === 2) {
      // Right-click → erase mode
      isErasing = true;
      eraserX = e.clientX;
      eraserY = e.clientY;
      eraseAt(e.clientX, e.clientY);
      ensureAnimating();
    } else if (e.button === 0) {
      // Left-click → draw
      mouseIsDown = true;
      startDrawing(e.clientX, e.clientY);
    }
  });

  document.addEventListener("mousemove", (e) => {
    const overCanvas = isOverWritableArea(e.clientX, e.clientY);

    // Eraser mode — right-click held
    if (isErasing) {
      eraserX = e.clientX;
      eraserY = e.clientY;
      if (overCanvas) eraseAt(e.clientX, e.clientY);
      needsRedraw = true;
      ensureAnimating();
      return;
    }

    if (mouseIsDown && overCanvas) {
      if (!isDrawing) startDrawing(e.clientX, e.clientY);
      else continueDrawing(e.clientX, e.clientY);
    } else if (mouseIsDown && !overCanvas) {
      if (isDrawing) { isDrawing = false; currentScribble = null; penSound.stop(); }
    } else if (!isDrawing && overCanvas) {
      const now = Date.now();
      if (now - lastSpawnTime > 100) {
        particles.push(new Particle(e.clientX, e.clientY));
        lastSpawnTime = now;
        ensureAnimating();
      }
    }
  });

  document.addEventListener("mouseup", (e) => {
    if (e.button === 2) {
      isErasing = false;
      saveScribbles();
      needsRedraw = true;
      ensureAnimating();
    } else {
      mouseIsDown = false;
      stopDrawing();
    }
  });


  // Touch events
  canvas.addEventListener("touchstart", (e) => {
    e.preventDefault();
    const t = e.touches[0];
    startDrawing(t.clientX, t.clientY);
  });

  canvas.addEventListener("touchmove", (e) => {
    e.preventDefault();
    const t = e.touches[0];
    continueDrawing(t.clientX, t.clientY);
  });

  canvas.addEventListener("touchend", (e) => {
    e.preventDefault();
    stopDrawing();
  });

  // Load saved scribbles
  loadScribbles();

  // Animation loop — pauses when idle
  function animate() {
    ctx.clearRect(0, 0, canvas!.width, canvas!.height);

    for (const s of scribbles) s.draw(ctx);

    // Eraser cursor
    if (isErasing) drawEraserCursor(eraserX, eraserY);

    for (let i = particles.length - 1; i >= 0; i--) {
      particles[i].update();
      particles[i].draw(ctx);
      if (particles[i].opacity <= 0 || particles[i].size < 1) particles.splice(i, 1);
    }
    if (particles.length > 50) particles.splice(0, particles.length - 50);

    const keepGoing = isDrawing || isErasing || particles.length > 0 || isClearing || needsRedraw;
    needsRedraw = false;
    if (keepGoing) {
      requestAnimationFrame(animate);
    } else {
      animating = false;
    }
  }
}
