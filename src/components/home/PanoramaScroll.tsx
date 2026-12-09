"use client";

import { useEffect, useLayoutEffect } from "react";
import { PANORAMA, panoramaFrame } from "./panorama.config";

/**
 * Collega il mosaico della prima schermata allo scroll: la visuale parte dal
 * lago a tutto schermo e si allontana fino a mostrare l'intero mosaico.
 * Lo scroll resta quello nativo (nessun blocco): la sezione è solo più alta
 * dello schermo e il mosaico resta fermo mentre la si attraversa.
 * Con il movimento ridotto o senza JavaScript il mosaico è statico.
 *
 * Una sola timeline: dal progresso di scroll `p` la funzione panoramaFrame
 * (panorama.config.ts) ricava scala, zoom, titolo ed etichette. Nel frame non
 * si legge il layout: la geometria si misura solo quando cambia una misura
 * (ResizeObserver), non a ogni scroll, e sempre sullo stage a 100svh, che non
 * si muove quando la barra del browser mobile compare o sparisce.
 */
// Sul server non c'è nulla da misurare: useLayoutEffect si usa solo nel browser.
const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

export function PanoramaScroll() {
  // Layout effect: quando si arriva alla home da un altro link, React non
  // esegue lo script di avvio (gli script nei componenti non partono sul
  // client); la scena si imposta qui, prima del primo disegno, senza il frame
  // in cui il mosaico apparirebbe finito prima di tornare sul lago.
  useIsoLayoutEffect(() => {
    const section = document.querySelector<HTMLElement>("[data-panorama]");
    const stage = section?.querySelector<HTMLElement>("[data-stage]");
    const mosaic = section?.querySelector<HTMLElement>("[data-mosaic]");
    const center = mosaic?.querySelector<HTMLElement>("[data-center]");
    const cover = section?.querySelector<HTMLElement>("[data-cover]");
    if (!section || !stage || !mosaic || !center || !cover) return;

    const root = document.documentElement;
    const motion = window.matchMedia("(prefers-reduced-motion: no-preference)");

    // Geometria (px, a scala 1: offsetWidth ignora le trasformazioni).
    let s0 = 1;
    let sectionTop = 0;
    let travel = 1;
    let stageW = 1;
    let stageH = 1;
    let tileW = 1;
    let tileH = 1;
    let last = -1;
    let frame = 0;
    let labelsDone = false;

    const measure = () => {
      stageW = stage.clientWidth;
      stageH = stage.clientHeight;
      tileW = center.offsetWidth;
      tileH = center.offsetHeight;
      s0 = Math.max(stageW / tileW, stageH / tileH) * PANORAMA.overscan;
      sectionTop = section.getBoundingClientRect().top + window.scrollY;
      travel = Math.max(1, section.offsetHeight - stageH);
      last = -1; // la geometria è cambiata: ridisegna anche a scroll fermo
    };

    const reset = () => {
      mosaic.style.removeProperty("--s");
      mosaic.style.removeProperty("--zi");
      mosaic.style.removeProperty("--e");
      mosaic.style.removeProperty("--label-o");
      cover.style.removeProperty("opacity");
      root.removeAttribute("data-pano-open");
    };

    const update = () => {
      frame = 0;
      if (!motion.matches) {
        reset();
        last = -1;
        return;
      }
      const p = Math.min(1, Math.max(0, (window.scrollY - sectionTop) / travel));
      if (p === last) return;
      last = p;

      const v = panoramaFrame(p, s0, PANORAMA);
      mosaic.style.setProperty("--s", v.s.toFixed(4));
      mosaic.style.setProperty("--e", v.e.toFixed(4));
      mosaic.style.setProperty("--zi", v.zi.toFixed(4));
      mosaic.style.setProperty("--label-o", v.labels.toFixed(3));
      cover.style.opacity = v.cover.toFixed(3);

      // La quota sotto il mosaico sta nell'ultimo 8% dello schermo, dove
      // l'observer generale non la rivela: la mostriamo a etichette visibili.
      if (!labelsDone && v.labels > 0.3) {
        labelsDone = true;
        section.querySelectorAll("[data-reveal]:not(.is-in)").forEach((el) => el.classList.add("is-in"));
      }

      // Finché il lago copre tutto lo schermo l'header resta chiaro. Calcolato
      // dalle misure già note: nessuna lettura di layout nel frame.
      const covered = v.s * tileW >= stageW - 1 && v.s * tileH >= stageH - 1;
      root.toggleAttribute("data-pano-open", !covered);
    };

    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    const onGeometry = () => {
      measure();
      schedule();
    };

    // Lo script di avvio (Panorama.tsx) ha già portato la pagina nello stato
    // giusto: da qui in poi comanda questo componente.
    type Boot = { apply: () => void; tag: HTMLStyleElement };
    const w = window as Window & { __panoramaBoot?: Boot };
    const boot = w.__panoramaBoot;
    if (boot) window.removeEventListener("scroll", boot.apply);

    measure();
    update();
    boot?.tag.remove();
    delete w.__panoramaBoot;

    window.addEventListener("scroll", schedule, { passive: true });
    const resizeObserver = new ResizeObserver(onGeometry);
    resizeObserver.observe(stage);
    resizeObserver.observe(section);
    motion.addEventListener("change", onGeometry);

    // Le foto intorno al lago sono lazy: a scroll lento, o con un browser che
    // anticipa poco, comparirebbero vuote. A pagina caricata e a riposo le
    // carichiamo e le decodifichiamo, così entrano già disegnate.
    const prime = () => {
      mosaic.querySelectorAll<HTMLImageElement>("[data-tile] img").forEach((img) => {
        img.loading = "eager";
        img.decode?.().catch(() => {});
      });
    };
    let idle = 0;
    let idleTimer = 0;
    const whenIdle = () => {
      if ("requestIdleCallback" in window) idle = window.requestIdleCallback(prime, { timeout: 4000 });
      else idleTimer = Number(setTimeout(prime, 1200));
    };
    if (document.readyState === "complete") whenIdle();
    else window.addEventListener("load", whenIdle, { once: true });

    return () => {
      cancelAnimationFrame(frame);
      if (idle) window.cancelIdleCallback(idle);
      clearTimeout(idleTimer);
      window.removeEventListener("load", whenIdle);
      window.removeEventListener("scroll", schedule);
      resizeObserver.disconnect();
      motion.removeEventListener("change", onGeometry);
      root.removeAttribute("data-pano-open");
    };
  }, []);

  return null;
}
