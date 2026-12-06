// Plays an animation skill's original template.html inside the video.
// The templates follow the HyperFrames protocol: GSAP ones expose a paused
// timeline at window.__timelines.main, three.js ones listen for "hf-seek".
// We seek them to the exact time of every frame, like their own kit did.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { cancelRender, continueRender, delayRender, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import type { RenderPlan } from "../../shared/plan";

type Insert = RenderPlan["inserts"][number];
type HfWindow = Window & {
  __timelines?: Record<string, { seek: (t: number, suppress?: boolean) => void }>;
  __hfThreeTime?: number;
  __frameReady?: boolean;
  CustomEvent: typeof CustomEvent;
};

// Flags readiness when a three.js template registers its seek listener.
const READY_HOOK = `<script>(function(){var a=window.addEventListener;window.addEventListener=function(t){if(t==='hf-seek')window.__frameReady=true;return a.apply(this,arguments)};})();</script>`;

function prepare(template: string, spec: Record<string, unknown>, duration: number) {
  const base = new URL(staticFile("anim-kit/"), window.location.href).href;
  const json = JSON.stringify(spec).replace(/</g, "\\u003c");
  return template
    .replace(/<head[^>]*>/i, (m) => `${m}<base href="${base}">${READY_HOOK}`)
    .split("__SPEC__").join(json)
    .split("__DURATION__").join(duration.toFixed(2));
}

const nextFrame = (w: Window) => new Promise<void>((r) => w.requestAnimationFrame(() => w.requestAnimationFrame(() => r())));

export const AnimationScene = ({ insert }: { insert: Insert }) => {
  const anim = insert.scene.anim!;
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const iframe = useRef<HTMLIFrameElement>(null);
  const [html, setHtml] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [loadHandle] = useState(() => delayRender(`animation ${anim.name}`, { timeoutInMilliseconds: 60_000 }));

  useEffect(() => {
    fetch(staticFile(`anim-kit/templates/${anim.name}.html`))
      .then((r) => r.text())
      .then((t) => setHtml(prepare(t, anim.spec, anim.duration)))
      .catch((e) => cancelRender(e));
  }, [anim]);

  const onLoad = async () => {
    const w = iframe.current?.contentWindow as HfWindow | null;
    if (!w) return;
    const started = Date.now();
    while (!(anim.engine === "gsap" ? w.__timelines?.main : w.__frameReady)) {
      if (Date.now() - started > 45_000) return cancelRender(new Error(`L'animation ${anim.name} ne s'est pas initialisée`));
      await new Promise((r) => setTimeout(r, 50));
    }
    await w.document.fonts.ready;
    setReady(true);
    continueRender(loadHandle);
  };

  // Plays a little faster when the insert is shorter, so the payoff lands.
  const insertDur = insert.end - insert.start;
  const speed = Math.min(1.6, Math.max(1, anim.duration / Math.max(0.5, insertDur)));
  const t = Math.min(anim.duration, (frame / fps) * speed);

  useLayoutEffect(() => {
    if (!ready) return;
    const w = iframe.current?.contentWindow as HfWindow | null;
    if (!w) return;
    const handle = delayRender(`seek ${anim.name} ${t.toFixed(2)}`);
    if (anim.engine === "gsap") w.__timelines!.main.seek(t, false);
    else {
      w.__hfThreeTime = t;
      w.dispatchEvent(new w.CustomEvent("hf-seek", { detail: { time: t } }));
    }
    nextFrame(w).then(() => continueRender(handle));
  }, [ready, t, anim]);

  const scale = Math.min(width / 1080, height / 1920);
  return (
    <div style={{ position: "absolute", inset: 0, background: insert.scene.background === "white" ? "#fff" : "#000", overflow: "hidden" }}>
      {html && (
        <iframe
          ref={iframe}
          srcDoc={html}
          onLoad={onLoad}
          style={{
            position: "absolute",
            left: (width - 1080 * scale) / 2,
            top: (height - 1920 * scale) / 2,
            width: 1080,
            height: 1920,
            border: 0,
            transform: `scale(${scale})`,
            transformOrigin: "0 0",
          }}
        />
      )}
    </div>
  );
};
