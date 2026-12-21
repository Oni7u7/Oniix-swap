/**
 * Rueda de texto (único lenguaje de hover del sitio): la etiqueta sale hacia arriba y su
 * copia entra desde abajo. El hover lo dispara el ancestro con clase .ox-rollhost.
 * La copia es un ::after con attr(data-text), así que el lector de pantalla lee una vez.
 */
export function RollText({ children }: { children: string }) {
  return (
    <span className="ox-roll">
      <span className="ox-roll__in" data-text={children}>
        {children}
      </span>
    </span>
  );
}
