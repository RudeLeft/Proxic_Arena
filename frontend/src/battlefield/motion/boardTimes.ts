// The table's own times.

import { T } from "../look/lookValues";
import { paced } from "./motion";

/** A fizzled spell's beam reaches a target still there (0079's beam, about). */
export const FIZZLE_WARD_MS = paced(T[350]);
/** A phased-out permanent turning solid again as it phases in. */
export const PHASE_IN_MS = paced(T[500]);

/** The sources' gold pulse (the canvas's 0.7 s). */
export const PULSE_MS = paced(T[700]);

/** The day/night wash: up 0.45 s, held 0.25 s, down 0.55 s (the canvas's C). */
export const WASH_MS = paced(T[1250]);

/** A split-second spell's ring lifts over this long as it resolves (the canvas's). */
export const SPLIT_LIFT_MS = paced(T[250]);

/** A card a spell killed leaves once its crack has landed. */
export const SPELL_HIT_MS = paced(T[150]);
/** Effects of one board run well inside this: no time has passed between them. */
export const SAME_BOARD_MS = 16; // not paced: a limit, one frame of the browser

/**
 * A library shuffled after a card came out of it (Rampant
 * Growth's Forest): the riffle starts this long after, once the card has
 * landed (the canvas's 0.85 s from the card setting off).
 */
export const SHUFFLE_AFTER_MS = paced(T[850]);

/** A safety net: a chain line still there this long after it began is removed. */
export const TETHERS_GONE_MS = 30_000; // not paced: a limit

/** How long a line takes to fade out when it goes (battlefield.css bf-line-out). */
export const LINE_OUT_MS = paced(T[160]);

/** How long a resolving stack card glows, its spark travelling, before it leaves. */
export const RESOLVE_MS = paced(T[380]);

/**
 * A trigger or ability rises out of its card to the
 * stack in this long (the canvas's 520 ms); a stack card that has no card
 * to rise from slides in (`bf-stack-in`, 260 ms). Its arrows wait for it.
 */
export const RISE_MS = paced(T[520]);
/**
 * A trigger of a card in a graveyard or exile tile lifts
 * off it this long after the card has risen there to be shown (the canvas:
 * shown from 1.5 s, the lift at 2.1 s; 0074's hold is 0.6 s).
 */
export const SHOW_LIFT_AT = paced(T[400]);
/** A cascade trigger rises out of its spell's middle from this size (of a table card). */
export const CASCADE_FROM = 0.42;
/**
 * A cascade trigger waits, unseen, at most this long for
 * its spell to land. Longer than the longest stack rest a board
 * may say (an unanswered spell's ARRIVE_SPELL_MS + REST_MS, 3400 + 2500 ms
 * since Amendment 2), with room for a slow board, so a safety limit never
 * cuts a rest short. 6500, was 6000 (100 ms over 5900 was too close).
 */
export const SPELL_WAIT_MS = 6500; // not paced: a limit
export const STACK_IN_MS = paced(T[260]);
/**
 * A cast card that has just landed: its stack card fades in over the
 * flight's last moment, and counts as arrived this long after (spec 0105
 * counts it in the worker's ARRIVE_SPELL_MS).
 */
export const LANDED_FADE_MS = paced(T[176]);
/**
 * (canvas feedback-1119 "Q2") the resting ring: 54 px on the
 * canvas's 293 x 410 stack card; as fractions of the card. Its
 * centre 40 px in from the right edge and 40 px up from the bottom (the
 * canvas had 36 and 29): its dark edge (3 px on the card, scaled with it,
 * about 9 px at the canvas's size) ran past the card's bottom and over its
 * rounded corner. Now ring and edge sit inside the card's corner.
 */
export const REST_RING = 54 / 293;
export const REST_RING_X = (293 - 40) / 293;
export const REST_RING_Y = (410 - 40) / 410;
/**
 * After a pause a resting spell rests again for this long
 * (the worker's StackRests.REST_MS: the card is on the stack already, so no
 * arrival allowance), or its own shorter rest in a run (StackRests#again).
 */
export const REST_AGAIN_MS = T[2500]; // not paced: the game's own wait
export const NOT_PAUSED = { held: false, epoch: 0 };
