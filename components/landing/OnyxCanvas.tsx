"use client";

import { useEffect, useRef, useState } from "react";
import { useMotionPref } from "./MotionPref";

/**
 * Losa de ónix: un único quad con un fragment shader WebGL2 (sin three.js).
 * Bandas sedimentarias por domain warping, vetas finas, un brillo de pulido y, en ~1 de
 * cada 10 bandas, la veta de cornalina (accent).
 *
 * Modos (DESIGN-BRIEF §6):
 * - full: DPR ≤ 1.5, 5 octavas, 60 fps, reacciona al puntero.
 * - lite: pointer coarse o FPS medido bajo → DPR 1, 3 octavas, ~30 fps, sin puntero.
 * - static: sin WebGL2, saveData o fallo de compilación → solo el fondo CSS.
 * - movimiento reducido: un único fotograma quieto (el canvas no se anima).
 * Decorativo: aria-hidden; el copy vive en el DOM.
 */

const VERT = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

const FRAG = `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform vec2 uMouse;
uniform float uMouseAmt;
uniform float uOct;
out vec4 outColor;

float hash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash(i), b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0)), d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  mat2 r = mat2(0.8, -0.6, 0.6, 0.8);
  for (int i = 0; i < 5; i++) {
    if (float(i) >= uOct) break;
    v += a * noise(p);
    p = r * p * 2.03 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  float asp = uRes.x / uRes.y;
  vec2 p = vec2((uv.x - 0.5) * asp, uv.y - 0.5) * 1.7;
  vec2 m = vec2((uMouse.x - 0.5) * asp, uMouse.y - 0.5) * 1.7;
  float t = uTime * 0.04;

  // Lente suave hacia el puntero
  vec2 dm = p - m;
  float bulge = exp(-dot(dm, dm) * 1.8) * uMouseAmt;
  p -= dm * bulge * 0.28;

  // Campo: estratos casi horizontales deformados por domain warping
  vec2 q = vec2(fbm(p * 0.8 + vec2(0.0, t)), fbm(p * 0.8 + vec2(5.2, 1.3) - vec2(t * 0.7, 0.0)));
  vec2 r = vec2(fbm(p + 2.0 * q + vec2(1.7, 9.2) + t * 0.3), fbm(p + 2.0 * q + vec2(8.3, 2.8) - t * 0.2));
  float v = p.y * 1.15 + p.x * 0.18 + 1.35 * fbm(p + 1.5 * r);

  float k = v * 6.5;
  float band = fract(k);
  float id = floor(k);
  float h = hash(vec2(id, 3.7));

  // Tono dentro de la banda: degradado con borde nítido (sedimento)
  float tone = pow(band, 1.6 + h * 5.0) * (0.05 + 0.2 * h * h);
  // Vetas finas
  float fine = sin(v * 52.0 + h * 6.2831) * 0.5 + 0.5;
  float veins = pow(fine, 30.0) * (0.08 + 0.22 * h);
  // Veta clara en el límite de banda
  float edge = smoothstep(0.965, 0.995, band) * (1.0 - smoothstep(0.995, 1.0, band)) * (0.25 + 0.55 * h);
  float lum = tone + veins + edge;

  // Pulido: normal falsa a partir del gradiente del campo
  vec2 g = vec2(dFdx(v), dFdy(v)) * uRes.y * 0.035;
  vec3 n = normalize(vec3(-g, 1.0));
  vec3 L = normalize(vec3(-0.45, 0.55, 0.7));
  float spec = pow(max(dot(reflect(-L, n), vec3(0.0, 0.0, 1.0)), 0.0), 18.0) * 0.12;

  vec3 bg = vec3(0.039, 0.039, 0.043);
  vec3 bone = vec3(0.933, 0.918, 0.886);
  vec3 ember = vec3(1.0, 0.416, 0.239);
  vec3 col = bg + bone * (lum + spec);

  // Veta de cornalina: ~1 de cada 10 bandas
  float carn = step(0.9, hash(vec2(id, 11.3)));
  col = mix(col, bg + ember * (tone * 2.2 + edge * 1.4 + veins * 1.6 + 0.02), carn * 0.9);

  // Viñeta y fundido hacia abajo (donde va el texto)
  float vig = smoothstep(1.35, 0.15, length((uv - vec2(0.64, 0.62)) * vec2(asp * 0.75, 1.0)));
  col = mix(bg, col, vig);
  col = mix(bg, col, smoothstep(0.02, 0.5, uv.y));

  // Grano
  col += (hash(gl_FragCoord.xy + fract(uTime * 0.37) * 517.0) - 0.5) * 0.03;
  outColor = vec4(col, 1.0);
}`;

type Mode = "pending" | "webgl" | "static";

function compile(gl: WebGL2RenderingContext, type: number, src: string) {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    console.warn("[onyx] shader:", gl.getShaderInfoLog(sh));
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

interface Controller {
  setReduced: (reduced: boolean) => void;
  destroy: () => void;
}

function createOnyx(canvas: HTMLCanvasElement, onReady: () => void): Controller | null {
  const gl = canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: "high-performance",
    failIfMajorPerformanceCaveat: true,
  });
  if (!gl) return null;

  const vs = compile(gl, gl.VERTEX_SHADER, VERT);
  const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) return null;
  const prog = gl.createProgram();
  if (!prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    console.warn("[onyx] link:", gl.getProgramInfoLog(prog));
    return null;
  }
  gl.useProgram(prog);

  // Triángulo que cubre la pantalla
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "aPos");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  const uRes = gl.getUniformLocation(prog, "uRes");
  const uTime = gl.getUniformLocation(prog, "uTime");
  const uMouse = gl.getUniformLocation(prog, "uMouse");
  const uMouseAmt = gl.getUniformLocation(prog, "uMouseAmt");
  const uOct = gl.getUniformLocation(prog, "uOct");

  let lite = window.matchMedia("(pointer: coarse)").matches;
  let reduced = false;
  let visible = true;
  let raf = 0;
  let last = 0;
  let time = 9.0; // arranca en un punto con buenas bandas
  let readySent = false;

  const mouse = { x: 0.62, y: 0.6, tx: 0.62, ty: 0.6, amt: 0, tamt: 0 };

  // Medición de FPS: si los primeros ~90 frames van lentos, pasar a lite
  let probeFrames = 0;
  let probeTime = 0;

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, lite ? 1 : 1.5);
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
    const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    gl.viewport(0, 0, w, h);
  };

  const draw = () => {
    gl.uniform2f(uRes, canvas.width, canvas.height);
    gl.uniform1f(uTime, time);
    gl.uniform2f(uMouse, mouse.x, mouse.y);
    gl.uniform1f(uMouseAmt, mouse.amt);
    gl.uniform1f(uOct, lite ? 3 : 5);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!readySent) {
      readySent = true;
      onReady();
    }
  };

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = last ? Math.min(now - last, 100) : 16;
    if (lite && dt < 30) return; // ~30 fps en lite
    last = now;

    if (!lite && probeFrames < 90) {
      probeFrames++;
      probeTime += dt;
      if (probeFrames === 90 && probeTime / 90 > 25) {
        lite = true;
        mouse.tamt = 0;
        resize();
      }
    }

    time += dt / 1000;
    const ease = 1 - Math.pow(0.001, dt / 1000);
    mouse.x += (mouse.tx - mouse.x) * ease;
    mouse.y += (mouse.ty - mouse.y) * ease;
    mouse.amt += (mouse.tamt - mouse.amt) * ease * 0.6;
    draw();
  };

  const start = () => {
    if (raf || reduced || !visible || document.hidden) return;
    last = 0;
    raf = requestAnimationFrame(frame);
  };
  const stop = () => {
    cancelAnimationFrame(raf);
    raf = 0;
  };

  const onPointer = (e: PointerEvent) => {
    if (lite || e.pointerType !== "mouse") return;
    const rect = canvas.getBoundingClientRect();
    mouse.tx = (e.clientX - rect.left) / rect.width;
    mouse.ty = 1 - (e.clientY - rect.top) / rect.height;
    mouse.tamt = 1;
  };
  const onLeave = () => {
    mouse.tamt = 0;
  };
  const onVisibility = () => (document.hidden ? stop() : start());

  const ro = new ResizeObserver(() => {
    resize();
    draw(); // cambiar width/height limpia el buffer: redibujar ya, sin esperar al siguiente frame
  });
  ro.observe(canvas);

  const io = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) start();
    else stop();
  });
  io.observe(canvas);

  window.addEventListener("pointermove", onPointer, { passive: true });
  document.documentElement.addEventListener("pointerleave", onLeave);
  document.addEventListener("visibilitychange", onVisibility);

  resize();
  draw();

  return {
    setReduced(next) {
      reduced = next;
      if (reduced) {
        stop();
        mouse.amt = 0;
        draw();
      } else {
        start();
      }
    },
    destroy() {
      stop();
      ro.disconnect();
      io.disconnect();
      window.removeEventListener("pointermove", onPointer);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      document.removeEventListener("visibilitychange", onVisibility);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      gl.deleteBuffer(buf);
    },
  };
}

export function OnyxCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ctrlRef = useRef<Controller | null>(null);
  const [mode, setMode] = useState<Mode>("pending");
  const [ready, setReady] = useState(false);
  const { reduced } = useMotionPref();
  const reducedRef = useRef(reduced);

  useEffect(() => {
    reducedRef.current = reduced;
    ctrlRef.current?.setReduced(reduced);
  }, [reduced]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    const ctrl = conn?.saveData ? null : createOnyx(canvas, () => setReady(true));
    if (!ctrl) {
      // Sin WebGL2 / saveData / fallo: se queda el fondo CSS.
      queueMicrotask(() => setMode("static"));
      return;
    }
    ctrlRef.current = ctrl;
    ctrl.setReduced(reducedRef.current);
    queueMicrotask(() => setMode("webgl"));
    return () => {
      ctrl.destroy();
      ctrlRef.current = null;
    };
  }, []);

  return (
    <div className="ox-onyx" aria-hidden="true" data-mode={mode} data-ready={ready}>
      <div className="ox-onyx__fallback" />
      {mode !== "static" && <canvas ref={canvasRef} />}
      <div className="ox-onyx__scrim" />
    </div>
  );
}
