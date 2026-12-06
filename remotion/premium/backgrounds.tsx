import { AbsoluteFill, random, useCurrentFrame } from "remotion";
import { ps } from "./tokens";

/** Animated 3% monochrome grain. */
export const Grain = ({ opacity = 0.035 }: { opacity?: number }) => {
  const frame = useCurrentFrame();
  const seed = Math.floor(random(`grain-${Math.floor(frame / 2)}`) * 1000);
  return (
    <AbsoluteFill style={{ opacity, mixBlendMode: "overlay", pointerEvents: "none" }}>
      <svg width="100%" height="100%">
        <filter id={`g${seed}`}>
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed={seed} stitchTiles="stitch" />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <rect width="100%" height="100%" filter={`url(#g${seed})`} />
      </svg>
    </AbsoluteFill>
  );
};

/** Off-white with one or two huge blurred radial glows. */
export const OffWhite = ({ corner = "tr" }: { corner?: "tr" | "bl" | "both" }) => (
  <AbsoluteFill style={{ background: ps.white, overflow: "hidden" }}>
    {(corner === "tr" || corner === "both") && <Glow x="85%" y="12%" size="70%" color={ps.glow} opacity={0.75} />}
    {(corner === "bl" || corner === "both") && <Glow x="10%" y="88%" size="65%" color={ps.glow} opacity={0.6} />}
  </AbsoluteFill>
);

export const Glow = ({ x, y, size, color, opacity }: { x: string; y: string; size: string; color: string; opacity: number }) => (
  <div
    style={{
      position: "absolute",
      left: x,
      top: y,
      width: size,
      aspectRatio: "1",
      transform: "translate(-50%,-50%)",
      borderRadius: "50%",
      background: `radial-gradient(circle, ${color} 0%, transparent 70%)`,
      filter: "blur(80px)",
      opacity,
    }}
  />
);

export const SolidBg = ({ background, accent }: { background?: string; accent: string }) => {
  if (background === "white") return <OffWhite corner="both" />;
  if (background === "black" || background === "navy")
    return (
      <AbsoluteFill style={{ background: background === "navy" ? ps.navy : ps.black, overflow: "hidden" }}>
        <Glow x="50%" y="50%" size="90%" color={accent} opacity={0.3} />
      </AbsoluteFill>
    );
  return <AbsoluteFill style={{ background: background === "deep" ? ps.deep : accent }} />;
};
