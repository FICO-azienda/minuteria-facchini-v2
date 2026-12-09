/*
 * La piastra di studio in tre dimensioni: un solo fragment shader che
 * ricostruisce, a ogni fotogramma, la stessa geometria del disegno SVG
 * (rettangolo smussato, foro centrale, quattro fori, due asole) come solido
 * vero, visto da una camera che gira intorno al pezzo.
 *
 * Il tempo è `uP`, da 0 a 4, come nel disegno piano (0–1 ascoltare, 1–2
 * progettare, 2–3 realizzare, 3–4 perfezionare). Tutto è calcolato, niente è
 * una texture o un modello: le linee sono tratti d'inchiostro a spessore fisso
 * sullo schermo, il solido è un campo di distanze percorso con sphere tracing.
 *
 *   0–1  il foglio di studio: griglia, linee guida, primi lati del contorno
 *   1–2  contorno completo, fori e asole, assi, quote (L, H, Ø)
 *   2–3  il volume sale dal piano fino allo spessore
 *   3–4  smusso, filettatura del foro, scansione di controllo, revisione
 *
 * Unità del mondo: la piastra è 2,4 × 1,5, spessa 0,2, appoggiata sul piano y=0.
 */

export const PLATE = {
  HW: 1.2,
  HH: 0.75,
  T: 0.2,
  SX: 0.58,
  SY: 0.26,
  SW: 0.06,
  SHEET: [1.85, 1.3],
} as const;

export const VERT = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

export const FRAG = `#version 300 es
precision highp float;
precision highp int;

uniform vec2 uRes;
uniform float uP;
uniform vec3 uRo;
uniform vec3 uCf;
uniform vec3 uCr;
uniform vec3 uCu;
uniform float uF;
uniform float uPx;
uniform int uAA;
out vec4 oCol;

const float HW = 1.2;
const float HH = 0.75;
const float R = 0.18;
const float BORE = 0.24;
const float HOLE = 0.07;
const float HX = 0.96;
const float HY = 0.52;
const float SX = 0.58;
const float SY = 0.26;
const float SW = 0.06;
const float T = 0.2;
const float SHX = 1.85;
const float SHZ = 1.3;

const vec3 INK = vec3(0.082, 0.102, 0.110);
const vec3 MIN = vec3(0.192, 0.325, 0.400);
const vec3 ICE = vec3(0.780, 0.835, 0.863);
const vec3 TI = vec3(0.678, 0.722, 0.729);
const vec3 GR = vec3(0.325, 0.349, 0.357);
const vec3 LIGHT = vec3(-0.478, 0.812, 0.334);

float gH;
float gC;

float sat(float x) { return clamp(x, 0.0, 1.0); }
float win(float a, float d) { return sat((uP - a) / d); }
float sm(float t) { return t * t * (3.0 - 2.0 * t); }
float seg(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * h);
}
float ang01(vec2 p) { return atan(p.y, p.x) * 0.15915494 + 0.5; }

// Tratto d'inchiostro: larghezza in pixel dello schermo, bordo morbido di un pixel
float ln(float d, float pw, float wpx) {
  float h = 0.5 * wpx * uPx * pw;
  return 1.0 - smoothstep(h - 0.5 * pw, h + 0.5 * pw, abs(d));
}
vec4 pm(vec3 c, float a) { return vec4(c * a, a); }
vec4 over(vec4 t, vec4 b) { return t + b * (1.0 - t.a); }

// ---- la geometria della piastra nel piano (x, z) ----
float sdRR(vec2 p) {
  vec2 q = abs(p) - vec2(HW - R, HH - R);
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - R;
}
float sdCap(vec2 p, vec2 c) {
  vec2 q = p - c;
  q.y = max(abs(q.y) - SY, 0.0);
  return length(q) - SW;
}
float plate2(vec2 p) {
  float d = sdRR(p);
  float holes = length(abs(p) - vec2(HX, HY)) - HOLE;
  float bore = length(p) - BORE;
  float sl = min(sdCap(p, vec2(-SX, 0.0)), sdCap(p, vec2(SX, 0.0)));
  return max(d, -min(min(holes, bore), sl));
}

// ---- il solido: piastra estrusa fino a gH, con lo smusso gC ----
float map(vec3 q) {
  float d2 = plate2(q.xz);
  float ay = abs(q.y - gH * 0.5) - gH * 0.5;
  return max(max(d2, ay), (d2 + ay + gC) * 0.7071);
}

vec3 nrm(vec3 p) {
  vec2 e = vec2(1.0, -1.0) * 0.0006;
  return normalize(
    e.xyy * map(p + e.xyy) + e.yyx * map(p + e.yyx) + e.yxy * map(p + e.yxy) + e.xxx * map(p + e.xxx)
  );
}

float aoAt(vec3 p, vec3 n) {
  float o = 0.0;
  float s = 1.0;
  for (int i = 1; i <= 4; i++) {
    float h = 0.028 * float(i);
    o += (h - map(p + n * h)) * s;
    s *= 0.62;
  }
  return clamp(1.0 - 2.6 * o, 0.0, 1.0);
}

bool march(vec3 ro, vec3 rd, out float th, out float md, float pa) {
  md = 1e3;
  th = 0.0;
  vec3 bmin = vec3(-HW - 0.03, -0.01, -HH - 0.03);
  vec3 bmax = vec3(HW + 0.03, gH + 0.01, HH + 0.03);
  vec3 inv = 1.0 / rd;
  vec3 t0 = (bmin - ro) * inv;
  vec3 t1 = (bmax - ro) * inv;
  vec3 tmn = min(t0, t1);
  vec3 tmx = max(t0, t1);
  float tn = max(max(tmn.x, tmn.y), tmn.z);
  float tf = min(min(tmx.x, tmx.y), tmx.z);
  if (tf < max(tn, 0.0)) return false;
  float t = max(tn, 0.0);
  for (int i = 0; i < 96; i++) {
    float d = map(ro + rd * t);
    md = min(md, d / (t * pa));
    if (d < 0.0004) {
      th = t;
      return true;
    }
    t += d;
    if (t > tf) break;
  }
  return false;
}

// ---- il tratto sul piano: foglio, guide, contorno, fori, assi, quote ----
float circ(vec2 p, vec2 c, float r, float f, float pw, float wpx) {
  if (f < 0.001) return 0.0;
  float m = f >= 0.999 ? 1.0 : 1.0 - smoothstep(f - 0.004, f, ang01(p - c));
  return ln(length(p - c) - r, pw, wpx) * m;
}

float grow(float d, float along, float len, float f, float pw, float wpx) {
  if (f < 0.001) return 0.0;
  float e = len * f;
  float m = 1.0 - smoothstep(e - 0.5 * pw, e + 0.5 * pw, abs(along));
  return ln(d, pw, wpx) * m;
}

float dash(float s) {
  float u = fract(s / 0.1);
  return (u < 0.6 || (u > 0.74 && u < 0.81)) ? 1.0 : 0.0;
}

float segGrow(vec2 p, vec2 a, vec2 b, float f, float pw, float wpx) {
  if (f < 0.001) return 0.0;
  return ln(seg(p, a, mix(a, b, f)), pw, wpx);
}

vec4 plan(vec2 p, float pw, float ofs, bool full) {
  vec4 acc = vec4(0.0);
  vec2 ap = abs(p);

  if (full) {
    // foglio: griglia che si apre dal centro, segni agli angoli
    vec2 sb = ap - vec2(SHX, SHZ);
    float inBox = 1.0 - smoothstep(-0.02, 0.0, max(sb.x, sb.y));
    float gr = win(0.0, 0.8) * 3.4;
    float rm = 1.0 - smoothstep(gr - 0.4, gr, length(p));
    vec2 gq = abs(fract(p / 0.2 + 0.5) - 0.5) * 0.2;
    float g = max(ln(gq.x, pw, 0.8), ln(gq.y, pw, 0.8));
    acc = over(pm(TI, g * 0.34 * inBox * rm), acc);
    vec2 cq = ap - vec2(SHX, SHZ);
    float marks = min(seg(cq, vec2(0.0), vec2(-0.17, 0.0)), seg(cq, vec2(0.0), vec2(0.0, -0.17)));
    acc = over(pm(GR, ln(marks, pw, 1.3) * 0.7 * win(0.0, 0.4)), acc);

    // linee guida: crescono dal centro verso l'esterno
    float gf = mix(1.0, 0.4, win(2.0, 0.7));
    float guides = 0.0;
    guides = max(guides, grow(p.y, p.x, 1.7, win(0.02, 0.55), pw, 1.0));
    guides = max(guides, grow(p.x, p.y, 1.25, win(0.07, 0.55), pw, 1.0));
    guides = max(guides, grow(abs(p.y) - HH, p.x, 1.6, win(0.12, 0.55), pw, 1.0));
    guides = max(guides, grow(abs(p.x) - HW, p.y, 1.1, win(0.17, 0.55), pw, 1.0));
    acc = over(pm(GR, guides * 0.55 * gf), acc);

    // quote L e H, con le linee di richiamo e i trattini ai capi
    float dz = HH + 0.3;
    float dx = HW + 0.3;
    float dl = 0.0;
    float fL = win(1.5, 0.3);
    float fH = win(1.6, 0.3);
    dl = max(dl, segGrow(p, vec2(-HW, dz), vec2(HW, dz), fL, pw, 1.1));
    dl = max(dl, segGrow(p, vec2(-HW, HH + 0.06), vec2(-HW, dz + 0.06), fL, pw, 1.0));
    dl = max(dl, segGrow(p, vec2(HW, HH + 0.06), vec2(HW, dz + 0.06), fL, pw, 1.0));
    dl = max(dl, segGrow(p, vec2(dx, -HH), vec2(dx, HH), fH, pw, 1.1));
    dl = max(dl, segGrow(p, vec2(HW + 0.06, -HH), vec2(dx + 0.06, -HH), fH, pw, 1.0));
    dl = max(dl, segGrow(p, vec2(HW + 0.06, HH), vec2(dx + 0.06, HH), fH, pw, 1.0));
    float tk = win(1.78, 0.15);
    vec2 t = vec2(0.045);
    dl = max(dl, tk * ln(min(
      min(seg(p, vec2(-HW, dz) - t, vec2(-HW, dz) + t), seg(p, vec2(HW, dz) - t, vec2(HW, dz) + t)),
      min(seg(p, vec2(dx, -HH) - t, vec2(dx, -HH) + t), seg(p, vec2(dx, HH) - t, vec2(dx, HH) + t))
    ), pw, 1.5));
    acc = over(pm(MIN, dl * 0.9), acc);
  }

  // assi di simmetria: tratto e punto, dal centro verso i capi
  {
    float ax = 0.0;
    float fb = win(1.55, 0.2);
    float fh = win(1.65, 0.2);
    float fs = win(1.8, 0.2);
    float lb = BORE + 0.09;
    ax = max(ax, grow(p.y, p.x, lb, fb, pw, 1.0) * dash(p.x));
    ax = max(ax, grow(p.x, p.y, lb, fb, pw, 1.0) * dash(p.y));
    vec2 q = abs(p) - vec2(HX, HY);
    float lh = HOLE + 0.09;
    ax = max(ax, grow(q.y, q.x, lh, fh, pw, 1.0) * dash(q.x));
    ax = max(ax, grow(q.x, q.y, lh, fh, pw, 1.0) * dash(q.y));
    float sx = abs(ap.x - SX);
    ax = max(ax, grow(sx, p.y, SY + SW + 0.08, fs, pw, 1.0) * dash(p.y));
    acc = over(pm(MIN, ax * 0.8), acc);
  }

  // contorno, fori e asole: l'inchiostro vero
  float line = 0.0;
  float fo = 0.45 * win(0.3, 0.7) + 0.55 * win(1.0, 0.4);
  float mo = fo >= 0.999 ? 1.0 : 1.0 - smoothstep(fo - 0.004, fo, ang01(p));
  if (fo > 0.001) line = max(line, ln(sdRR(p) + ofs, pw, 1.7) * mo);
  line = max(line, circ(p, vec2(0.0), BORE + ofs, win(1.35, 0.3), pw, 1.5));
  vec2 hq = abs(p) - vec2(HX, HY);
  line = max(line, circ(hq, vec2(0.0), HOLE + ofs, win(1.45, 0.3), pw, 1.5));
  float fa = win(1.65, 0.3);
  float fb2 = win(1.7, 0.3);
  float accent = sm(win(3.4, 0.3));
  vec2 cL = vec2(-SX, 0.0);
  vec2 cR = vec2(SX, 0.0);
  float mL = fa >= 0.999 ? 1.0 : 1.0 - smoothstep(fa - 0.004, fa, ang01(p - cL));
  float mR = fb2 >= 0.999 ? 1.0 : 1.0 - smoothstep(fb2 - 0.004, fb2, ang01(p - cR));
  float inkL = ln(sdCap(p, cL) - ofs, pw, 1.5) * mL * step(0.001, fa);
  float inkR = ln(sdCap(p, cR) - ofs, pw, mix(1.5, 2.3, accent)) * mR * step(0.001, fb2);
  acc = over(pm(INK, max(line, inkL)), acc);
  acc = over(pm(mix(INK, MIN, accent), inkR), acc);

  // punti di riferimento: appaiono con le guide
  if (full) {
    float pt = 0.0;
    float sz = 0.05;
    vec2 pq = p;
    pt = max(pt, win(0.45, 0.3) * ln(min(seg(pq, vec2(-sz, 0.0), vec2(sz, 0.0)), seg(pq, vec2(0.0, -sz), vec2(0.0, sz))), pw, 1.4));
    vec2 hp = abs(p) - vec2(HX, HY);
    pt = max(pt, win(0.55, 0.3) * ln(min(seg(hp, vec2(-sz, 0.0), vec2(sz, 0.0)), seg(hp, vec2(0.0, -sz), vec2(0.0, sz))), pw, 1.4));
    acc = over(pm(INK, pt * 0.8 * (1.0 - win(1.4, 0.3))), acc);
  }

  // richiamo del diametro del foro centrale
  float fl = win(1.8, 0.25);
  if (fl > 0.001) {
    vec2 a = vec2(-BORE * 0.7071, BORE * 0.7071);
    vec2 b = vec2(-0.5, 0.5);
    float ld = min(segGrow(p, a, b, fl, pw, 1.1), segGrow(p, b, b + vec2(-0.14, 0.0), win(2.0, 0.1), pw, 1.1));
    acc = over(pm(MIN, ld * 0.9), acc);
  }
  return acc;
}

vec4 ground(vec2 p, float pw) {
  vec4 acc = vec4(0.0);
  float hr = gH / T;
  if (hr > 0.01) {
    vec2 off = -LIGHT.xz / LIGHT.y * gH * 0.85;
    float ds = plate2(p - off);
    float sh = 1.0 - smoothstep(-0.03, 0.06 + 0.3 * gH, ds);
    float ao = 1.0 - smoothstep(0.0, 0.1, max(plate2(p), 0.0));
    float a = (0.26 * sh + 0.16 * ao) * smoothstep(0.0, 0.5, hr);
    acc = pm(vec3(0.07, 0.12, 0.16), min(a, 0.42));
  }
  return over(plan(p, pw, gC, true), acc);
}

vec3 shadeSolid(vec3 q, vec3 n, vec3 rd, float th, float pa) {
  float dif = max(dot(n, LIGHT), 0.0);
  float ao = aoAt(q, n);
  float gt = clamp(0.5 + 0.26 * q.x - 0.2 * q.z, 0.0, 1.0);
  vec3 topC = mix(vec3(0.945, 0.965, 0.972), ICE, gt * 0.85);
  vec3 sideC = vec3(0.56, 0.67, 0.74);
  vec3 base = mix(sideC, topC, smoothstep(0.55, 0.95, n.y));
  float lit = 0.5 + 0.55 * dif + 0.12 * n.y;
  vec3 col = base * lit * (0.5 + 0.5 * ao);
  vec3 rf = reflect(rd, n);
  float spec = pow(max(dot(rf, LIGHT), 0.0), 26.0);
  col += vec3(0.5, 0.55, 0.58) * spec * 0.35 * (n.y < 0.97 ? 1.0 : 0.35);
  col *= 0.8 + 0.2 * smoothstep(0.0, 0.05, q.y);

  float pwq = th * pa / max(abs(dot(n, rd)), 0.2);
  bool top = n.y > 0.9 && q.y > gH - 0.004;

  if (top) {
    vec4 pl = plan(q.xz, pwq, gC, false);
    col = col * (1.0 - pl.a) + pl.rgb;
  } else if (n.y < 0.5) {
    // bordo inferiore e riga dello smusso sul fianco
    float lb = ln(q.y, pwq, 1.2) * 0.8;
    float lc = gC > 0.003 ? ln(q.y - (gH - gC), pwq, 1.1) * 0.55 : 0.0;
    col = mix(col, INK, max(lb, lc));

    // filettatura: un'elica nella parete del foro, dall'alto verso il basso
    float r = length(q.xz);
    float rv = sm(win(3.1, 0.5));
    if (abs(r - BORE) < 0.02 && rv > 0.001) {
      float u = q.y / 0.034 + ang01(q.xz);
      float dl = (fract(u) - 0.5) * 0.034;
      float vis = smoothstep(gH * (1.0 - rv) - 0.012, gH * (1.0 - rv), q.y);
      col = mix(col, MIN, ln(dl, pwq, 1.3) * 0.9 * vis);
    }
  }

  // scansione di controllo: una fascia fredda attraversa il pezzo
  float ss = win(3.25, 0.5);
  float sa = smoothstep(3.22, 3.3, uP) * (1.0 - smoothstep(3.72, 3.86, uP));
  if (sa > 0.001) {
    float xs = mix(-HW - 0.25, HW + 0.25, sm(ss));
    float gs = exp(-pow((q.x - xs) / 0.09, 2.0));
    col = mix(col, MIN * 1.3 + 0.1, gs * 0.5 * sa);
    col = mix(col, vec3(1.0), ln(q.x - xs, pwq, 1.1) * 0.7 * sa);
  }
  return col;
}

vec4 sampleAt(vec2 fc) {
  vec2 uv = (fc - 0.5 * uRes) / uRes.y;
  vec3 rd = normalize(uv.x * uCr + uv.y * uCu + uF * uCf);
  float pa = 1.0 / (uF * uRes.y);
  vec4 col = vec4(0.0);
  if (rd.y < -0.001) {
    float tg = -uRo.y / rd.y;
    vec3 g = uRo + rd * tg;
    float pw = tg * pa / sqrt(max(-rd.y, 0.15));
    col = ground(g.xz, pw);
  }
  if (gH > 0.004) {
    float th;
    float md;
    if (march(uRo, rd, th, md, pa)) {
      vec3 q = uRo + rd * th;
      vec3 n = nrm(q);
      col = vec4(shadeSolid(q, n, rd, th, pa), 1.0);
    } else {
      float k = 1.0 - smoothstep(0.45 * uPx, 1.5 * uPx, md);
      col = over(pm(INK, 0.92 * k), col);
    }
  }
  return col;
}

void main() {
  gH = T * sm(win(2.05, 0.9));
  gC = 0.028 * sm(win(3.0, 0.4));
  vec2 fc = gl_FragCoord.xy;
  vec4 acc;
  if (uAA <= 1) {
    acc = sampleAt(fc);
  } else {
    acc = sampleAt(fc + vec2(-0.25, -0.125)) + sampleAt(fc + vec2(0.125, -0.25))
        + sampleAt(fc + vec2(0.25, 0.125)) + sampleAt(fc + vec2(-0.125, 0.25));
    acc *= 0.25;
  }
  oCol = acc;
}`;
