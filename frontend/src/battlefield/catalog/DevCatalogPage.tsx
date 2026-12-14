// /dev/catalog -- spec 0198 (Phase 12 Decisions 66 and 68, Canvas 22): the
// component catalog. Every on-screen piece of the battlefield, drawn by the
// game's own components fed made-up cards, one long page with the ten
// families' index pinned on the left. Each family and entry has its own
// address (#sigils, #target-pointer). The top bar draws everything at a
// screen size (1920 / 2560 / 3840, at its real scale), from either seat,
// with the game's reduced motion on or off, and finds a piece by its name,
// word or file. Each entry's "meets its standard" box is its row in the
// compliance matrix (matrix.ts), never typed here.
//
// Not a game and linked from nowhere, signed-in only, and labelled so on
// screen, like /dev/board and /dev/bench. Entries draw only once scrolled
// near (`?all=1` draws every one at once, for a full-page picture).
//
//   ?size=1920|2560|3840  ?seat=yours|theirs  ?reduced=1  ?all=1  ?find=text

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router";
// The game screen runs inside the Shell, which loads these two (hidden
// spoken text, the page tokens); the catalog loads what the game has.
import "../../shell/base.css";
import "../../shell/app.css";
import "../battlefield.css";
import "../game.css";
import "./catalog.css";
import { FAMILIES, Drawn, type EntryDef, type FamilyDef } from "./entries";
import { ENTRY_ROWS, FAMILY_ROWS, MATRIX_DOC, type MatrixRow } from "./matrix";
import { CtxContext, DrawGuard, SIZES, ctxOf, type ScreenSize } from "./stage";
import { setReducedMotion } from "./reducedSwitch";

const sizeOf = (raw: string | null): ScreenSize =>
  raw === "2560" ? 2560 : raw === "3840" ? 3840 : 1920;

/** Draw [children] once its box is near the screen (or at once with no observer, or `all`). */
function WhenNear({ all, children }: { all: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [near, setNear] = useState(all || typeof IntersectionObserver === "undefined");
  useEffect(() => {
    if (near || !ref.current) return undefined;
    const watch = new IntersectionObserver(
      (seen) => {
        if (seen.some((s) => s.isIntersecting)) {
          setNear(true);
          watch.disconnect();
        }
      },
      { rootMargin: "800px 0px" },
    );
    watch.observe(ref.current);
    return () => watch.disconnect();
  }, [near]);
  return (
    <div ref={ref} className="ct-near" data-drawn={near ? "true" : "false"}>
      {near ? children : <div className="ct-waiting" aria-hidden="true" />}
    </div>
  );
}

function Chips({ row }: { row: MatrixRow | undefined }) {
  if (!row) return <span className="ct-chip ct-chip-missing">no matrix row</span>;
  return (
    <span className="ct-chips">
      {row.standard && <span className="ct-chip ct-chip-std">{row.standard}</span>}
      {row.decisions && <span className="ct-chip">{row.decisions}</span>}
      {row.spec && <span className="ct-chip ct-chip-spec">{row.spec}</span>}
    </span>
  );
}

function MeetsBox({ row, of }: { row: MatrixRow | undefined; of: string }) {
  if (!row)
    return (
      <aside className="ct-meets ct-meets-missing" data-meets="missing">
        No row in the matrix
      </aside>
    );
  return (
    <aside
      className={`ct-meets${row.meets === "yes" ? " ct-meets-yes" : " ct-meets-no"}`}
      data-meets={row.meets}
    >
      <b className="ct-meets-head">Meets its standard</b>
      <span className="ct-meets-said">{row.meets === "yes" ? "✓ Yes" : "✗ Not yet"}</span>
      <span className="ct-meets-date">checked {row.checked}</span>
      {row.tests.length > 0 && (
        <>
          <b className="ct-meets-head">Tests</b>
          <ul>
            {row.tests.map((t) => (
              <li key={t}>
                <code>{t.replace(/^frontend\/(?:src\/battlefield\/|e2e\/)?/, "")}</code>
              </li>
            ))}
          </ul>
        </>
      )}
      {row.note && <p className="ct-meets-note">{row.note}</p>}
      <span className="ct-meets-row">
        Matrix: <code>{of}</code>
      </span>
    </aside>
  );
}

function Entry({ entry, all, theirs }: { entry: EntryDef; all: boolean; theirs: boolean }) {
  const row = ENTRY_ROWS.get(entry.id);
  return (
    <article
      id={entry.id}
      className={`ct-entry${row?.meets === "yes" ? "" : " ct-entry-notyet"}`}
      data-entry={entry.id}
    >
      <div className="ct-entry-live">
        <span className="ct-live">live</span>
        <WhenNear all={all}>
          <DrawGuard id={entry.id}>
            <Drawn draw={entry.draw} />
          </DrawGuard>
        </WhenNear>
      </div>
      <div className="ct-entry-facts">
        <h3>
          <a href={`#${entry.id}`}>{entry.name}</a>
        </h3>
        <Chips row={row} />
        <p className="ct-what">{entry.what}</p>
        {entry.states && entry.states.length > 0 && (
          <div className="ct-states">
            {entry.states.map((s) => (
              <figure key={s.label} className="ct-state">
                <WhenNear all={all}>
                  <DrawGuard id={`${entry.id}:${s.label}`}>
                    <Drawn draw={s.draw} />
                  </DrawGuard>
                </WhenNear>
                <figcaption>{s.label}</figcaption>
              </figure>
            ))}
          </div>
        )}
        {entry.same && (
          <p className="ct-same">
            The same for both players{theirs ? " (the seat switch changes nothing)" : ""}.
          </p>
        )}
        <p className="ct-src">
          Drawn by <code>{entry.file}</code> <code>{entry.component}</code> · example{" "}
          <code>{entry.example}</code>
        </p>
      </div>
      <MeetsBox row={row} of={`${MATRIX_DOC}#${entry.id}`} />
    </article>
  );
}

function matches(entry: EntryDef, find: string): boolean {
  if (!find) return true;
  const hay =
    `${entry.id} ${entry.name} ${entry.what} ${entry.file} ${entry.component} ${entry.example}`.toLowerCase();
  return find
    .toLowerCase()
    .split(/\s+/)
    .every((w) => hay.includes(w));
}

function Family({
  fam,
  all,
  find,
  theirs,
}: {
  fam: FamilyDef;
  all: boolean;
  find: string;
  theirs: boolean;
}) {
  const row = FAMILY_ROWS.get(fam.fid);
  const shown = fam.entries.filter((e) => matches(e, find));
  if (find && shown.length === 0) return null;
  const yes = fam.entries.filter((e) => ENTRY_ROWS.get(e.id)?.meets === "yes").length;
  return (
    <section id={fam.fid} className="ct-family" data-family={fam.fid}>
      <header className="ct-family-head">
        <h2>{fam.name}</h2>
        <Chips row={row} />
        <span className="ct-family-count">
          {fam.entries.length} entries · {yes} meet their standard ·{" "}
          <a href={`#${fam.fid}`}>matrix row</a>{" "}
          <code>
            {MATRIX_DOC}#{fam.fid}
          </code>
        </span>
        <p>{fam.blurb}</p>
      </header>
      {shown.map((e) => (
        <Entry key={e.id} entry={e} all={all} theirs={theirs} />
      ))}
    </section>
  );
}

/** The family the page is in now: the last family header above the top bar's foot. */
function useCurrentFamily(): string {
  const [now, setNow] = useState<string>(FAMILIES[0]!.fid);
  useEffect(() => {
    const look = () => {
      let at = FAMILIES[0]!.fid;
      for (const f of FAMILIES) {
        const el = document.getElementById(f.fid);
        if (el && el.getBoundingClientRect().top < 140) at = f.fid;
      }
      setNow(at);
    };
    window.addEventListener("scroll", look, { passive: true });
    look();
    return () => window.removeEventListener("scroll", look);
  }, []);
  return now;
}

export default function DevCatalogPage() {
  const [params, setParams] = useSearchParams();
  const size = sizeOf(params.get("size"));
  const theirs = params.get("seat") === "theirs";
  const reduced = params.get("reduced") === "1";
  const all = params.get("all") === "1";
  const [find, setFind] = useState(params.get("find") ?? "");
  const ctx = useMemo(() => ctxOf(size, theirs, reduced), [size, theirs, reduced]);
  const current = useCurrentFamily();
  const [build, setBuild] = useState<string>("");

  const set = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value === null) next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
  };

  // The game's reduced motion, for the whole page; put back on leaving.
  useLayoutEffect(() => {
    setReducedMotion(reduced);
    return () => setReducedMotion(false);
  }, [reduced]);

  useEffect(() => {
    void fetch("/api/version")
      .then((r) =>
        r.ok ? (r.json() as Promise<{ proxicVersion?: string; buildId?: string }>) : null,
      )
      .then((v) => v && setBuild(`${v.proxicVersion ?? "?"} · ${(v.buildId ?? "dev").slice(0, 8)}`))
      .catch(() => undefined);
  }, []);

  // An address with a #piece: jump there, and stay there while the pieces
  // above it draw and grow (each draws when near, so the page's height
  // changes after the first jump). The reader's own scroll ends the hold.
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (!id) return;
    let held = true;
    const land = () => {
      if (held) document.getElementById(id)?.scrollIntoView();
    };
    const release = () => {
      held = false;
    };
    land();
    const timer = window.setInterval(land, 150);
    const stop = window.setTimeout(() => {
      release();
      window.clearInterval(timer);
    }, 3000);
    window.addEventListener("wheel", release, { passive: true });
    window.addEventListener("keydown", release);
    window.addEventListener("pointerdown", release);
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(stop);
      window.removeEventListener("wheel", release);
      window.removeEventListener("keydown", release);
      window.removeEventListener("pointerdown", release);
    };
  }, []);

  const total = FAMILIES.reduce((n, f) => n + f.entries.length, 0);
  const drawKey = `${size}:${theirs}:${reduced}`;
  return (
    <div
      className="ct-page"
      data-size={size}
      data-seat={theirs ? "theirs" : "yours"}
      data-reduced={reduced}
    >
      <header className="ct-top">
        <div className="ct-title">
          <h1>Component catalog</h1>
          <span className="ct-label" role="note">
            Not a game · drawn by the game's own code
          </span>
        </div>
        <div className="ct-switch" role="group" aria-label="Size">
          <span>Size</span>
          {(Object.keys(SIZES).map(Number) as ScreenSize[]).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={s === size}
              onClick={() => set("size", s === 1920 ? null : String(s))}
            >
              {s}
            </button>
          ))}
        </div>
        <div className="ct-switch" role="group" aria-label="Seat">
          <span>Seat</span>
          <button type="button" aria-pressed={!theirs} onClick={() => set("seat", null)}>
            Yours
          </button>
          <button
            type="button"
            aria-pressed={theirs}
            className="ct-theirs"
            onClick={() => set("seat", "theirs")}
          >
            Theirs
          </button>
        </div>
        <label className="ct-switch ct-reduced">
          <input
            type="checkbox"
            checked={reduced}
            onChange={(e) => set("reduced", e.target.checked ? "1" : null)}
          />
          Reduced motion
        </label>
        <input
          className="ct-find"
          type="search"
          placeholder="Find a piece, word or file…"
          aria-label="Find a piece, word or file"
          value={find}
          onChange={(e) => setFind(e.target.value)}
        />
        <span className="ct-build" data-build={build || "unknown"}>
          {build || "build unknown"}
        </span>
      </header>
      <nav className="ct-index" aria-label="Families">
        <h2>Families</h2>
        <ol>
          {FAMILIES.map((f) => (
            <li key={f.fid} className={f.fid === current ? "ct-index-now" : undefined}>
              <a href={`#${f.fid}`}>
                {f.name} <span>{f.entries.length}</span>
              </a>
              {f.fid === current && (
                <ol className="ct-index-entries">
                  {f.entries.map((e) => (
                    <li key={e.id}>
                      <a href={`#${e.id}`}>{e.name}</a>
                    </li>
                  ))}
                </ol>
              )}
            </li>
          ))}
        </ol>
        <p className="ct-index-foot">
          {FAMILIES.length} families · {total} entries · matrix: <code>{MATRIX_DOC}</code>
        </p>
      </nav>
      <main className="ct-main" key={drawKey}>
        <CtxContext.Provider value={ctx}>
          {FAMILIES.map((f) => (
            <Family key={f.fid} fam={f} all={all} find={find} theirs={theirs} />
          ))}
        </CtxContext.Provider>
      </main>
    </div>
  );
}
