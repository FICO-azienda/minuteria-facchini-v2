import type { Metadata } from "next";
import { pageMeta } from "@/lib/meta";
import { PageHero } from "@/components/layout/PageHero";
import { ProcessDrawing } from "@/components/approccio/ProcessDrawing";
import { Process3D } from "@/components/approccio/Process3D";
import { ProcessScroll } from "@/components/approccio/ProcessScroll";
import { Button } from "@/components/ui/Button";
import { CtaBand } from "@/components/ui/CtaBand";
import { Lines } from "@/components/ui/Lines";
import { phases } from "@/content/method";
import styles from "./approccio.module.css";

export const metadata: Metadata = pageMeta({
  title: "Il nostro approccio",
  description:
    "Ascoltare, progettare, realizzare, perfezionare: come nasce un componente metallico su misura insieme a Minuteria Facchini.",
  path: "/approccio/",
});

const sheet = [
  { k: "Applicazione", v: "Che cosa deve fare il componente e dove verrà montato." },
  { k: "Riferimenti", v: "Un disegno, uno schizzo, una foto o un campione. Anche solo una descrizione." },
  { k: "Ambiente", v: "Acqua, freddo, urti, carichi, contatto con altri materiali." },
  { k: "Quantità", v: "Un’indicazione, anche approssimativa." },
  { k: "Personalizzazione", v: "Marchi, scritte, codici, colori." },
  { k: "Tempi", v: "Quando ti serve il primo pezzo." },
];

export default function ApproccioPage() {
  return (
    <>
      <PageHero
        index="04"
        label="Approccio"
        path="/approccio/"
        title={[
          <>Ogni progetto</>,
          <>
            parte da <em>una</em>
          </>,
          <>
            <em>conversazione.</em>
          </>,
        ]}
        lede={
          <p>
            Lavoriamo quasi sempre su commissione: ogni commessa nasce da un’esigenza specifica e prende forma parlando
            con il cliente.
          </p>
        }
      />

      <section className={`on-dark ${styles.statement}`} aria-label="La nostra filosofia">
        <div className={`wrap ${styles.statementInner}`} data-chapter>
          <p className={`display ${styles.big}`} data-reveal="lines">
            <Lines
              lines={[
                <>Il pezzo</>,
                <>lo disegniamo</>,
                <>
                  <em>con chi lo userà.</em>
                </>,
              ]}
            />
          </p>
        </div>
      </section>

      <section className={`wrap ${styles.process}`} aria-labelledby="fasi-title">
        <h2 id="fasi-title" className="visually-hidden">
          Le quattro fasi
        </h2>

        {/* Desktop: il disegno resta sul posto e cambia con la fase che si legge */}
        <div id="process-stage" className={styles.stage} aria-hidden="true" data-reveal="fade">
          <div className={styles.stageNums}>
            {phases.map((p, i) => (
              <span key={p.n} className={styles.stageNum} data-n={i + 1}>
                {p.n}
              </span>
            ))}
          </div>
          <div className={styles.stageDrawing}>
            <ProcessDrawing uid="stage" />
            <Process3D stageId="process-stage" />
          </div>
          <div className={styles.stageFoot}>
            <ol className={styles.progress} role="list">
              {phases.map((p) => (
                <li key={p.n} />
              ))}
            </ol>
            <p className={`label ${styles.stageNote}`}>Geometria di studio · schema illustrativo</p>
          </div>
        </div>

        <div className={styles.steps}>
          {phases.map((p, i) => (
            <article key={p.n} className={styles.phase} aria-labelledby={`fase-${p.n}`} data-phase={i + 1} data-chapter>
              <p className={styles.phaseNum} aria-hidden="true">
                {p.n}
              </p>
              <h3 id={`fase-${p.n}`} className={`display ${styles.verb}`} data-reveal="up">
                {p.verb}
              </h3>
              {/* Mobile: lo stesso disegno, fermo nello stato di questa fase */}
              <figure className={styles.phaseFig} aria-hidden="true" data-reveal="fade">
                <ProcessDrawing uid={`f${i + 1}`} step={(i + 1) as 1 | 2 | 3 | 4} />
                {i === 0 ? <figcaption className="label">Geometria di studio · schema illustrativo</figcaption> : null}
              </figure>
              <p className={`lede ${styles.lead}`} data-reveal="up">
                {p.lead}
              </p>
              <p className={styles.text} data-reveal="up">
                {p.text}
              </p>
              <ul role="list" className={styles.ask} aria-label={`In questa fase: ${p.verb.toLowerCase()}`}>
                {p.ask.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
            </article>
          ))}
        </div>
        <ProcessScroll stageId="process-stage" />
      </section>

      <section className={`${styles.sheetSection}`} aria-labelledby="scheda-title">
        <div className={`wrap ${styles.sheetWrap}`}>
          <div className={styles.sheetIntro}>
            <p className="label">Scheda di partenza</p>
            <h2 id="scheda-title" className={`display ${styles.sheetTitle}`} data-reveal="lines">
              <Lines
                lines={[
                  <>Che cosa ci serve</>,
                  <>
                    <em>per iniziare.</em>
                  </>,
                ]}
              />
            </h2>
          </div>
          <div className={styles.sheetAside} data-reveal="up">
            <p>
              Non devi avere tutte le risposte. Queste sono le informazioni che ci aiutano a capire il pezzo: quelle che
              ancora non conosci, le definiamo insieme.
            </p>
            <Button href="/contatti/#modulo" variant="text">
              Modulo di richiesta
            </Button>
          </div>
          <dl className={styles.sheet}>
            {sheet.map((r, i) => (
              <div key={r.k} data-reveal="up" style={{ ["--delay" as string]: `${(i % 3) * 90}ms` }}>
                <dt>
                  <span className={styles.sheetN}>{String(i + 1).padStart(2, "0")}</span>
                  {r.k}
                </dt>
                <dd>{r.v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className={`wrap ${styles.promise}`} aria-labelledby="promessa-title" data-chapter>
        <h2 id="promessa-title" className={`display ${styles.promiseTitle}`}>
          Un interlocutore diretto, <em>dall’inizio alla fine.</em>
        </h2>
        <p>
          In un’azienda di famiglia chi ti risponde conosce l’officina, le macchine e il pezzo. Non ci sono passaggi
          intermedi tra la tua domanda e chi la trasforma in un componente.
        </p>
      </section>

      <CtaBand
        title={[
          <>Sviluppiamo insieme</>,
          <>
            <em>la soluzione.</em>
          </>,
        ]}
        text={<p>Si comincia ascoltando. Raccontaci che cosa ti serve.</p>}
      />
    </>
  );
}
