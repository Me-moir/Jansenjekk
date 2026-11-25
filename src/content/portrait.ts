import data from "./portrait.json";

/**
 * The hero's portrait, built from a photo of you by `npm run portrait`
 * (scripts/portrait): a black-and-white cutout, its line art, and where the
 * head is, so the hero can set your surname behind it.
 */
export type Portrait = {
  /** The cutout: you on transparent, in black and white. */
  src: string;
  /** The same cutout as white line art on transparent, used as a CSS mask. */
  lines: string;
  width: number;
  height: number;
  /** All as shares of the cutout's width (x, width) or height (top, neck). */
  head: {
    /** The crown of the head. */
    top: number;
    /** The head's centre line. */
    x: number;
    width: number;
    /** The narrowest point under the head. */
    neck: number;
  };
};

export const portrait: Portrait = data;
