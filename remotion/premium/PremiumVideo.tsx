import { AbsoluteFill, Html5Audio, Img, OffthreadVideo, Sequence, useVideoConfig } from "remotion";
import { sceneTone, type RenderPlan } from "../../shared/plan";
import { Grain } from "./backgrounds";
import { CaptionCluster } from "./Captions";
import { Scene } from "./scenes";

const toFrames = (s: number, fps: number) => Math.round(s * fps);

const OVERLAY_POS: Record<string, React.CSSProperties> = {
  "top-left": { top: "6%", left: "6%" },
  "top-right": { top: "6%", right: "6%" },
  "bottom-left": { bottom: "10%", left: "6%" },
  "bottom-right": { bottom: "10%", right: "6%" },
  center: { top: "50%", left: "50%", transform: "translate(-50%,-50%)" },
};

export const PremiumVideo = ({ plan }: { plan: RenderPlan }) => {
  const { fps, width } = useVideoConfig();

  return (
    <AbsoluteFill style={{ background: "#000" }}>
      {/* A-roll: hard cuts, wide/tight punch, audio runs under every insert */}
      {plan.segments.map((s, i) => (
        <Sequence key={`seg-${i}`} from={toFrames(s.start, fps)} durationInFrames={Math.max(1, toFrames(s.end, fps) - toFrames(s.start, fps))}>
          <AbsoluteFill style={{ overflow: "hidden" }}>
            <OffthreadVideo
              src={s.src}
              trimBefore={toFrames(s.from, fps)}
              style={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
                transform: `scale(${s.zoom})`,
                transformOrigin: `50% ${s.focusY * 100}%`,
              }}
            />
            <AbsoluteFill style={{ background: "linear-gradient(0deg, rgba(0,0,0,.55) 0%, rgba(0,0,0,0) 42%)" }} />
          </AbsoluteFill>
        </Sequence>
      ))}

      {plan.inserts.map((ins, i) => (
        <Sequence key={`ins-${i}`} from={toFrames(ins.start, fps)} durationInFrames={Math.max(1, toFrames(ins.end, fps) - toFrames(ins.start, fps))}>
          <Scene
            insert={ins}
            mono={plan.theme === "mono"}
            // Mono draws ink on white scenes and white on black ones.
            accent={plan.theme === "mono" && sceneTone(ins.scene) === "light" ? "#0E0E12" : plan.accent}
          />
          {plan.grain && !["broll", "inset", "animation"].includes(ins.scene.type) && <Grain />}
        </Sequence>
      ))}

      {plan.overlays.map((o, i) => (
        <Sequence key={`ov-${i}`} from={toFrames(o.start, fps)} durationInFrames={Math.max(1, toFrames(o.end, fps) - toFrames(o.start, fps))}>
          <Img src={o.src} style={{ position: "absolute", width: width * o.size, height: "auto", objectFit: "contain", ...OVERLAY_POS[o.position] }} />
        </Sequence>
      ))}

      {plan.captions.map((c, i) => (
        <Sequence key={`cap-${i}`} from={toFrames(c.start, fps)} durationInFrames={Math.max(1, toFrames(c.end, fps) - toFrames(c.start, fps))}>
          <CaptionCluster caption={c} accent={plan.accent} scale={plan.captionScale} mono={plan.theme === "mono"} />
        </Sequence>
      ))}

      {plan.music && <Html5Audio src={plan.music.src} volume={plan.music.volume} loop />}
    </AbsoluteFill>
  );
};
