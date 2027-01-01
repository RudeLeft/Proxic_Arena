// The owner's choice: the close-up's fixed sections, one item per line: Power and toughness,
// Printed abilities, Given abilities, Changed, Counters,
// Attached, Paired, Sigils on this card, and Owner. The words are closeUpLines'; this only draws them.

import type { StickerFacts } from "../../cards/cardStates";
import type { Snapshot, SnapshotCard } from "../../match/board";
import {
  cardSigils,
  changedLines,
  counterLines,
  givenAbilities,
  linkLines,
  ownerLine,
  printedAbilities,
  ptRows,
  type LinkLine,
} from "./closeUpLines";
import { SIGILS } from "../sigils/sigils";
import { ManaText } from "./ManaCost";
import { SaidWords } from "../sigils/SigilParts";
import { SigilTile } from "../sigils/SigilTile";
import { Titled } from "../windows/Titled";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="gs-cu-section">
      <h3 className="gs-cu-title">
        <Titled>{title}</Titled>
      </h3>
      {children}
    </section>
  );
}

function Link({ line, artUrl }: { line: LinkLine; artUrl: (art: string) => string }) {
  return (
    <li className="gs-cu-link" data-link={line.key}>
      {line.art ? (
        <img className="gs-cu-thumb" src={artUrl(line.art)} alt="" />
      ) : (
        <span className="gs-cu-thumb gs-cu-nothumb" />
      )}
      <span>
        <b>{line.name}</b>
        {line.gives && (
          <span className="gs-cu-gives">
            {" "}
            <ManaText text={line.gives} />
          </span>
        )}
      </span>
    </li>
  );
}

/**
 * (all) one sticker's close-up line: the sticker
 * itself (its word, size or ability, drawn as a little sticker), its kind,
 * its ticket cost, and the sheet it came from.
 */
function stickerLine(st: StickerFacts) {
  const face =
    st.kind === "name"
      ? (st.word ?? "")
      : st.kind === "pt"
        ? `${st.power ?? "?"}/${st.toughness ?? "?"}`
        : st.kind === "ability"
          ? (st.text ?? "").replace(/[.\s]+$/, "")
          : "art";
  // An art sticker's face is its kind: never "art art sticker".
  const kind = st.kind === "pt" ? "size" : st.kind === "art" ? "" : st.kind;
  const cost = st.tickets ? `, ${st.tickets} ${st.tickets === 1 ? "ticket" : "tickets"}` : "";
  return (
    <>
      <span className="bf-name-sticker gs-cu-sticker">
        <ManaText text={face} />
      </span>{" "}
      {kind && `${kind} `}sticker
      {cost}
      {st.sheet ? <span className="gs-cu-sheet"> · {st.sheet}</span> : null}
    </>
  );
}

export function CloseUpSections({
  card,
  board,
  mySeat,
  artUrl,
}: {
  card: SnapshotCard;
  board: Snapshot;
  mySeat: number;
  artUrl: (art: string) => string;
}) {
  const onTable = board.battlefield.some((c) => c.id === card.id);
  const rows = ptRows(card, board);
  const printed = printedAbilities(card);
  const given = onTable ? givenAbilities(card, board) : [];
  const counters = counterLines(card);
  // The owner's choice: a text change, what it says now and how long.
  const changed = onTable ? changedLines(card) : [];
  const links = onTable ? linkLines(card, board) : { attached: [], on: null, paired: null };
  const sigils = onTable ? cardSigils(card, board, mySeat) : [];
  // The owner's choice: its stickers, and the name it was printed with.
  const stickers = card.states?.stickers ?? [];
  return (
    <div className="gs-cu" data-closeup-sections="">
      {card.printedName && card.printedName !== card.name && (
        <p className="gs-cu-printed" data-printed-name="">
          Printed name: {card.printedName}
        </p>
      )}
      {rows && (
        <Section title="Power and toughness">
          <table className="gs-cu-pt">
            <tbody>
              {rows.map((row, i) => (
                <tr key={`${row.label}:${i}`} data-row={row.kind ?? "part"}>
                  <td>{row.label}</td>
                  <td className="gs-cu-num">{row.value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      )}
      {(printed.length > 0 || card.lostAbilities) && (
        <Section title="Printed abilities">
          <ul className="gs-cu-list">
            {card.lostAbilities && <li>It has lost all its abilities</li>}
            {printed.map((words) => (
              <li key={words}>
                <ManaText text={words} />
              </li>
            ))}
          </ul>
        </Section>
      )}
      {given.length > 0 && (
        <Section title="Given abilities">
          <ul className="gs-cu-list">
            {given.map((g) => (
              <li key={g.words} data-given-line="">
                <b>
                  <ManaText text={g.words} />
                </b>{" "}
                {g.from}
              </li>
            ))}
          </ul>
        </Section>
      )}
      {changed.length > 0 && (
        <Section title="Changed">
          <ul className="gs-cu-list">
            {changed.map((words) => (
              <li key={words} className="gs-cu-changed" data-changed-line="">
                <ManaText text={words} />
              </li>
            ))}
          </ul>
        </Section>
      )}
      {stickers.length > 0 && (
        <Section title="Stickers">
          <ul className="gs-cu-list">
            {stickers.map((st, i) => (
              <li key={i} data-sticker-line="">
                {stickerLine(st)}
              </li>
            ))}
          </ul>
        </Section>
      )}
      {counters.length > 0 && (
        <Section title="Counters">
          <ul className="gs-cu-list">
            {counters.map((words) => (
              <li key={words}>
                <ManaText text={words} />
              </li>
            ))}
          </ul>
        </Section>
      )}
      {(links.attached.length > 0 || links.on) && (
        <Section title="Attached">
          <ul className="gs-cu-list">
            {links.on && <Link line={links.on} artUrl={artUrl} />}
            {links.attached.map((line) => (
              <Link key={line.key} line={line} artUrl={artUrl} />
            ))}
          </ul>
        </Section>
      )}
      {links.paired && (
        <Section title="Paired">
          <ul className="gs-cu-list">
            <Link line={links.paired} artUrl={artUrl} />
          </ul>
        </Section>
      )}
      {sigils.length > 0 && (
        <Section title="Sigils on this card">
          <ul className="gs-cu-list">
            {sigils.map((mark) => (
              <li key={mark.key} className="gs-cu-sigil" data-sigil-key={mark.key}>
                {/* The owner's choice: the full tile, 40 px, rimmed by its group. */}
                <span
                  className={`gs-cu-sigil-pic bf-rim-${SIGILS[mark.sigil].rim}`}
                  data-rim={SIGILS[mark.sigil].rim}
                  data-sigil={mark.sigil}
                >
                  <SigilTile
                    mode="full"
                    id={mark.sigil}
                    colours={mark.colours}
                    letter={mark.letter}
                    holds={mark.holds}
                  />
                </span>
                <span>
                  <b>
                    <SaidWords text={mark.words} theirs={mark.theirs} />.
                  </b>{" "}
                  <SaidWords text={mark.meaning} theirs={mark.theirs} />
                  {mark.given && (
                    <span className="gs-cu-gives">
                      {" "}
                      <ManaText text={mark.given.line} />
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}
      {onTable && (
        <Section title="Owner">
          <p className="gs-cu-owner">{ownerLine(card, board, mySeat)}</p>
        </Section>
      )}
    </div>
  );
}
