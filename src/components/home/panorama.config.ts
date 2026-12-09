/**
 * Apertura della home: il lago a tutto schermo che si allontana sul mosaico.
 * Tutti i numeri della sequenza stanno qui. Li leggono:
 *  - Panorama.tsx: lunghezza della sezione (variabili CSS) e script di avvio;
 *  - PanoramaScroll.tsx: l'animazione vera e propria;
 *  - lo script di avvio inline, che usa la stessa funzione (panoramaFrame).
 *
 * L'avanzamento `p` va da 0 a 1 lungo la corsa della sezione (la sezione è più
 * alta dello schermo e il mosaico resta fermo, in sticky, mentre la si
 * attraversa). Da `p` derivano tutti i valori: scala, posizione, zoom interno
 * delle foto, titolo, etichette. Una sola timeline, nessuno stato a parte.
 */
export type PanoramaConfig = {
  /** Altezza della sezione in schermi (svh). La corsa di scroll è questo valore meno 1. */
  distance: { desktop: number; phone: number };
  /** Tratto della corsa in cui la visuale si allontana. Prima il lago resta fermo, dopo il mosaico si stabilizza. */
  pull: { from: number; to: number };
  /**
   * Curva del movimento: 0 = seno simmetrico (parte da fermo, arriva piano),
   * 1 = seno d'uscita (parte subito, arriva piano). A 0,5 la scena risponde
   * al primo gesto di scroll e si posa sul mosaico senza frenate brusche.
   */
  startNow: number;
  /** Titolo sopra il lago: sfuma in questo tratto. */
  cover: { from: number; to: number };
  /** Etichette, croci e quota: compaiono a visuale quasi ferma. */
  labels: { from: number; to: number };
  /** Zoom interno delle foto intorno al lago a inizio corsa (0,18 = +18%). */
  innerZoom: number;
  /** Il lago copre lo schermo con un filo di margine, per non lasciare bordi. */
  overscan: number;
};

export const PANORAMA: PanoramaConfig = {
  // Apertura lenta e solenne: il lago resta un momento fermo, poi la visuale
  // si allontana piano (circa il doppio dello scroll di prima) e si posa.
  distance: { desktop: 4.4, phone: 3.6 },
  pull: { from: 0.05, to: 0.88 },
  startNow: 0.15,
  cover: { from: 0.04, to: 0.2 },
  labels: { from: 0.68, to: 0.86 },
  innerZoom: 0.18,
  overscan: 1.002,
};

export type PanoramaValues = {
  /** Scala del mosaico: s0 (lago a tutto schermo) → 1 (mosaico). Interpolata sul logaritmo: lo zoom ha ritmo costante. */
  s: number;
  /** Avanzamento eased 0 → 1 della visuale. */
  e: number;
  /** Zoom interno delle foto. */
  zi: number;
  /** Opacità di etichette, croci, quota. */
  labels: number;
  /** Opacità del titolo. */
  cover: number;
};

/**
 * Dai progressi di scroll ai valori della scena. È autosufficiente (nessun
 * riferimento esterno) perché lo script di avvio ne incorpora il testo: la
 * pagina si apre già nello stato giusto, anche dopo un ricaricamento a metà.
 */
export function panoramaFrame(p: number, s0: number, c: PanoramaConfig): PanoramaValues {
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  const t = clamp((p - c.pull.from) / (c.pull.to - c.pull.from));
  const e = (1 - c.startNow) * ((1 - Math.cos(Math.PI * t)) / 2) + c.startNow * Math.sin((Math.PI * t) / 2);
  return {
    s: Math.exp((1 - e) * Math.log(s0)),
    e,
    zi: 1 + c.innerZoom * (1 - e),
    labels: clamp((p - c.labels.from) / (c.labels.to - c.labels.from)),
    cover: 1 - clamp((p - c.cover.from) / (c.cover.to - c.cover.from)),
  };
}
