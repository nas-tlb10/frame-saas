import { AbsoluteFill, interpolate, OffthreadVideo, useCurrentFrame, useVideoConfig } from "remotion";
import type { RenderPlan, ResolvedScene } from "../../shared/plan";
import { AnimationScene } from "./AnimationScene";
import { Glow, OffWhite, SolidBg } from "./backgrounds";
import { easeInOutCubic, easeOutExpo, fonts, ps } from "./tokens";

type Insert = RenderPlan["inserts"][number];
type SceneProps = { insert: Insert; accent: string; mono?: boolean };

/** Frame (relative to the insert's Sequence) at which an item lands. */
const useLocal = (insert: Insert) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const at = (t: number) => (t - insert.start) * fps;
  const arrive = (t: number, dur = 0.4) =>
    interpolate(frame, [at(t), at(t) + dur * fps], [0, 1], { easing: easeOutExpo, extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const draw = (t: number, dur = 0.55) =>
    interpolate(frame, [at(t), at(t) + dur * fps], [0, 1], { easing: easeInOutCubic, extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const total = (insert.end - insert.start) * fps;
  const push = interpolate(frame, [0, Math.max(1, total)], [1, 1.04]);
  return { frame, fps, at, arrive, draw, push };
};

const microCaps = (color: string, size = 30): React.CSSProperties => ({
  fontFamily: fonts.sans,
  fontWeight: 600,
  fontSize: size,
  letterSpacing: "-0.01em",
  color,
});

/* S02 — licensed B-roll, graded */
const Broll = ({ insert }: SceneProps) => {
  const { push } = useLocal(insert);
  const { fps } = useVideoConfig();
  if (!insert.scene.src) return <SolidBg accent="#2150F0" />;
  return (
    <AbsoluteFill style={{ background: "#000", overflow: "hidden" }}>
      <AbsoluteFill style={{ transform: `scale(${push})` }}>
        <OffthreadVideo
          src={insert.scene.src}
          muted
          trimBefore={Math.round((insert.scene.srcFrom ?? 0) * fps)}
          style={{ width: "100%", height: "100%", objectFit: "cover", filter: "saturate(.8) contrast(1.06) brightness(.9)" }}
        />
      </AbsoluteFill>
      {/* teal shadows / warm highlights split */}
      <AbsoluteFill style={{ background: "rgba(0,70,90,.16)", mixBlendMode: "soft-light" }} />
      <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(255,170,90,.08), transparent 45%)", mixBlendMode: "soft-light" }} />
      <AbsoluteFill style={{ background: "linear-gradient(0deg, rgba(0,0,0,.55) 0%, transparent 40%), radial-gradient(ellipse at 50% 45%, transparent 55%, rgba(0,0,0,.35) 100%)" }} />
    </AbsoluteFill>
  );
};

/* S03 / S04 — statement card, captions do the talking */
const Card = ({ insert, accent }: SceneProps) => <SolidBg background={insert.scene.background ?? "blue"} accent={accent} />;

/* S05 — orb / node diagram */
const Orbs = ({ insert, accent, mono }: SceneProps) => {
  const { arrive } = useLocal(insert);
  const { width, height } = useVideoConfig();
  const items = (insert.scene.items ?? []).slice(0, 4);
  const n = Math.max(1, items.length);
  const size = n <= 2 ? width * 0.36 : width * 0.27;
  const dark = insert.scene.background && insert.scene.background !== "white";
  const textColor = dark ? "#fff" : ps.ink;
  return (
    <AbsoluteFill>
      {dark ? <SolidBg background={insert.scene.background} accent={accent} /> : <OffWhite corner="both" />}
      {items.map((it, i) => {
        const cols = n <= 3 ? n : 2;
        const row = n <= 3 ? 0 : Math.floor(i / 2);
        const col = n <= 3 ? i : i % 2;
        const cx = width * ((col + 0.5) / cols);
        const cy = height * (n <= 3 ? 0.58 : 0.5 + row * 0.2);
        const a = arrive(it.t, 0.45);
        const l = arrive(it.t + 0.1, 0.25);
        return (
          <div key={i}>
            <div
              style={{
                position: "absolute",
                left: cx - size / 2,
                top: cy - size / 2,
                width: size,
                height: size,
                borderRadius: "50%",
                transform: `scale(${a})`,
                // Mono: a hairline ring around one solid dot, no colour.
                ...(mono
                  ? { border: "2px solid rgba(255,255,255,.75)", background: "radial-gradient(circle, #fff 0 9%, transparent 10%)" }
                  : { background: `radial-gradient(circle at 50% 50%, #fff 0%, ${ps.glow} 28%, ${accent} 70%, ${ps.deep} 100%)`, boxShadow: `0 0 120px ${accent}55` }),
              }}
            />
            <div
              style={{
                ...microCaps(textColor, 32),
                position: "absolute",
                left: cx - size,
                width: size * 2,
                top: cy + size / 2 + 34,
                textAlign: "center",
                opacity: l,
              }}
            >
              {it.label}
            </div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

/* S06 — hairline geometry */
const Geometry = ({ insert, accent }: SceneProps) => {
  const { arrive, draw } = useLocal(insert);
  const { width, height } = useVideoConfig();
  const items = (insert.scene.items ?? []).slice(0, 5);
  const shape = insert.scene.shape ?? (items.length === 3 ? "triangle" : items.length === 2 ? "venn" : "ring");
  const cx = width / 2;
  const cy = height * 0.6;
  const r = width * 0.3;
  const lastT = items.length ? items[items.length - 1].t : insert.start;
  const fill = arrive(lastT + 0.45, 0.3);
  const dark = !!insert.scene.background && insert.scene.background !== "white";
  const ink = dark ? "#fff" : ps.ink;
  const line = dark ? "rgba(255,255,255,.55)" : ps.hairline;
  const bg = dark ? <SolidBg background={insert.scene.background} accent={accent} /> : <OffWhite corner="tr" />;

  if (shape === "venn") {
    const offs = items.length >= 3 ? [[-0.42, 0.25], [0.42, 0.25], [0, -0.45]] : [[-0.4, 0], [0.4, 0]];
    return (
      <AbsoluteFill>
        {bg}
        <svg width={width} height={height} style={{ position: "absolute" }}>
          {items.slice(0, offs.length).map((it, i) => {
            const x = cx + offs[i][0] * r;
            const y = cy + offs[i][1] * r;
            const circ = 2 * Math.PI * r * 0.75;
            return (
              <g key={i}>
                <circle cx={x} cy={y} r={r * 0.75} fill={accent} fillOpacity={0.1 * fill} stroke={line} strokeWidth={2}
                  strokeDasharray={circ} strokeDashoffset={circ * (1 - draw(it.t))} />
              </g>
            );
          })}
        </svg>
        {items.slice(0, offs.length).map((it, i) => (
          <Label key={i} x={cx + offs[i][0] * r * 1.55} y={cy + offs[i][1] * r * 1.55} text={it.label} color={ink} opacity={arrive(it.t + 0.1, 0.25)} />
        ))}
      </AbsoluteFill>
    );
  }

  const pts = items.map((_, i) => {
    const ang = shape === "triangle" ? -Math.PI / 2 + (i * 2 * Math.PI) / 3 : -Math.PI / 2 + (i * 2 * Math.PI) / Math.max(1, items.length);
    return [cx + r * Math.cos(ang), cy + r * Math.sin(ang)] as const;
  });
  const ringLen = 2 * Math.PI * r;
  return (
    <AbsoluteFill>
      {bg}
      <svg width={width} height={height} style={{ position: "absolute" }}>
        {shape === "ring" && (
          <circle cx={cx} cy={cy} r={r} fill="none" stroke={line} strokeWidth={2} strokeDasharray={ringLen} strokeDashoffset={ringLen * (1 - draw(insert.start, 0.6))} />
        )}
        {shape === "triangle" &&
          pts.map((p, i) => {
            const q = pts[(i + 1) % pts.length];
            const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
            return (
              <line key={i} x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} stroke={line} strokeWidth={2}
                strokeDasharray={len} strokeDashoffset={len * (1 - draw(items[(i + 1) % items.length]?.t ?? insert.start, 0.3))} />
            );
          })}
        {shape === "triangle" && pts.length === 3 && (
          <polygon points={pts.map((p) => p.join(",")).join(" ")} fill={accent} fillOpacity={0.85 * fill} />
        )}
        {shape === "ring" && <circle cx={cx} cy={cy} r={r * 0.35} fill={accent} fillOpacity={0.9 * fill} />}
        {pts.map((p, i) => (
          <circle key={i} cx={p[0]} cy={p[1]} r={16 * arrive(items[i].t, 0.35)} fill={accent} />
        ))}
      </svg>
      {pts.map((p, i) => {
        const dy = p[1] < cy ? -70 : 70;
        return <Label key={i} x={p[0]} y={p[1] + dy} text={items[i].label} color={ink} opacity={arrive(items[i].t + 0.1, 0.25)} />;
      })}
    </AbsoluteFill>
  );
};

const Label = ({ x, y, text, color, opacity }: { x: number; y: number; text: string; color: string; opacity: number }) => (
  <div style={{ ...microCaps(color, 32), position: "absolute", left: x - 260, width: 520, top: y - 22, textAlign: "center", opacity }}>{text}</div>
);

/* S07 — figure under a spotlight with concentric rings */
const Spotlight = ({ insert, accent }: SceneProps) => {
  const { arrive, draw, push } = useLocal(insert);
  const { width, height } = useVideoConfig();
  const bg = insert.scene.background ?? "black";
  const light = bg === "white";
  const figure = light ? accent : "#fff";
  const cx = width / 2;
  const cy = height * 0.62;
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <SolidBg background={bg} accent={accent} />
      <AbsoluteFill style={{ transform: `scale(${push})` }}>
        <svg width={width} height={height} style={{ position: "absolute" }}>
          <defs>
            <pattern id="stipple" width="7" height="7" patternUnits="userSpaceOnUse">
              <circle cx="2" cy="2" r="1.6" fill={figure} />
              <circle cx="5.5" cy="5.5" r="1.1" fill={figure} opacity=".7" />
            </pattern>
            <radialGradient id="spot">
              <stop offset="0%" stopColor={light ? ps.glow : "#fff"} stopOpacity={light ? 0.9 : 0.35} />
              <stop offset="100%" stopColor={light ? ps.glow : "#fff"} stopOpacity="0" />
            </radialGradient>
          </defs>
          <ellipse cx={cx} cy={cy + width * 0.33} rx={width * 0.42} ry={width * 0.09} fill="url(#spot)" opacity={arrive(insert.start, 0.5)} />
          {[0.55, 0.75, 0.95].map((k, i) => {
            const rr = width * k * 0.5;
            const len = 2 * Math.PI * rr;
            return (
              <circle key={i} cx={cx} cy={cy - width * 0.05} r={rr} fill="none" stroke={light ? ps.hairline : "rgba(255,255,255,.28)"} strokeWidth={2}
                strokeDasharray={len} strokeDashoffset={len * (1 - draw(insert.start + i * 0.12, 0.6))} />
            );
          })}
          <g opacity={arrive(insert.start, 0.4)} transform={`translate(${cx - 130}, ${cy - 330}) scale(1.3)`}>
            <circle cx="100" cy="70" r="52" fill="url(#stipple)" />
            <path d="M20 330 C20 210 50 150 100 150 C150 150 180 210 180 330 Z" fill="url(#stipple)" />
          </g>
        </svg>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/* S08 — evidence: paper with a serif title */
const Evidence = ({ insert, accent }: SceneProps) => {
  const { arrive, push } = useLocal(insert);
  const { width, height } = useVideoConfig();
  const onBlue = insert.scene.background === "blue" || insert.scene.background === "deep";
  const a = arrive(insert.start, 0.5);
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      {onBlue ? <SolidBg background={insert.scene.background} accent={accent} /> : <OffWhite corner="bl" />}
      <div
        style={{
          position: "absolute",
          left: width * 0.14,
          top: height * 0.4,
          width: width * 0.72,
          height: height * 0.46,
          background: "#fff",
          boxShadow: "0 30px 80px rgba(10,20,60,.22)",
          transform: `translateY(${(1 - a) * 80}px) rotate(-2deg) scale(${push})`,
          opacity: a,
          padding: 56,
          boxSizing: "border-box",
        }}
      >
        <div style={{ fontFamily: fonts.serif, fontSize: 76, lineHeight: 0.95, color: ps.ink, letterSpacing: "-0.03em" }}>
          “{insert.scene.title ?? ""}”
        </div>
        {insert.scene.subtitle && <div style={{ ...microCaps("#555", 26), marginTop: 22 }}>{insert.scene.subtitle}</div>}
        {Array.from({ length: 9 }).map((_, i) => (
          <div key={i} style={{ height: 12, marginTop: 22, background: "#E8E8EE", width: `${92 - ((i * 17) % 30)}%` }} />
        ))}
      </div>
    </AbsoluteFill>
  );
};

/* S09 — data bars (spoken numbers only) */
const Bars = ({ insert, accent }: SceneProps) => {
  const { arrive } = useLocal(insert);
  const { width, height } = useVideoConfig();
  const items = (insert.scene.items ?? []).slice(0, 5);
  const max = Math.max(1, ...items.map((i) => i.value ?? 0));
  return (
    <AbsoluteFill>
      <OffWhite corner="tr" />
      {items.map((it, i) => {
        const g = arrive(it.t, 0.5);
        const top = height * 0.45 + i * 150;
        return (
          <div key={i} style={{ position: "absolute", left: width * 0.1, top, width: width * 0.8 }}>
            <div style={{ display: "flex", justifyContent: "space-between", ...microCaps(ps.ink, 26), textTransform: "uppercase", letterSpacing: "0.08em", opacity: g }}>
              <span>{it.label}</span>
              <span>{it.value ?? ""}</span>
            </div>
            <div style={{ height: 30, marginTop: 14, background: "rgba(33,80,240,.1)", borderRadius: 4 }}>
              <div style={{ height: "100%", width: `${((it.value ?? 0) / max) * 100 * g}%`, background: accent, borderRadius: 4 }} />
            </div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

/* S11 — timeline with camera travel */
const Timeline = ({ insert, accent }: SceneProps) => {
  const { frame, fps, at } = useLocal(insert);
  const { width, height } = useVideoConfig();
  const items = insert.scene.items ?? [];
  const gap = width * 0.6;
  let active = 0;
  items.forEach((it, i) => {
    if (frame >= at(it.t)) active = i;
  });
  const prevX = Math.max(0, active - 1) * gap;
  const tAct = items[active] ? at(items[active].t) : 0;
  const camX = interpolate(frame, [tAct, tAct + fps], [prevX, active * gap], { easing: easeInOutCubic, extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const y = height * 0.62;
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <OffWhite corner="tr" />
      <AbsoluteFill style={{ backgroundImage: "linear-gradient(rgba(60,70,120,.07) 2px, transparent 2px), linear-gradient(90deg, rgba(60,70,120,.07) 2px, transparent 2px)", backgroundSize: "120px 120px" }} />
      <div style={{ position: "absolute", left: width / 2 - camX, top: y, width: gap * Math.max(1, items.length), height: 2, background: ps.hairline }} />
      <div style={{ position: "absolute", left: width / 2 - camX, top: y - 3, width: camX, height: 8, background: accent }} />
      {items.map((it, i) => (
        <div key={i} style={{ position: "absolute", left: width / 2 - camX + i * gap - 200, top: y - 90, width: 400, textAlign: "center" }}>
          <div style={{ ...microCaps(ps.ink, 24), textTransform: "uppercase", letterSpacing: "0.08em", opacity: frame >= at(it.t) ? 1 : 0.25 }}>{it.label}</div>
          <div style={{ width: 22, height: 22, borderRadius: 11, background: frame >= at(it.t) ? accent : "#fff", border: `2px solid ${accent}`, margin: "40px auto 0" }} />
        </div>
      ))}
    </AbsoluteFill>
  );
};

/* S13 — navy glow mind scene */
const GlowScene = ({ insert, accent }: SceneProps) => {
  const { frame, arrive } = useLocal(insert);
  const { width, height } = useVideoConfig();
  const breathe = 1 + Math.sin(frame / 18) * 0.02;
  const a = arrive(insert.start, 0.5);
  return (
    <AbsoluteFill style={{ background: ps.navy, overflow: "hidden" }}>
      <Glow x="50%" y="58%" size="110%" color={accent} opacity={0.45} />
      {insert.scene.ghostWord && (
        <div style={{ position: "absolute", width: "100%", top: height * 0.5, textAlign: "center", fontFamily: fonts.serif, fontSize: 300, color: "#fff", opacity: 0.08, letterSpacing: "-0.04em", transform: "translateY(-50%)" }}>
          {insert.scene.ghostWord}
        </div>
      )}
      <div
        style={{
          position: "absolute",
          left: width / 2 - width * 0.22,
          top: height * 0.58 - width * 0.22,
          width: width * 0.44,
          height: width * 0.44,
          borderRadius: "50%",
          transform: `scale(${a * breathe})`,
          background: "radial-gradient(circle at 38% 34%, #fff 0%, #e9eeff 30%, #b5c6f7 70%, #7d95e6 100%)",
          boxShadow: `0 0 160px ${accent}`,
        }}
      />
    </AbsoluteFill>
  );
};

/* S16 — a clip inside a rounded card on black */
const Inset = ({ insert }: SceneProps) => {
  const { arrive } = useLocal(insert);
  const { width, height, fps } = useVideoConfig();
  const a = arrive(insert.start, 0.4);
  return (
    <AbsoluteFill style={{ background: ps.black }}>
      <Glow x="50%" y="55%" size="90%" color="#2150F0" opacity={0.25} />
      {insert.scene.src && (
        <div style={{ position: "absolute", left: width * 0.1, top: height * 0.34, width: width * 0.8, height: height * 0.5, borderRadius: 24, overflow: "hidden", transform: `scale(${0.92 + 0.08 * a})`, opacity: a }}>
          <OffthreadVideo src={insert.scene.src} muted trimBefore={Math.round((insert.scene.srcFrom ?? 0) * fps)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        </div>
      )}
    </AbsoluteFill>
  );
};

/* S18 — thick blue arc stroke with camera travel */
const Arc = ({ insert, accent }: SceneProps) => {
  const { draw, frame } = useLocal(insert);
  const { width, height, fps } = useVideoConfig();
  const p = draw(insert.start, 0.7);
  const tail = draw(insert.start + 0.35, 0.7);
  const pan = interpolate(frame, [0, 1.2 * fps], [0, -height * 0.25], { easing: easeInOutCubic, extrapolateRight: "clamp" });
  const d = `M ${-width * 0.1} ${height * 0.9} C ${width * 0.2} ${height * 0.2}, ${width * 0.9} ${height * 1.1}, ${width * 1.1} ${height * 0.35}`;
  const len = width * 2.6;
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <OffWhite corner="both" />
      <svg width={width} height={height * 1.4} style={{ position: "absolute", top: pan }}>
        <path d={d} fill="none" stroke={accent} strokeWidth={width * 0.04} strokeLinecap="round"
          strokeDasharray={`${len * (p - tail * 0.6)} ${len}`} strokeDashoffset={-len * tail * 0.6} />
      </svg>
    </AbsoluteFill>
  );
};

/* S19 — CTA end card */
const Cta = ({ insert, accent }: SceneProps) => {
  const { arrive } = useLocal(insert);
  const { height } = useVideoConfig();
  const light = insert.scene.background === "white";
  const color = light ? ps.ink : "#fff";
  const a = arrive(insert.start + 0.1, 0.4);
  return (
    <AbsoluteFill>
      <SolidBg background={insert.scene.background ?? "deep"} accent={accent} />
      <div style={{ position: "absolute", width: "100%", top: height * 0.7, textAlign: "center", opacity: a }}>
        {insert.scene.title && <div style={{ fontFamily: fonts.serif, fontSize: 96, color, letterSpacing: "-0.04em", lineHeight: 0.9 }}>{insert.scene.title}</div>}
        {insert.scene.subtitle && <div style={{ ...microCaps(color, 32), marginTop: 26, opacity: 0.8 }}>{insert.scene.subtitle}</div>}
      </div>
    </AbsoluteFill>
  );
};

const SCENES: Record<ResolvedScene["type"], (p: SceneProps) => React.ReactNode> = {
  broll: Broll,
  card: Card,
  orbs: Orbs,
  geometry: Geometry,
  spotlight: Spotlight,
  evidence: Evidence,
  bars: Bars,
  timeline: Timeline,
  glow: GlowScene,
  inset: Inset,
  arc: Arc,
  cta: Cta,
  animation: ({ insert }) => (insert.scene.anim ? <AnimationScene insert={insert} /> : <SolidBg accent="#000" background="black" />),
};

export const Scene = (props: SceneProps) => {
  const Comp = SCENES[props.insert.scene.type] ?? Card;
  return <Comp {...props} />;
};
