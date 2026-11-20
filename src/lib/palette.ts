/**
 * Canonical brand / market palette — the single source for colours that were
 * previously re-typed as hex literals across the chart, toolbar and overlays.
 *
 * CSS consumes the same values through `src/styles/tokens.css` (HSL channel
 * triplets, because the stylesheets compose them with `hsl(var(--…))`).
 * Keep the two in step: `v35-regression.test.ts` fails if the chart colours
 * drift from this module or the token file drifts from these hex values.
 */
export interface Palette {
  /** Long / positive / buy. */
  buy: string;
  /** Short / negative / sell. */
  sell: string;
  /** Pending orders, warnings, exchange accent. */
  order: string;
  /** Brand accent (terminal teal, = hsl(168 80% 48%)). Shell uses it via tokens. */
  accent: string;
  /** Label chip background used on price axes and drawing tools. */
  chip: string;
  /** Secondary series (e.g. challenge / indicator lines). */
  seriesBlue: string;
}

/* Values are typed as plain `string` (not literals) so chart-colour objects
   built from them keep widened string fields, as the hand-typed hex did. */
export const PALETTE: Palette = {
  buy: "#0ecb81",
  sell: "#f6465d",
  order: "#f0b90b",
  accent: "#18dcb5",
  chip: "#363a45",
  seriesBlue: "#7aa2ff",
};

/** RGB channels of the market colours, for `rgba()` volume/overlay fills. */
export const PALETTE_RGB: { buy: string; sell: string } = {
  buy: "14, 203, 129",
  sell: "246, 70, 93",
};
