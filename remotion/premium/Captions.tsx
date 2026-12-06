import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import type { RenderPlan } from "../../shared/plan";
import { easeOutExpo, fonts, heroStyle, ps } from "./tokens";

type Caption = RenderPlan["captions"][number];

const RTL = /[֐-ࣿיִ-﷿ﹰ-﻿]/;

const TOP: Record<Caption["position"], string> = { upper: "24%", center: "47%", mid: "52%", lower: "70%", bottom: "86%" };

/**
 * Stacked caption lockup: small lead-in hugging one huge hero word, trailing
 * words under its right edge. Times are relative to the caption's Sequence.
 */
export const CaptionCluster = ({ caption, accent, scale, mono }: { caption: Caption; accent: string; scale: number; mono?: boolean }) => {
  const frame = useCurrentFrame();
  const { fps, width } = useVideoConfig();
  const k = width / 1080;

  const color = caption.tone === "light" ? ps.ink : "#fff";
  const hero = caption.words.find((w) => w.role === "hero");
  const lead = caption.words.filter((w) => w.role === "lead");
  const trail = caption.words.filter((w) => w.role === "trail");
  const small = caption.words.filter((w) => w.role === "small");

  const face = caption.highlight && !mono ? "serif-italic" : caption.heroFace;
  // Right-to-left scripts (Arabic, Hebrew…): mirrored lockup, Arabic faces,
  // no letter-spacing (it breaks joined letters).
  const rtl = caption.words.some((w) => RTL.test(w.text));
  const hs = rtl
    ? { fontFamily: face === "grotesk" && !mono ? fonts.arabicSans : fonts.arabicSerif, fontWeight: face === "grotesk" ? 800 : 700, fontStyle: undefined, letterSpacing: "0", lineHeight: 1.3, charW: 0.5 }
    : mono
      ? // Mono: one quiet lowercase face (Poppins), like the line-art skill.
        { fontFamily: fonts.mono, fontWeight: 500, fontStyle: undefined, letterSpacing: "-0.03em", lineHeight: 0.95, charW: 0.6 }
      : heroStyle(face);
  const heroBase = 150 * k * scale;
  // Hero never wider than 80% of the frame.
  const heroSize = hero ? Math.min(heroBase, (0.8 * width) / Math.max(1, hero.text.length * hs.charW)) : 0;
  const smallSize = Math.max(30 * k, Math.min(40 * k, heroSize / 4.2)) * scale;
  const standalone = 46 * k * scale;

  const wordStyle = (t: number): React.CSSProperties => {
    const f0 = (t - caption.start) * fps;
    if (caption.reveal === "ghost") {
      const o = interpolate(frame, [f0, f0 + 3], [0.18, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
      return { opacity: o };
    }
    const o = interpolate(frame, [f0, f0 + 2], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
    const s = interpolate(frame, [f0, f0 + 2], [1.03, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
    return { opacity: o, transform: `scale(${s})`, display: "inline-block" };
  };

  const shadow = caption.tone === "video" ? "0 2px 24px rgba(0,0,0,.35)" : "none";
  const smallCss: React.CSSProperties = {
    fontFamily: rtl ? fonts.arabicSans : mono ? fonts.mono : fonts.sans,
    fontWeight: mono && !rtl ? 400 : 600,
    letterSpacing: rtl ? "0" : "-0.01em",
    textTransform: mono ? "lowercase" : undefined,
    color,
    textShadow: shadow,
    whiteSpace: "nowrap",
  };

  const renderWords = (ws: Caption["words"]) =>
    ws.map((w, i) => (
      <span key={i} style={{ ...wordStyle(w.t), marginInlineEnd: "0.26em" }}>
        {w.text}
      </span>
    ));

  let heroNode: React.ReactNode = null;
  if (hero) {
    const f0 = (hero.t - caption.start) * fps;
    const heroColor = caption.highlight ? (mono ? ps.ink : "#fff") : caption.heroBlue ? accent : color;
    const wipe = caption.highlight
      ? interpolate(frame, [f0 + 2, f0 + 6], [0, 100], { easing: easeOutExpo, extrapolateLeft: "clamp", extrapolateRight: "clamp" })
      : 0;
    heroNode = (
      <div style={{ position: "relative", display: "inline-block", ...wordStyle(hero.t) }}>
        {caption.highlight && (
          <div
            style={{
              position: "absolute",
              inset: "-0.06em -0.15em -0.02em -0.15em",
              background: accent,
              // The box wipes in reading direction.
              clipPath: rtl ? `inset(0 0 0 ${100 - wipe}%)` : `inset(0 ${100 - wipe}% 0 0)`,
            }}
          />
        )}
        <span
          style={{
            position: "relative",
            fontSize: heroSize,
            fontFamily: hs.fontFamily,
            fontWeight: hs.fontWeight,
            fontStyle: hs.fontStyle,
            letterSpacing: hs.letterSpacing,
            lineHeight: hs.lineHeight,
            color: heroColor,
            textShadow: caption.highlight ? "none" : shadow,
            textTransform: mono ? "lowercase" : undefined,
            whiteSpace: "nowrap",
          }}
        >
          {hero.text}
        </span>
      </div>
    );
  }

  return (
    <AbsoluteFill style={{ alignItems: "center" }}>
      <div
        style={{
          position: "absolute",
          top: TOP[caption.position],
          transform: "translateY(-50%)",
          maxWidth: width * 0.88,
          display: "inline-flex",
          flexDirection: "column",
          alignItems: "center",
          // In RTL, flex-start is the right edge: the lockup mirrors itself.
          direction: rtl ? "rtl" : "ltr",
        }}
      >
        {hero ? (
          <>
            {lead.length > 0 && (
              <div style={{ ...smallCss, fontSize: smallSize, alignSelf: "flex-start", marginInlineStart: "8%", marginBottom: rtl ? -0.12 * smallSize : -0.1 * heroSize }}>
                {renderWords(lead)}
              </div>
            )}
            {heroNode}
            {trail.length > 0 && (
              <div style={{ ...smallCss, fontSize: smallSize, alignSelf: "flex-end", marginInlineEnd: "5%", marginTop: rtl ? -0.1 * smallSize : 0.04 * heroSize }}>
                {renderWords(trail)}
              </div>
            )}
          </>
        ) : (
          <div style={{ ...smallCss, fontSize: standalone, fontWeight: 600, textAlign: "center", whiteSpace: "normal" }}>
            {renderWords(small)}
          </div>
        )}
      </div>
    </AbsoluteFill>
  );
};
