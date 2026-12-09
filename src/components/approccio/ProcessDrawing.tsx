import type { CSSProperties } from "react";
import styles from "./ProcessDrawing.module.css";

/*
 * Geometria di studio: una piastra forata con due asole, disegnata in
 * assonometria isometrica. È volutamente neutra: NON è un componente a
 * catalogo e non riproduce un pezzo reale dell'azienda (l'unico pezzo
 * fotografato in archivio è visibile solo in parte e senza misure, quindi
 * ridisegnarlo vorrebbe dire inventarne la geometria). Le quote portano
 * simboli (L, H, Ø), mai valori numerici.
 *
 * Una sola timeline continua, `--p` da 0 a 4: il numero intero N è il punto in
 * cui la fase N è compiuta. Ogni elemento ha la sua finestra (`--a` inizio,
 * `--d` durata, in unità di `--p`) e da lì ricava quanto è tracciato o
 * visibile: lo scroll lo scrive ProcessScroll, il resto è CSS. Senza `--p` (o
 * senza JavaScript) il disegno è finito. Nelle figure della versione mobile
 * `step` ferma il disegno al termine di quella fase.
 *
 *   0–1 Ascoltare    linee guida, punti di riferimento, primi tre lati
 *   1–2 Progettare   contorno, fori e asole, assi, quote
 *   2–3 Realizzare   il volume sale, tratteggio di sezione, superficie
 *   3–4 Perfezionare smusso, filettatura, scansione di controllo, revisione
 */

// Piastra nel piano (unità del disegno)
const W = 240;
const H = 150;
const R = 18;
const BORE = 24; // foro centrale
const HOLE = 7; // fori di fissaggio
const HX = 96;
const HY = 52;
const SLOT_X = 58;
const SLOT_HALF = 6;
const SLOT_Y = 26;
const T = 16; // spessore, in pixel dello schermo

// Proiezione isometrica del piano (x, y) sullo schermo
const ISO = "matrix(0.866 0.5 -0.866 0.5 0 0)";
const iso = (x: number, y: number) => [0.866 * (x - y), 0.5 * (x + y)] as const;

const rr = (w: number, h: number, r: number) => {
  const x = w / 2;
  const y = h / 2;
  return `M${-x + r} ${-y}H${x - r}A${r} ${r} 0 0 1 ${x} ${-y + r}V${y - r}A${r} ${r} 0 0 1 ${x - r} ${y}H${-x + r}A${r} ${r} 0 0 1 ${-x} ${y - r}V${-y + r}A${r} ${r} 0 0 1 ${-x + r} ${-y}Z`;
};
const circle = (cx: number, cy: number, r: number) =>
  `M${cx - r} ${cy}A${r} ${r} 0 1 0 ${cx + r} ${cy}A${r} ${r} 0 1 0 ${cx - r} ${cy}Z`;
const slot = (cx: number, y1: number, y2: number, w: number) =>
  `M${cx - w} ${y1}A${w} ${w} 0 0 1 ${cx + w} ${y1}V${y2}A${w} ${w} 0 0 1 ${cx - w} ${y2}Z`;

const OUTLINE = rr(W, H, R);
// Il contorno in otto tratti: i primi tre si tracciano nella fase 1
const ex = W / 2;
const ey = H / 2;
const arc = (x: number, y: number) => `A${R} ${R} 0 0 1 ${x} ${y}`;
const EDGES = [
  `M${-ex} ${ey - R}V${-ey + R}`, // lato sinistro
  `M${-ex} ${-ey + R}${arc(-ex + R, -ey)}`,
  `M${-ex + R} ${-ey}H${ex - R}`, // lato di fondo
  `M${ex - R} ${-ey}${arc(ex, -ey + R)}`,
  `M${ex} ${-ey + R}V${ey - R}`,
  `M${ex} ${ey - R}${arc(ex - R, ey)}`,
  `M${ex - R} ${ey}H${-ex + R}`,
  `M${-ex + R} ${ey}${arc(-ex, ey - R)}`,
];
const CHAMFER = rr(W - 12, H - 12, R - 6);
const holes = [
  circle(0, 0, BORE),
  circle(-HX, -HY, HOLE),
  circle(HX, -HY, HOLE),
  circle(-HX, HY, HOLE),
  circle(HX, HY, HOLE),
];
const slots = [slot(-SLOT_X, -SLOT_Y, SLOT_Y, SLOT_HALF), slot(SLOT_X, -SLOT_Y, SLOT_Y, SLOT_HALF)];
const PLATE = [OUTLINE, ...holes, ...slots].join("");
const centres: [number, number][] = [
  [0, 0],
  [-HX, -HY],
  [HX, -HY],
  [-HX, HY],
  [HX, HY],
];

// Linee guida (fase 1): ognuna si traccia per conto suo
const GUIDES = [
  `M-150 0H150`,
  `M0 -100V100`,
  `M-140 ${-H / 2}H140`,
  `M-140 ${H / 2}H140`,
  `M${-W / 2} -95V95`,
  `M${W / 2} -95V95`,
];

// Assi di simmetria (tratto-punto) per ogni foro e asola
const AXES = [
  ...centres.map(([x, y], i) => {
    const r = i === 0 ? BORE : HOLE;
    return `M${x - r - 9} ${y}H${x + r + 9}M${x} ${y - r - 9}V${y + r + 9}`;
  }),
  ...[-SLOT_X, SLOT_X].map((x) => `M${x} ${-SLOT_Y - SLOT_HALF - 8}V${SLOT_Y + SLOT_HALF + 8}`),
];

// Filettatura del foro centrale: un arco quasi completo, appena dentro il foro
const th = (deg: number) => [(BORE - 5) * Math.cos((deg * Math.PI) / 180), (BORE - 5) * Math.sin((deg * Math.PI) / 180)];
const [t1x, t1y] = th(25);
const [t2x, t2y] = th(305);
const THREAD = `M${t1x.toFixed(2)} ${t1y.toFixed(2)}A${BORE - 5} ${BORE - 5} 0 1 1 ${t2x.toFixed(2)} ${t2y.toFixed(2)}`;

// Quote nel piano
const DL = -H / 2 - 30; // quota della lunghezza
const DH = W / 2 + 30; // quota della larghezza
const arrow = (x: number, y: number, dx: number, dy: number) =>
  `M${x} ${y}L${x + dx * 9 - dy * 3} ${y + dy * 9 + dx * 3}L${x + dx * 9 + dy * 3} ${y + dy * 9 - dx * 3}Z`;
const DIM_LINES = [
  // lunghezza L (con le linee di richiamo)
  `M${-W / 2} ${-H / 2 - 6}V${DL - 6}M${W / 2} ${-H / 2 - 6}V${DL - 6}M${-W / 2} ${DL}H${W / 2}`,
  // larghezza H
  `M${W / 2 + 6} ${-H / 2}H${DH + 6}M${W / 2 + 6} ${H / 2}H${DH + 6}M${DH} ${-H / 2}V${H / 2}`,
  // diametro del foro centrale: richiamo a 45°
  `M${BORE * 0.707} ${BORE * 0.707}L${BORE + 34} ${BORE + 34}`,
];
const DIM_HEADS = [
  arrow(-W / 2, DL, 1, 0),
  arrow(W / 2, DL, -1, 0),
  arrow(DH, -H / 2, 0, 1),
  arrow(DH, H / 2, 0, -1),
  arrow(BORE * 0.707, BORE * 0.707, 0.707, 0.707),
].join("");
const tL = iso(0, DL - 12);
const tH = iso(DH + 14, 0);
const tD = iso(BORE + 40, BORE + 40);

// Spigoli verticali del volume: i punti estremi del contorno visti in isometria
const k = R * 0.7071;
const WALLS = [iso(-ex + R - k, ey - R + k), iso(ex - R + k, -ey + R - k)]
  .map(([x, y]) => `M${x} ${y - T}V${y}`)
  .join("");

// Revisione (fase 4): richiamo dall'asola destra al triangolo di revisione
const revFrom = iso(SLOT_X, SLOT_Y);
const revTo = [revFrom[0] + 54, revFrom[1] + 46] as const;
const REV_LEADER = `M${revFrom[0]} ${revFrom[1]}L${revTo[0]} ${revTo[1]}H${revTo[0] + 14}`;

// Foglio: segni agli angoli del riquadro e riga di revisione in basso
const SX0 = -230;
const SY0 = -150;
const SX1 = 230;
const SY1 = 180;
const M = 14;
const SHEET_MARKS = [
  `M${SX0} ${SY0 + M}V${SY0}H${SX0 + M}`,
  `M${SX1 - M} ${SY0}H${SX1}V${SY0 + M}`,
  `M${SX1} ${SY1 - M}V${SY1}H${SX1 - M}`,
  `M${SX0 + M} ${SY1}H${SX0}V${SY1 - M}`,
].join("");

// Finestra di un elemento nella timeline: inizio e durata, in unità di --p
const win = (a: number, d: number) => ({ ["--a" as string]: a, ["--d" as string]: d });

export function ProcessDrawing({ uid, step, className }: { uid: string; step?: 1 | 2 | 3 | 4; className?: string }) {
  const id = (name: string) => `pd-${name}-${uid}`;
  // Le maschere tracciano i contorni; il tratto visibile resta sottile e fisso a schermo
  const maskBox = { maskUnits: "userSpaceOnUse" as const, x: -400, y: -300, width: 800, height: 600 };
  const mk = (d: string, a: number, dur: number, key?: string | number) => (
    <path key={key ?? d} className={styles.mk} pathLength={1} d={d} style={win(a, dur)} />
  );

  return (
    <svg
      className={`${styles.svg} ${className ?? ""}`}
      viewBox="-230 -150 460 330"
      data-step={step}
      style={step ? ({ ["--p" as string]: step } as CSSProperties) : undefined}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={id("face")} gradientUnits="userSpaceOnUse" x1="-160" y1="-100" x2="160" y2="110">
          <stop offset="0" className={styles.faceA} />
          <stop offset="0.55" className={styles.faceB} />
          <stop offset="1" className={styles.faceC} />
        </linearGradient>

        {/* Scansione di controllo: una fascia di luce fredda che precede la linea */}
        <linearGradient id={id("scan")} gradientUnits="objectBoundingBox" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" className={styles.scanA} />
          <stop offset="0.82" className={styles.scanB} />
          <stop offset="1" className={styles.scanC} />
        </linearGradient>

        {/* Tratteggio di sezione sul fianco della piastra */}
        <pattern id={id("hatch")} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="4" height="4" className={styles.hatchBg} />
          <path d="M0 0V4" className={styles.hatchLine} />
        </pattern>

        <clipPath id={id("clip")}>
          <path d={PLATE} clipRule="evenodd" />
        </clipPath>

        <mask id={id("m-guides")} {...maskBox}>
          {GUIDES.map((d, i) => mk(d, 0.02 + i * 0.05, 0.55, i))}
        </mask>
        <mask id={id("m-lines")} {...maskBox}>
          {EDGES.map((d, i) => (i < 3 ? mk(d, 0.3 + i * 0.18, 0.3, d) : mk(d, 1.0 + (i - 3) * 0.1, 0.3, d)))}
          {[...holes, ...slots].map((d, i) => mk(d, 1.35 + i * 0.06, 0.25, d))}
        </mask>
        <mask id={id("m-axes")} {...maskBox}>
          {AXES.map((d, i) => mk(d, 1.55 + i * 0.035, 0.2, d))}
        </mask>
        <mask id={id("m-dims")} {...maskBox}>
          {DIM_LINES.map((d, i) => mk(d, 1.5 + i * 0.1, 0.3, d))}
        </mask>
        <mask id={id("m-thread")} {...maskBox}>
          {mk(THREAD, 3.2, 0.4)}
        </mask>
        <mask id={id("m-chamfer")} {...maskBox}>
          {mk(CHAMFER, 3.0, 0.5)}
        </mask>
        <mask id={id("m-rev")} {...maskBox}>
          {mk(slots[1], 3.4, 0.3)}
        </mask>
        <mask id={id("m-leader")} {...maskBox}>
          {mk(REV_LEADER, 3.55, 0.25)}
        </mask>
      </defs>

      {/* Il foglio: segni agli angoli e voce di revisione (— → A con la revisione) */}
      <g className={styles.sheet}>
        <path d={SHEET_MARKS} />
        <text x={SX0 + 20} y={SY1 - 5} className={styles.sheetText}>
          REV
        </text>
        <text x={SX0 + 52} y={SY1 - 5} className={`${styles.sheetText} ${styles.revOld}`} style={win(3.75, 0.2)}>
          —
        </text>
        <text x={SX0 + 52} y={SY1 - 5} className={`${styles.sheetText} ${styles.revNew} ${styles.fade}`} style={win(3.75, 0.2)}>
          A
        </text>
      </g>

      {/* 01 · linee guida e punti di riferimento */}
      <g className={styles.construct}>
        <g transform={ISO} mask={`url(#${id("m-guides")})`}>
          <path d={GUIDES.join("")} />
        </g>
        {centres.map(([x, y], i) => {
          const [px, py] = iso(x, y);
          return (
            <path
              key={`${x}${y}`}
              className={styles.point}
              style={win(0.45 + i * 0.04, 0.35)}
              d={`M${px - 5} ${py}H${px + 5}M${px} ${py - 5}V${py + 5}`}
            />
          );
        })}
      </g>

      {/* 03 · volume: la piastra ripetuta sotto, spostata dello spessore che cresce */}
      <g className={styles.side}>
        {/* copie intermedie: riempiono il fianco fra la faccia superiore e quella inferiore */}
        {[0.75, 0.5, 0.25].map((f) => (
          <g key={f} className={styles.copy} style={{ ["--f" as string]: f }}>
            <path className={styles.fill} d={PLATE} fillRule="evenodd" transform={ISO} />
          </g>
        ))}
        <path className={styles.base} d={PLATE} fillRule="evenodd" transform={ISO} fill={`url(#${id("hatch")})`} />
        <path className={styles.wall} d={WALLS} />
      </g>

      {/* 03 · superficie superiore */}
      <g className={styles.top} transform={ISO}>
        <path d={PLATE} fillRule="evenodd" fill={`url(#${id("face")})`} />
      </g>

      {/* 04 · scansione di controllo: passa una sola volta sulla superficie */}
      <g transform={ISO} clipPath={`url(#${id("clip")})`} className={styles.scan}>
        <g className={styles.scanBand}>
          <rect x="-46" y="-110" width="46" height="220" fill={`url(#${id("scan")})`} />
          <path className={styles.scanLine} d="M0 -110V110" />
        </g>
      </g>

      {/* 01–02 · contorno, fori e asole, tracciati */}
      <g className={styles.lines} transform={ISO} mask={`url(#${id("m-lines")})`}>
        {EDGES.map((d) => (
          <path key={d} d={d} />
        ))}
        {[...holes, ...slots].map((d) => (
          <path key={d} d={d} />
        ))}
      </g>

      {/* 02 · assi di simmetria */}
      <g className={styles.axes} transform={ISO} mask={`url(#${id("m-axes")})`}>
        <path d={AXES.join("")} />
      </g>

      {/* 04 · filettatura del foro e smusso perimetrale */}
      <g className={styles.thread} transform={ISO} mask={`url(#${id("m-thread")})`}>
        <path d={THREAD} />
      </g>
      <g className={styles.chamfer} transform={ISO} mask={`url(#${id("m-chamfer")})`}>
        <path d={CHAMFER} />
      </g>

      {/* 02 · quote, solo simboli */}
      <g className={styles.dims}>
        <g transform={ISO}>
          <g mask={`url(#${id("m-dims")})`}>
            <path d={DIM_LINES.join("")} />
          </g>
          <path className={`${styles.head} ${styles.fade}`} style={win(1.8, 0.15)} d={DIM_HEADS} />
        </g>
        <text className={styles.fade} style={win(1.85, 0.15)} x={tL[0]} y={tL[1]} textAnchor="middle">
          L
        </text>
        <text className={styles.fade} style={win(1.88, 0.15)} x={tH[0] + 8} y={tH[1]} textAnchor="start">
          H
        </text>
        <text className={styles.fade} style={win(1.9, 0.1)} x={tD[0] + 4} y={tD[1] + 4} textAnchor="start">
          Ø
        </text>
      </g>

      {/* 04 · revisione: l'asola corretta dopo la prova */}
      <g className={styles.rev}>
        <g transform={ISO} mask={`url(#${id("m-rev")})`}>
          <path className={styles.revShape} d={slots[1]} />
        </g>
        <g mask={`url(#${id("m-leader")})`}>
          <path className={styles.revLeader} d={REV_LEADER} />
        </g>
        <g className={styles.revMarkG} style={win(3.75, 0.2)}>
          <path className={styles.revMark} d={`M${revTo[0] + 16} ${revTo[1] + 6}l9 -16l9 16z`} />
          <text x={revTo[0] + 25} y={revTo[1] + 3.5} textAnchor="middle" className={styles.revText}>
            A
          </text>
        </g>
      </g>
    </svg>
  );
}
