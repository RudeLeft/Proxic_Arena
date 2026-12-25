// Spec 0288 -- the small signs neither of the app's two faces has a letter
// for, drawn as lines in the words' own colour and size (1em), so they are the
// same on every computer. A sign Inter has (a tick, an arrow, a diamond, a
// times) stays a letter.

const SIGNS = {
  down: "M6 9.5l6 6 6-6",
  up: "M6 14.5l6-6 6 6",
  right: "M9.5 6l6 6-6 6",
  swap: "M5 9h13l-3.5-3.5M19 15H6l3.5 3.5",
  more: "M6 12h.01M12 12h.01M18 12h.01",
  arrive: "M12 4v12m-5-5l5 5 5-5M6 20h12",
  mail: "M4 6h16v12H4zM4 7l8 6 8-6",
  edit: "M5 19l1-4L16.5 4.5l3 3L9 18l-4 1z",
  bin: "M5 7h14M10 7V4.5h4V7M7 7l1 12.5h8L17 7",
  speaker: "M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4 4 0 010 6M18 6.5a8 8 0 010 11",
  toCorner: "M5 5h14v14H5zM15 15L9 9m0 5V9h5",
  fromCorner: "M5 5h14v14H5zM9 9l6 6m0-5v5h-5",
  windows: "M9 9h11v11H9zM15 9V4H4v11h5",
} as const;

export type SignName = keyof typeof SIGNS;

export function Sign({ of }: { of: SignName }) {
  return (
    <svg
      className={`pa-sign pa-sign-${of}`}
      viewBox="0 0 24 24"
      width="1em"
      height="1em"
      fill="none"
      stroke="currentColor"
      strokeWidth={of === "more" ? 3.5 : 2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={SIGNS[of]} />
    </svg>
  );
}
