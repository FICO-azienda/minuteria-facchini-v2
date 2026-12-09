"use client";

import { useEffect, useRef } from "react";
import { FRAG, PLATE, VERT } from "./plate-shader";
import styles from "./Process3D.module.css";

/*
 * La piastra di studio in 3D, al posto del disegno piano quando il browser sa
 * disegnarla (WebGL2). Il tempo non è suo: lo scrive ProcessScroll (`process`
 * sul pannello, valore 0–4) e qui diventa posizione della camera e stato del
 * pezzo. Si disegna solo quando qualcosa cambia (scroll, puntatore,
 * ridimensionamento) e solo se è in vista; la qualità si adegua alla scheda
 * video con una misura iniziale. Se WebGL2 manca o il contesto si perde, il
 * pannello torna al disegno SVG, che resta sempre nella pagina.
 */

type V3 = [number, number, number];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (t: number) => t * t * (3 - 2 * t);
const win = (p: number, a: number, d: number) => clamp((p - a) / d);

// Camera: azimut e altezza in gradi, distanza e punto guardato, un tasto per fase
const KEYS = [
  { az: -32, el: 62, d: 6.6, ty: 0.0, tx: 0.0 },
  { az: -22, el: 55, d: 6.3, ty: 0.0, tx: 0.0 },
  { az: -8, el: 45, d: 5.95, ty: 0.04, tx: 0.05 },
  { az: 10, el: 35, d: 5.8, ty: 0.07, tx: 0.12 },
  { az: 26, el: 27, d: 5.6, ty: 0.08, tx: 0.2 },
] as const;

// Catmull-Rom: la camera non si ferma ai tasti, scorre
const cr = (a: number, b: number, c: number, d: number, t: number) =>
  0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);

function keyAt(p: number, k: "az" | "el" | "d" | "ty" | "tx") {
  const x = clamp(p, 0, KEYS.length - 1);
  const i = Math.min(KEYS.length - 2, Math.floor(x));
  const t = x - i;
  const g = (n: number) => KEYS[clamp(n, 0, KEYS.length - 1)][k];
  return cr(g(i - 1), g(i), g(i + 1), g(i + 2), t);
}

type Cam = { ro: V3; cf: V3; cr: V3; cu: V3; F: number };

function camera(p: number, aspect: number, px: number, py: number, h: number): Cam {
  const az = ((keyAt(p, "az") + px * 4) * Math.PI) / 180;
  const el = ((keyAt(p, "el") + py * 2.5) * Math.PI) / 180;
  // Un canvas stretto allontana la camera, uno largo no: il foglio sta sempre intero
  const d = keyAt(p, "d") * Math.max(1, 1.18 / Math.max(aspect, 0.2));
  const target: V3 = [keyAt(p, "tx"), keyAt(p, "ty") + h * 0.4, 0];
  const ro: V3 = [
    target[0] + d * Math.cos(el) * Math.sin(az),
    target[1] + d * Math.sin(el),
    target[2] + d * Math.cos(el) * Math.cos(az),
  ];
  const cf = norm(sub(target, ro));
  const crr = norm(cross(cf, [0, 1, 0]));
  const cu = cross(crr, cf);
  const fov = (28 * Math.PI) / 180;
  return { ro, cf, cr: crr, cu, F: 0.5 / Math.tan(fov / 2) };
}

const LEVELS = [
  { aa: 4, scale: 1 },
  { aa: 1, scale: 1 },
  { aa: 1, scale: 0.78 },
  { aa: 1, scale: 0.58 },
];

export function Process3D({ stageId }: { stageId: string }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const stage = document.getElementById(stageId);
    const root = rootRef.current;
    const canvas = canvasRef.current;
    const svg = svgRef.current;
    if (!stage || !root || !canvas || !svg) return;

    const gl = canvas.getContext("webgl2", {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "high-performance",
    });
    if (!gl) return;

    const shader = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        console.warn("[plate] shader:", gl.getShaderInfoLog(s));
        return null;
      }
      return s;
    };
    const vs = shader(gl.VERTEX_SHADER, VERT);
    const fs = shader(gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) return;
    const prog = gl.createProgram()!;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.warn("[plate] link:", gl.getProgramInfoLog(prog));
      return;
    }
    gl.useProgram(prog);
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const u = (n: string) => gl.getUniformLocation(prog, n);
    const U = {
      res: u("uRes"),
      p: u("uP"),
      ro: u("uRo"),
      cf: u("uCf"),
      cr: u("uCr"),
      cu: u("uCu"),
      f: u("uF"),
      px: u("uPx"),
      aa: u("uAA"),
    };
    gl.clearColor(0, 0, 0, 0);

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const labels = {
      L: svg.querySelector<SVGTextElement>('[data-k="L"]')!,
      H: svg.querySelector<SVGTextElement>('[data-k="H"]')!,
      D: svg.querySelector<SVGTextElement>('[data-k="D"]')!,
      leader: svg.querySelector<SVGPolylineElement>('[data-k="leader"]')!,
      A: svg.querySelector<SVGGElement>('[data-k="A"]')!,
    };

    let p = Number(stage.style.getPropertyValue("--pp")) || 0;
    let w = 0;
    let h = 0;
    let dpr = 1;
    let level = 0;
    let visible = true;
    let raf = 0;
    let lost = false;
    let calibrated = false;
    let px = 0;
    let py = 0;
    let tpx = 0;
    let tpy = 0;

    const heightAt = (pp: number) => PLATE.T * smooth(win(pp, 2.05, 0.9));

    const draw = (pp: number, cam: Cam) => {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(U.res, canvas.width, canvas.height);
      gl.uniform1f(U.p, pp);
      gl.uniform3f(U.ro, ...cam.ro);
      gl.uniform3f(U.cf, ...cam.cf);
      gl.uniform3f(U.cr, ...cam.cr);
      gl.uniform3f(U.cu, ...cam.cu);
      gl.uniform1f(U.f, cam.F);
      gl.uniform1f(U.px, canvas.width / Math.max(1, w));
      gl.uniform1i(U.aa, LEVELS[level].aa);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const project = (P: V3, cam: Cam): [number, number] => {
      const v = sub(P, cam.ro);
      const z = dot(v, cam.cf);
      return [w / 2 + ((dot(v, cam.cr) / z) * cam.F) * h, h / 2 - ((dot(v, cam.cu) / z) * cam.F) * h];
    };

    const overlay = (pp: number, cam: Cam, hh: number) => {
      const { HW, HH, SX, SY, SW } = PLATE;
      const at = (el: SVGElement, x: number, y: number, o: number) => {
        el.setAttribute("x", x.toFixed(1));
        el.setAttribute("y", y.toFixed(1));
        el.style.opacity = o.toFixed(3);
      };
      const l = project([0, 0, HH + 0.46], cam);
      at(labels.L, l[0], l[1], win(pp, 1.82, 0.14));
      const hl = project([HW + 0.46, 0, 0], cam);
      at(labels.H, hl[0], hl[1], win(pp, 1.86, 0.14));
      const dd = project([-0.5 - 0.2, hh, 0.5], cam);
      at(labels.D, dd[0], dd[1], win(pp, 1.9, 0.1));

      // Revisione: richiamo dall'asola destra e triangolo con la lettera
      const a = win(pp, 3.62, 0.2);
      const p1 = project([SX, hh, -SY - SW * 0.6], cam);
      const p2 = project([SX - 0.2, hh, -0.52], cam);
      const p3 = project([SX - 0.38, hh, -0.52], cam);
      labels.leader.setAttribute("points", `${p1[0].toFixed(1)},${p1[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)} ${p3[0].toFixed(1)},${p3[1].toFixed(1)}`);
      labels.leader.style.opacity = a.toFixed(3);
      labels.A.setAttribute("transform", `translate(${(p3[0] - 14).toFixed(1)} ${(p3[1] - 2).toFixed(1)})`);
      labels.A.style.opacity = win(pp, 3.75, 0.2).toFixed(3);
    };

    const render = () => {
      raf = 0;
      if (lost || !w || !h || !visible) return;
      px += (tpx - px) * 0.1;
      py += (tpy - py) * 0.1;
      if (Math.abs(tpx - px) < 0.002 && Math.abs(tpy - py) < 0.002) {
        px = tpx;
        py = tpy;
      }
      const hh = heightAt(p);
      const cam = camera(p, w / h, px, py, hh);
      draw(p, cam);
      overlay(p, cam, hh);
      if (px !== tpx || py !== tpy) schedule();
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(render);
    };

    // Misura iniziale: si prova lo stato più pesante e si sceglie la qualità più alta che sta in ~16 ms
    const calibrate = () => {
      calibrated = true;
      const cam = camera(3.55, w / h, 0, 0, PLATE.T);
      const sync = new Uint8Array(4);
      for (; level < LEVELS.length - 1; level++) {
        resize(true);
        const times: number[] = [];
        for (let i = 0; i < 4; i++) {
          const t0 = performance.now();
          draw(3.55, cam);
          // gl.finish() non attende la scheda; leggere un pixel sì
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, sync);
          times.push(performance.now() - t0);
        }
        times.sort((a, b) => a - b);
        root.dataset.ms = times[1].toFixed(1);
        if (times[1] <= 16) break;
      }
      root.dataset.quality = String(level);
      resize(true);
    };

    const resize = (force = false) => {
      const r = root.getBoundingClientRect();
      const nw = Math.round(r.width);
      const nh = Math.round(r.height);
      if (!force && nw === w && nh === h) return;
      w = nw;
      h = nh;
      dpr = Math.min(window.devicePixelRatio || 1, 2) * LEVELS[level].scale;
      // Mai più di ~1,7 milioni di pixel: oltre, la qualità non si vede e il costo sì
      const cap = Math.sqrt(1.7e6 / Math.max(1, w * h));
      dpr = Math.min(dpr, cap);
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
      svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    };

    const start = () => {
      resize();
      if (!w || !h) return;
      if (!calibrated) calibrate();
      schedule();
    };

    const onProcess = (e: Event) => {
      p = (e as CustomEvent<number>).detail;
      schedule();
    };
    stage.addEventListener("process", onProcess);

    const ro = new ResizeObserver(() => {
      if (!stage.offsetParent) return;
      start();
    });
    ro.observe(root);

    const io = new IntersectionObserver(
      (es) => {
        visible = es[es.length - 1].isIntersecting;
        if (visible) schedule();
      },
      { rootMargin: "80px" },
    );
    io.observe(root);

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || reduce.matches) return;
      const r = stage.getBoundingClientRect();
      tpx = clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1);
      tpy = clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1, 1);
      schedule();
    };
    const onLeave = () => {
      tpx = 0;
      tpy = 0;
      schedule();
    };
    stage.addEventListener("pointermove", onMove);
    stage.addEventListener("pointerleave", onLeave);

    const onLost = (e: Event) => {
      e.preventDefault();
      lost = true;
      delete stage.dataset.gl;
    };
    canvas.addEventListener("webglcontextlost", onLost);

    // Il pannello passa al 3D; ProcessScroll lo sa e riprende a scrivere il tempo
    stage.dataset.gl = "on";
    window.dispatchEvent(new Event("resize"));
    start();

    return () => {
      cancelAnimationFrame(raf);
      stage.removeEventListener("process", onProcess);
      stage.removeEventListener("pointermove", onMove);
      stage.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("webglcontextlost", onLost);
      ro.disconnect();
      io.disconnect();
      delete stage.dataset.gl;
      // Il contesto non si chiude a mano: React in sviluppo rimonta il componente sullo stesso canvas
      gl.deleteProgram(prog);
    };
  }, [stageId]);

  return (
    <div ref={rootRef} className={styles.root} data-plate>
      <canvas ref={canvasRef} className={styles.canvas} />
      <svg ref={svgRef} className={styles.overlay} aria-hidden="true" focusable="false">
        <text data-k="L" textAnchor="middle" dominantBaseline="middle">
          L
        </text>
        <text data-k="H" textAnchor="middle" dominantBaseline="middle">
          H
        </text>
        <text data-k="D" textAnchor="end" dominantBaseline="middle">
          Ø
        </text>
        <polyline data-k="leader" fill="none" />
        <g data-k="A">
          <path d="M-11 8 L0 -11 L11 8 Z" />
          <text textAnchor="middle" dominantBaseline="middle" y="1">
            A
          </text>
        </g>
      </svg>
    </div>
  );
}
