// The picture tube: scales the 384x224 screen to a 4:3 picture. Three looks: a curved tube with
// scanlines and a shadow mask, plain scanlines, or clean pixels. Without WebGL it falls back to
// a 2D canvas with clean pixels.
import { W, H } from './gfx.js';

export const LOOKS = ['TUBE', 'LINES', 'CLEAN'];

const VS = 'attribute vec2 p; varying vec2 uv; void main() { uv = p * vec2(0.5, -0.5) + 0.5; gl_Position = vec4(p, 0.0, 1.0); }';
const FS = `
precision highp float;
varying vec2 uv; uniform sampler2D tex; uniform vec2 size; uniform float look;
const vec2 res = vec2(${W}.0, ${H}.0);
vec3 fetch(vec2 q) { return texture2D(tex, (floor(q) + 0.5) / res).rgb; }
// Whole pixels with a blend of one output pixel at their edges, so uneven scaling stays even.
vec3 sharp(vec2 q, vec2 scale) {
  vec2 b = q - 0.5, f = fract(b), i = floor(b), k = clamp((f - 0.5) * scale + 0.5, 0.0, 1.0);
  return mix(mix(fetch(i + vec2(0.5, 0.5)), fetch(i + vec2(1.5, 0.5)), k.x), mix(fetch(i + vec2(0.5, 1.5)), fetch(i + vec2(1.5, 1.5)), k.x), k.y);
}
void main() {
  vec2 c = uv; float edge = 1.0;
  if (look < 0.5) {
    vec2 d = c * 2.0 - 1.0;
    d *= 1.0 + 0.018 * d.yx * d.yx; c = d * 0.5 + 0.5;
    vec2 e = smoothstep(vec2(0.0), vec2(0.004), c) * smoothstep(vec2(0.0), vec2(0.004), 1.0 - c);
    edge = e.x * e.y * (1.0 - 0.16 * dot(d, d) * 0.5);
  }
  vec2 q = c * res, scale = max(size / res, vec2(1.0));
  if (look > 1.5) { gl_FragColor = vec4(sharp(q, scale), 1.0); return; }
  // A beam is soft sideways and narrow vertically; bright lines bloom wider.
  vec2 row = vec2(q.x, floor(q.y) + 0.5);
  float fx = fract(q.x - 0.5), w = smoothstep(0.15, 0.85, fx);
  vec3 a = mix(fetch(vec2(floor(q.x - 0.5) + 0.5, row.y)), fetch(vec2(floor(q.x - 0.5) + 1.5, row.y)), w);
  float dy = abs(fract(q.y) - 0.5), lum = dot(a, vec3(0.3, 0.59, 0.11));
  float depth = scale.y < 2.0 ? 0.0 : look < 0.5 ? 0.62 : 0.5;
  float beam = 1.0 - depth * smoothstep(0.18, 0.62 + 0.25 * lum, dy);
  vec3 glow = (fetch(q + vec2(1.5, 0.0)) + fetch(q - vec2(1.5, 0.0)) + fetch(q + vec2(0.0, 1.2)) + fetch(q - vec2(0.0, 1.2))) * 0.25;
  vec3 col = a * beam + glow * glow * 0.16;
  if (look < 0.5 && scale.x > 2.5) {
    float m = mod(floor(gl_FragCoord.x), 3.0);
    col *= m < 0.5 ? vec3(1.1, 0.94, 0.94) : m < 1.5 ? vec3(0.94, 1.1, 0.94) : vec3(0.94, 0.94, 1.1);
  }
  gl_FragColor = vec4(col * 1.12 * edge, 1.0);
}`;

export class Tube {
  constructor(canvas) {
    this.at = { x: 0, y: 0, w: W * 2, h: H * 2 };
    this.canvas = canvas;
    this.look = 0;
    this.strain = 0; // 0: every pixel of the display, 1: at most 3 per game pixel, 2: at most 2 and no filter
    this.gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false });
    if (this.gl && this.#setup()) {
      canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
      canvas.addEventListener('webglcontextrestored', () => this.#setup());
    } else {
      if (this.gl) { // a canvas that has had one kind of context cannot give another
        this.canvas = canvas.cloneNode();
        canvas.replaceWith(this.canvas);
      }
      this.gl = null;
      this.ctx = this.canvas.getContext('2d', { alpha: false });
      this.small = document.createElement('canvas');
      this.small.width = W; this.small.height = H;
    }
  }
  #setup() {
    const { gl } = this, prog = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s);
    }
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const p = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    this.uSize = gl.getUniformLocation(prog, 'size'); this.uLook = gl.getUniformLocation(prog, 'look');
    return true;
  }
  // place puts the picture on the page, in CSS pixels.
  place(at) { this.at = at; this.resize(); }
  resize() {
    const dpr = window.devicePixelRatio || 1, { x, y, w, h } = this.at, { canvas } = this;
    canvas.style.left = `${Math.round(x)}px`; canvas.style.top = `${Math.round(y)}px`;
    canvas.style.width = `${Math.floor(w)}px`; canvas.style.height = `${Math.floor(h)}px`;
    const k = Math.min(dpr, [Infinity, 3 * H, 2 * H][this.strain] / h), pw = Math.max(1, Math.round(w * k)), ph = Math.max(1, Math.round(h * k));
    if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
  }
  show(bytes) {
    const { gl, canvas } = this;
    if (gl) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(bytes.buffer));
      gl.uniform2f(this.uSize, canvas.width, canvas.height); gl.uniform1f(this.uLook, this.strain > 1 ? 2 : this.look);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      return;
    }
    this.small.getContext('2d').putImageData(new ImageData(bytes, W, H), 0, 0);
    this.ctx.imageSmoothingEnabled = false;
    this.ctx.drawImage(this.small, 0, 0, canvas.width, canvas.height);
  }
}

// Governor lowers the picture's resolution when the display cannot keep up, because a page that
// stalls also sends its inputs late. A step that does not help (the display is simply slow, or
// something else is busy) is taken back and nothing more is tried.
export class Governor {
  constructor(tube) { this.tube = tube; this.reset(); this.settled = false; this.before = 0; }
  reset() { this.n = 0; this.sum = 0; }
  frame(ms) {
    if (this.settled) return;
    if (ms > 500) { this.reset(); return; } // the tab was hidden
    this.sum += ms;
    if (++this.n < 45 && !(this.n >= 12 && this.sum > 700)) return;
    const mean = this.sum / this.n, { tube } = this;
    this.reset();
    if (this.before && mean > this.before * 0.85) { this.#step(-1); this.settled = true; return; }
    this.before = 0;
    if (mean < 22) return;
    if (tube.strain === 2) { this.settled = true; return; }
    this.before = mean;
    this.#step(1);
  }
  #step(d) { this.tube.strain += d; this.tube.resize(); }
}
