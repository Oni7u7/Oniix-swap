import type { RowState, StepperModel, StepperRowModel } from "@/lib/swap-copy";
import { ArrowUpRight, Check, ErrorOctagon, Minus, Spinner } from "./icons";

const SR_SUFFIX: Record<RowState, string> = {
  skipped: " (omitido)",
  active: " (en curso)",
  done: " (listo)",
  error: " (con error)",
  pending: " (pendiente)",
};

function Marker({ row, index }: { row: StepperRowModel; index: number }) {
  switch (row.state) {
    case "skipped":
      return <Minus />;
    case "active":
      return <Spinner />;
    case "done":
      return <Check />;
    case "error":
      return <ErrorOctagon />;
    default:
      return <span className="sw-step__num">{`0${index + 1}`}</span>;
  }
}

/**
 * Stepper Aprobar → Firmar → Confirmar (R9). El texto para lectores de pantalla de cada
 * paso va en una región aria-live siempre montada en el panel, no acá adentro: así se
 * anuncia también el primer paso, aunque el stepper recién aparezca.
 */
export function Stepper({ model }: { model: StepperModel }) {
  const { progress } = model;
  return (
    <div role="group" aria-labelledby="steps-label" className="sw-stepper">
      <p id="steps-label" className="sw-stepper__label sw-micro">
        <span className="sw-fg">{model.chainName}</span>
        {" · "}
        {progress.kind === "step" ? (
          <>
            paso <span aria-hidden="true">{progress.n}/3</span>
            <span className="sw-sr">{`${progress.n} de 3`}</span>
          </>
        ) : progress.kind === "confirmed" ? (
          "confirmado"
        ) : (
          "detenido"
        )}
      </p>
      <div className="sw-stepper__bars" aria-hidden="true">
        {model.rows.map((row) => (
          <span key={row.key} className="sw-stepper__bar" data-state={row.state} />
        ))}
      </div>
      <ol className="sw-stepper__list">
        {model.rows.map((row, index) => (
          <li key={row.key} className="sw-step" data-state={row.state} aria-current={row.state === "active" ? "step" : undefined}>
            <span className="sw-step__marker" data-state={row.state} aria-hidden="true">
              <Marker row={row} index={index} />
            </span>
            <div>
              <p className="sw-step__title">
                {row.title}
                <span className="sw-sr">{SR_SUFFIX[row.state]}</span>
              </p>
              {row.sub && (
                <p className="sw-step__sub">
                  {row.sub.text}
                  {row.sub.hash && <span className="sw-step__hash">{row.sub.hash}</span>}
                </p>
              )}
              {row.extra.map((line) => (
                <p key={line} className="sw-step__extra">
                  {line}
                </p>
              ))}
              {row.status !== undefined && (
                <p className="sw-step__extra sw-micro">
                  Código HTTP · <span className="sw-fg">{row.status}</span>
                </p>
              )}
              {row.link && (
                <p className="sw-step__linkp">
                  <a className="sw-step__link" href={row.link.href} target="_blank" rel="noopener noreferrer">
                    {row.link.label}
                    <ArrowUpRight size={14} />
                    <span className="sw-sr"> (se abre en otra pestaña)</span>
                  </a>
                </p>
              )}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
