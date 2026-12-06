import { Easing } from "remotion";
import { loadFont as loadInter } from "@remotion/google-fonts/Inter";
import { loadFont as loadInstrument } from "@remotion/google-fonts/InstrumentSerif";
import { loadFont as loadPlayfair } from "@remotion/google-fonts/PlayfairDisplay";
import { loadFont as loadPoppins } from "@remotion/google-fonts/Poppins";
import { loadFont as loadCairo } from "@remotion/google-fonts/Cairo";
import { loadFont as loadAmiri } from "@remotion/google-fonts/Amiri";
import type { HeroFace } from "../../shared/plan";

const inter = loadInter("normal", { weights: ["500", "600", "800"], subsets: ["latin", "latin-ext"] });
const instrument = loadInstrument("normal", { weights: ["400"], subsets: ["latin", "latin-ext"] });
const playfair = loadPlayfair("italic", { weights: ["700"], subsets: ["latin", "latin-ext"] });
const poppins = loadPoppins("normal", { weights: ["400", "500"], subsets: ["latin", "latin-ext"] });
// Arabic script: Cairo (grotesk role), Amiri (serif role).
const cairo = loadCairo("normal", { weights: ["600", "800"], subsets: ["arabic", "latin"] });
const amiri = loadAmiri("normal", { weights: ["700"], subsets: ["arabic", "latin"] });

export const fonts = {
  arabicSans: cairo.fontFamily,
  arabicSerif: amiri.fontFamily,
  mono: poppins.fontFamily,
  sans: inter.fontFamily,
  serif: instrument.fontFamily,
  italic: playfair.fontFamily,
};

export const ps = {
  blueBright: "#1D6AF5",
  deep: "#0523E2",
  white: "#FBF8FC",
  glow: "#C9D6FA",
  black: "#050407",
  navy: "#17151D",
  ink: "#0E0E12",
  hairline: "rgba(60,70,120,.55)",
};

export const easeOutExpo = Easing.bezier(0.16, 1, 0.3, 1);
export const easeInOutCubic = Easing.bezier(0.65, 0, 0.35, 1);

export const heroStyle = (face: HeroFace) => {
  if (face === "serif-roman") return { fontFamily: fonts.serif, fontWeight: 400, letterSpacing: "-0.04em", lineHeight: 0.85, charW: 0.43 };
  if (face === "serif-italic")
    return { fontFamily: fonts.italic, fontWeight: 700, fontStyle: "italic" as const, letterSpacing: "-0.03em", lineHeight: 0.95, charW: 0.52 };
  return { fontFamily: fonts.sans, fontWeight: 800, letterSpacing: "-0.035em", lineHeight: 0.9, charW: 0.6 };
};
