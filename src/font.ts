// The one typeface for everything written inside the picture: signs, labels, cards, numbers on shirts.
// It is loaded here. (It used to be loaded by the caption layer. That layer is gone: the channel never burns captions
// into the picture, they are published as a separate SRT file. Without this file the picture text would fall back to
// whatever font the render machine happens to have.)
import { loadFont } from "@remotion/google-fonts/Montserrat";

const { fontFamily } = loadFont("normal", { weights: ["800", "900"], subsets: ["latin", "vietnamese"] });

/** CSS font-family for all text drawn in the picture. */
export const FONT = `${fontFamily}, 'Arial Black', Arial, sans-serif`;
/** The bare family name, for text painted on a canvas (the 3D signs). */
export const FONT_FAMILY = fontFamily;
/** True once the browser can draw the typeface. A canvas painted earlier would silently use another font. */
export const fontReady = (): boolean => typeof document === "undefined" || !document.fonts || document.fonts.check(`900 32px ${fontFamily}`);
