// The trophy of each season place.

import trophyBronze from "../assets/trophies/trophy-bronze.webp";
import trophyGold from "../assets/trophies/trophy-gold.webp";
import trophyLast from "../assets/trophies/trophy-last.webp";
import trophySilver from "../assets/trophies/trophy-silver.webp";
import type { Rank } from "../lobby/lobbyView";

export const PLACES: { place: number; label: string; short: string; trophy: string; rank: Rank }[] =
  [
    { place: 1, label: "First Place", short: "First", trophy: trophyGold, rank: 1 },
    { place: 2, label: "Second Place", short: "Second", trophy: trophySilver, rank: 2 },
    { place: 3, label: "Third Place", short: "Third", trophy: trophyBronze, rank: 3 },
    { place: 4, label: "Last Place", short: "Last", trophy: trophyLast, rank: "last" },
  ];
