// Which window asks the game's question, and where it stands.

import type { Decision } from "../../match/decision";
import type { Question } from "../board/interaction";
import type { Snapshot } from "../../match/board";
import type { Box, Geometry } from "../board/layoutTypes";
import { type PointAsk, stackKeep, type Subject, windowAsk } from "../casting/pointing";
import type { MatchState } from "../../match/state";
import type { PictureSize } from "../../ui/pictureSizes";
import type { Dispatch, JSX, RefObject, SetStateAction } from "react";
import type { Dealing } from "../casting/dealing";
import { type PlanStep, trayOf } from "../casting/cardPlans";
import { type Copies, copiesOf, isCopyTarget, PASS_ANSWER, yesNo } from "./triggers";
import { doneOption, onTheTable, targetTray, type TargetTray } from "../casting/choosing";
import type { Anchor } from "./GameWindow";
import { passWordFor } from "../casting/combatWords";
import { NameWindow } from "./NameWindow";
import { ChoiceWindow, ListTray } from "./ChoiceWindow";
import { DISCARD_KIND } from "../casting/discard";
import { OPENING_KINDS } from "./OpeningHand";
import {
  CrankWindow,
  DICE_KINDS,
  DiceWindow,
  DungeonWindow,
  ModesWindow,
  SectorWindow,
  SprocketWindow,
} from "./DiceWindows";
import { StickerNameWindow, StickerWindow } from "./StickerWindows";
import { DealWindow } from "./DealWindow";
import { nameOf } from "../plate/seats";
import { HiddenZoneTray, OrderCardsTray, PilesTray, RowsTray, SplitTray } from "./CardTrays";
import { NUMBER_KINDS } from "./questionWords";
import { NumberWindow } from "./NumberWindow";
import { ConfirmWindow, CopyTargetWindow, OrderTray } from "./TriggerWindows";
import { LookingWindow } from "./LookingWindow";
import { TableQuestionWindow } from "./TableQuestionWindow";

/** The window for the question being asked, if it needs one. */
export function questionWindowAt({
  decision,
  question,
  board,
  answeredForYou,
  risen,
  castingId,
  questionSubject,
  geometry,
  questionAsk,
  busy,
  game,
  windowHeading,
  listOpen,
  artUrl,
  answer,
  actingAs,
  setInspecting,
  search,
  naming,
  setListOpen,
  lightCards,
  setModeQueue,
  dealing,
  atRef,
  dealKey,
  dealClicks,
  castingAt,
  theirHand,
  setDealt,
  dealDone,
  refusedWhilePaused,
  setPlan,
  setCopies,
  copies,
  eachCopy,
  setEachCopy,
  setOrderQueue,
  noWindow,
  targetCards,
}: {
  decision: Decision | null;
  question: Question | null;
  board: Snapshot | null;
  answeredForYou: boolean;
  risen: string | null;
  castingId: string | null;
  questionSubject: (geometry: Geometry) => Subject | null;
  geometry: Geometry;
  questionAsk: (geometry: Geometry) => PointAsk;
  busy: boolean;
  game: MatchState;
  windowHeading: string | null;
  listOpen: boolean;
  artUrl: (sha: string) => string;
  answer: (actionId: string | null) => boolean;
  actingAs: (
    actingSeat: number | null,
    size?: PictureSize,
  ) => { name: string; face: JSX.Element } | null;
  setInspecting: Dispatch<SetStateAction<string | null>>;
  search: (query: string) => void;
  naming: string | null;
  setListOpen: (next: SetStateAction<boolean>) => void;
  lightCards: (ids: readonly string[]) => void;
  setModeQueue: Dispatch<SetStateAction<string[] | null>>;
  dealing: Dealing | null;
  atRef: RefObject<((objectId: string) => Box | null) | null>;
  dealKey: string;
  dealClicks: string[];
  castingAt: (geometry: Geometry) => Box | null;
  theirHand: () => Box[];
  setDealt: Dispatch<SetStateAction<{ key: string; clicks: string[] }>>;
  dealDone: () => void;
  refusedWhilePaused: () => boolean;
  setPlan: Dispatch<SetStateAction<PlanStep[]>>;
  setCopies: Dispatch<SetStateAction<Copies | null>>;
  copies: Copies | null;
  eachCopy: boolean;
  setEachCopy: (next: SetStateAction<boolean>) => void;
  setOrderQueue: Dispatch<SetStateAction<string[]>>;
  noWindow: boolean;
  targetCards: RefObject<TargetTray>;
}) {
  if (!decision || !question || !board || answeredForYou) return null;
  if (risen !== castingId && questionSubject(geometry)?.id === "casting") return null;
  // The owner's choice: ONE anchor for every pointing window: the
  // card the question is about (the resolving stack card, the card the
  // game names -- in the hand or on the battlefield, a trigger's source
  // included -- or the casting card), and what the window keeps clear.
  const anchor: Anchor = questionAsk(geometry);
  const common = {
    decision,
    question,
    board,
    geometry,
    anchor,
    busy,
    notice: game.notice,
    heading: windowHeading ?? "",
    passWord: passWordFor(decision, question, listOpen),
    artUrl,
    onAnswer: answer,
    // The earlier sacrifices' medallions, as the reports draw them.
    whoOf: actingAs,
    // The owner's choice: the window's small picture opens the close-up.
    onInspect: setInspecting,
  };
  // Naming a card, beside the card asking.
  // (F-WIN-05) also with no name layout from the game, list or no list.
  if (decision.searchable && (decision.kind === "chooseCardName" || !decision.arrange?.name)) {
    return <NameWindow key={decision.decisionId} {...common} onSearch={search} naming={naming} />;
  }
  if (listOpen && !decision.searchable) {
    return <ListTray key={decision.decisionId} {...common} onClose={() => setListOpen(false)} />;
  }
  // The discard is the act button and the hand.
  if (decision.kind === DISCARD_KIND) return null;
  // The opening is its own window (openingWindow, above).
  if (OPENING_KINDS.has(decision.kind)) return null;
  // Dice, sectors, sprockets, cranking.
  if (DICE_KINDS.has(decision.kind) && decision.arrange?.dice) {
    return <DiceWindow key={decision.decisionId} {...common} />;
  }
  if (decision.kind === "chooseSector") {
    return <SectorWindow key={decision.decisionId} {...common} onLight={lightCards} />;
  }
  if (decision.kind === "chooseSprocket") {
    return <SprocketWindow key={decision.decisionId} {...common} onLight={lightCards} />;
  }
  // The owner's choice (Q1 A / Q2 A): the sticker sheets; a name's new place.
  if (decision.kind === "chooseSticker" && decision.arrange?.stickers) {
    return <StickerWindow key={decision.decisionId} {...common} />;
  }
  if (decision.kind === "chooseStickerNamePosition") {
    return <StickerNameWindow key={decision.decisionId} {...common} />;
  }
  // Several modes: tick them, then Done.
  // "Choose one" stays one click (the general window).
  const modes = decision.arrange?.modes;
  if (
    decision.kind === "chooseModeForAbility" &&
    modes &&
    (modes.num > 1 || modes.budget != null)
  ) {
    return (
      <ModesWindow
        key={decision.decisionId}
        {...common}
        onDone={(labels) => {
          // None of "any number": no more, at once.
          if (labels.length === 0) {
            answer(null);
            return;
          }
          const [first, ...rest] = labels;
          const now = decision.options.find((o) => o.label === first);
          if (now && answer(now.actionId)) setModeQueue(rest);
        }}
      />
    );
  }
  // Which dungeon: each with its rooms.
  if (decision.kind === "chooseSingleCardFace" && decision.arrange?.dungeons) {
    return <DungeonWindow key={decision.decisionId} {...common} />;
  }
  if (decision.kind === "chooseContraptionsToCrank") {
    return <CrankWindow key={decision.decisionId} {...common} />;
  }
  // The owner's choice: damage dealt by clicking: the window points
  // at the attacker (combat) or the spell (divided), the points are gems.
  if (dealing) {
    const at = atRef.current;
    const attackerBox = dealing.attacker && at ? at(dealing.attacker) : null;
    return (
      <DealWindow
        key={dealKey}
        dealing={dealing}
        clicks={dealClicks}
        from={
          dealing.attacker
            ? nameOf(board, dealing.attacker)
            : (decision.about?.name ?? "Divide as you choose")
        }
        anchor={
          attackerBox
            ? windowAsk({
                subject: { id: dealing.attacker!, box: attackerBox, inHand: false },
                question,
                board,
                geometry,
                at,
                casting: castingAt(geometry),
                extra: theirHand(),
                // Clear of every card of the fight.
                clear: [
                  ...dealing.targets.map((t) => t.id),
                  ...board.battlefield.filter((c) => c.attacking || c.blocking).map((c) => c.id),
                ],
              })
            : anchor
        }
        geometry={geometry}
        busy={busy}
        onStartOver={() => setDealt({ key: dealKey, clicks: [] })}
        onDone={dealDone}
      />
    );
  }
  // The card trays (CardTrays.tsx: W-07 to W-10).
  const tray = trayOf(decision);
  if (tray) {
    const trayProps = {
      decision,
      board,
      geometry,
      busy,
      artUrl,
      onAnswer: answer,
      onPlan: (steps: PlanStep[]) => {
        if (!refusedWhilePaused()) setPlan(steps);
      },
      // The resolving stack card, and the stack's left edge with its badges.
      beside: (() => {
        const subject = questionSubject(geometry);
        if (!subject?.id.startsWith("stack:")) return null;
        const spots = board.stack
          .map((s) => atRef.current?.(s.id) ?? null)
          .filter((b): b is Box => b !== null);
        const left = Math.min(subject.box.x, ...stackKeep(spots, geometry).map((r) => r.x));
        return { card: subject.box, left };
      })(),
    };
    if (tray === "order") return <OrderCardsTray key={decision.decisionId} {...trayProps} />;
    if (tray === "rows") return <RowsTray key={decision.decisionId} {...trayProps} />;
    if (tray === "hidden") return <HiddenZoneTray key={decision.decisionId} {...trayProps} />;
    if (tray === "split") return <SplitTray key={decision.decisionId} {...trayProps} />;
    return <PilesTray key={decision.decisionId} {...trayProps} />;
  }
  // One number, on the dial.
  if (NUMBER_KINDS.has(decision.kind) && decision.arrange?.number) {
    return <NumberWindow key={decision.decisionId} {...common} />;
  }
  if (yesNo(decision)) {
    return (
      <ConfirmWindow
        key={decision.decisionId}
        decision={decision}
        board={board}
        anchor={anchor}
        geometry={geometry}
        busy={busy}
        artUrl={artUrl}
        onInspect={setInspecting}
        onAnswer={(id) => answer(id === PASS_ANSWER ? null : id)}
        alone={copies?.alone === true ? copies.on! : []}
        onEach={(on) =>
          setCopies({
            name: decision.about?.name ?? "",
            target: null,
            yesLeft: 0,
            noLeft: 0,
            on,
            alone: true,
          })
        }
        onYesToAll={(count, actionId) => {
          if (!answer(actionId === PASS_ANSWER ? null : actionId)) return;
          setCopies((previous) => ({
            name: decision.about?.name ?? "",
            target: previous?.target ?? null,
            yesLeft: count - 1,
            noLeft: 0,
            on: copiesOf(board.stack, decision.about?.name ?? "").map((s) => s.id),
          }));
        }}
        onSkipAll={(count, actionId) => {
          if (!answer(actionId === PASS_ANSWER ? null : actionId)) return;
          setCopies((previous) => ({
            name: decision.about?.name ?? "",
            target: previous?.target ?? null,
            yesLeft: 0,
            noLeft: count - 1,
            on: copiesOf(board.stack, decision.about?.name ?? "").map((s) => s.id),
          }));
        }}
      />
    );
  }
  if (isCopyTarget(decision)) {
    return (
      <CopyTargetWindow
        key={decision.decisionId}
        decision={decision}
        board={board}
        anchor={anchor}
        geometry={geometry}
        busy={busy}
        each={eachCopy}
        artUrl={artUrl}
        onEach={() => setEachCopy(true)}
        onAnswer={answer}
        onDeclineAll={answer}
        onDone={answer}
        onInspect={setInspecting}
      />
    );
  }
  if (decision.kind === "orderSimultaneousAbilities") {
    return (
      <OrderTray
        key={decision.decisionId}
        decision={decision}
        board={board}
        geometry={geometry}
        busy={busy}
        artUrl={artUrl}
        onDone={(order) => {
          if (answer(order[0]!.actionId)) setOrderQueue(order.slice(1).map((o) => o.label ?? ""));
        }}
      />
    );
  }
  // (F-WIN-05) no window: your move with nothing to say, and combat.
  if (noWindow) return null;
  // (F-WIN-05) cards you are looking at with no tray of their
  // own: the standard tray, the cards as cards.
  if (decision.looking.length > 0) {
    return <LookingWindow key={decision.decisionId} {...common} />;
  }
  // (F-WIN-05) your move with a refusal to show: the standard
  // bubble says it (WindowFacts), beside the card asking.
  if (question.context === "priority" && question.listed.length === 0) {
    return <TableQuestionWindow key={decision.decisionId} {...common} />;
  }
  // Targets in a graveyard: their cards stay put, pick after pick.
  targetCards.current = targetTray(targetCards.current, decision, question, board);
  if (targetCards.current.cards.length > 0) {
    return <ChoiceWindow key={decision.decisionId} {...common} tray={targetCards.current} />;
  }
  // Everything asked is on the table (a target, a land to tap): a
  // bubble asking, the table is the answer.
  if (onTheTable(question)) {
    return <TableQuestionWindow key={decision.decisionId} {...common} />;
  }
  // The owner's choice: the count reached, waiting for Done: the same
  // window as the picks before it, while they are on the table (targets, and
  // cards picked on the battlefield); a tray's picks keep their tray.
  if (
    doneOption(decision) &&
    question.listed.length === 0 &&
    (decision.kind === "chooseTargetsFor" ||
      (decision.picking?.picked ?? []).every((p) =>
        board.battlefield.some((c) => c.id === p.objectId),
      ))
  ) {
    return <TableQuestionWindow key={decision.decisionId} {...common} />;
  }
  return <ChoiceWindow key={decision.decisionId} {...common} />;
}
