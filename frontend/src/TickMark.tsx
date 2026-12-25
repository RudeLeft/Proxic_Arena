/** A tick box's picture in a menu: gold with a tick when [on]. */
export function TickMark({ on }: { on: boolean }) {
  return (
    <i className={`pa-db-tick${on ? " pa-db-tick-on" : ""}`}>
      {on && (
        <svg width="16" height="16" viewBox="0 0 16 16">
          <path d="M3.5 8.5l3 3 6-7" />
        </svg>
      )}
    </i>
  );
}
