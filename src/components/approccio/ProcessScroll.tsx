"use client";

import { useEffect } from "react";

const clamp = (v: number) => Math.min(1, Math.max(0, v));

/**
 * Regia del disegno di processo. Lo scroll resta nativo; da qui si ricavano due
 * cose e si scrivono sul pannello:
 *  - `--pp`, l'avanzamento continuo del disegno (0–4): dentro la fase N va da
 *    N-1 a N, quindi la piastra si costruisce mentre si legge e torna indietro
 *    allo stesso modo. Un leggero inseguimento (ease) fa recuperare in modo
 *    morbido dopo un salto o uno scroll veloce; a riposo coincide con la posizione.
 *  - `data-step` e `--step`, la fase attiva (ultima il cui titolo ha superato
 *    la metà dello schermo), per il numero grande e l'indicatore.
 * Con il movimento ridotto il disegno passa da uno stato intero all'altro, senza
 * animazione. Senza JavaScript il disegno è finito (vedi ProcessDrawing).
 */
export function ProcessScroll({ stageId }: { stageId: string }) {
  useEffect(() => {
    const stage = document.getElementById(stageId);
    if (!stage) return;
    const phases = Array.from(document.querySelectorAll<HTMLElement>("[data-phase]"));
    if (!phases.length) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const narrow = window.matchMedia("(max-width: 900px)");

    let frame = 0;
    let shown = -1; // avanzamento mostrato; -1 = ancora da impostare
    let target = 0;
    let lastTime = 0;
    let step = 0;

    const read = () => {
      const vh = window.innerHeight;
      // Il disegno anticipa un poco il testo: inizia a costruirsi quando il titolo entra.
      // Con il pannello fermo in alto (mobile) si legge nello spazio sotto di lui.
      const below = narrow.matches ? stage.getBoundingClientRect().bottom : 0;
      const lead = below + (vh - below) * (narrow.matches ? 0.55 : 0.66);
      const tops = phases.map((el) => el.getBoundingClientRect().top);
      let i = -1;
      tops.forEach((top, n) => {
        if (top < lead) i = n;
      });
      if (i < 0) {
        target = 0;
      } else {
        const next = i < phases.length - 1 ? tops[i + 1] : tops[i] + Math.min(phases[i].offsetHeight, vh * 0.8);
        target = i + clamp((lead - tops[i]) / Math.max(1, next - tops[i]));
      }
      const line = narrow.matches ? lead : vh * 0.5;
      let s = 1;
      tops.forEach((top, n) => {
        if (top < line) s = n + 1;
      });
      return s;
    };

    const tick = (now: number) => {
      frame = 0;
      // Pannello nascosto (mobile): niente da fare
      if (!stage.offsetParent) return;
      const s = read();
      if (s !== step) {
        step = s;
        stage.dataset.step = String(s);
        stage.style.setProperty("--step", String(s));
      }

      if (reduce.matches) {
        shown = Math.max(1, Math.round(target));
      } else if (shown < 0) {
        shown = target;
      } else {
        const dt = Math.min(0.05, Math.max(0.008, (now - lastTime) / 1000));
        shown += (target - shown) * (1 - Math.exp(-dt * 14));
        if (Math.abs(target - shown) < 0.0008) shown = target;
      }
      lastTime = now;
      stage.style.setProperty("--pp", shown.toFixed(3));
      stage.dispatchEvent(new CustomEvent("process", { detail: shown }));
      if (shown !== target && !reduce.matches) schedule();
    };

    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(tick);
    };

    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    reduce.addEventListener("change", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      reduce.removeEventListener("change", schedule);
    };
  }, [stageId]);

  return null;
}
