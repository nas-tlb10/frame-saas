// Preview data for `npm run remotion:studio` — exercises each scene type.
import { staticFile } from "remotion";
import { resolvePlan, type DirectorPlan, type Word } from "../shared/plan";

const text =
  "There is a lot of research on what makes people happy. Three things matter: coherence, purpose and significance. But it doesn't come from achievement. It comes from meaning.";
const words: Word[] = text.split(" ").map((w, i) => ({ text: w, start: 0.3 + i * 0.42, end: 0.3 + i * 0.42 + 0.36 }));
const id = (needle: string) => `w${words.findIndex((w) => w.text.replace(/[.,:]/g, "") === needle)}`;

const director: DirectorPlan = {
  mode: "talking-head",
  summary: "Sample",
  heroFacePrimary: "grotesk",
  accent: "#2150F0",
  captionScale: 1,
  grain: true,
  cuts: [
    { clip: 0, in: 0, out: 7.5, zoom: 1, focusY: 0.4 },
    { clip: 0, in: 7.5, out: 15.5, zoom: 1.35, focusY: 0.35 },
  ],
  captions: [
    { words: [id("There"), id("is"), id("a"), id("lot")], hero: id("lot"), reveal: "pop", position: "auto" },
    { words: [id("of"), id("research")], hero: id("research"), reveal: "pop", position: "auto" },
    { words: [id("on"), id("what"), id("makes")], hero: null, reveal: "pop", position: "auto" },
    { words: [id("people"), id("happy")], hero: id("happy"), heroFace: "serif-italic", reveal: "pop", position: "auto" },
    { words: [id("Three"), id("things"), id("matter")], hero: id("matter"), reveal: "pop", position: "auto" },
    { words: [id("coherence"), id("purpose")], hero: id("coherence"), heroBlue: true, reveal: "pop", position: "auto" },
    { words: [id("and"), id("significance")], hero: id("significance"), heroBlue: true, reveal: "pop", position: "auto" },
    { words: [id("But"), id("it"), id("doesn't")], hero: id("doesn't"), reveal: "ghost", position: "auto" },
    { words: [id("come"), id("from"), id("achievement")], hero: id("achievement"), heroFace: "serif-roman", reveal: "pop", position: "auto" },
    { words: [id("It"), id("comes"), id("from"), id("meaning")], hero: id("meaning"), highlight: true, reveal: "pop", position: "auto" },
  ],
  inserts: [
    {
      from: id("research"),
      to: id("happy"),
      scene: {
        type: "animation",
        animation: "graph",
        anim: { name: "graph", engine: "gsap", duration: 4, spec: { label: "Followers", values: [1, 2, 3, 5, 9, 24, 51, 78, 100], labels: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep"], final: 100000, prefix: "", suffix: "", decimals: 0, dark: false } },
        background: "white",
      } as DirectorPlan["inserts"][number]["scene"],
      fallback: "card",
    },
    {
      from: id("coherence"),
      to: id("significance"),
      scene: { type: "geometry", shape: "triangle", items: [{ label: "coherence", at: id("coherence") }, { label: "purpose", at: id("purpose") }, { label: "significance", at: id("significance") }] },
      fallback: "card",
    },
    {
      from: id("But"),
      to: id("achievement"),
      scene: {
        type: "animation",
        animation: "breakdown",
        anim: {
          name: "breakdown",
          engine: "three",
          duration: 4.2,
          spec: {
            title: "Phone",
            subtitle: "Exploded view",
            labels: [["Cover glass", "toughened · 0.6 mm"], ["OLED display", "6.3 in · 120 Hz"], ["Titanium frame", "grade 5 · 7.8 mm"], ["Logic board", "3 nm chip · 8 GB"], ["Battery", "3,582 mAh"], ["Back glass", "matte · magnet ring"]],
            time: "9:41",
            date: "Saturday 1 November",
            accent: "#F08A5D",
          },
        },
        background: "black",
      } as DirectorPlan["inserts"][number]["scene"],
      fallback: "card",
    },
    {
      from: id("It"),
      to: id("meaning"),
      scene: {
        type: "animation",
        animation: "map-route",
        anim: { name: "map-route", engine: "three", duration: 4, spec: { destination: "Iron Yard Gym", minutes: 9, distance: 2.8, unit: "km", places: ["North Quay", "Botanic Gardens", "Market Hall", "Elm Park", "The Canal"], accent: "#2f7cf6", seed: 7 } },
        background: "white",
      } as DirectorPlan["inserts"][number]["scene"],
      fallback: "card",
    },
    {
      from: id("Three"),
      to: id("matter"),
      scene: {
        type: "animation",
        animation: "minimalistic-graphics",
        anim: { name: "minimalistic-graphics", engine: "gsap", duration: 4.1, spec: { lines: ["every step feels small.", "until you look back."], steps: 5, light: false } },
        background: "black",
      } as DirectorPlan["inserts"][number]["scene"],
      fallback: "card",
    },
  ],
};

export const samplePlan = resolvePlan({
  plan: director,
  clips: [{ duration: 15.6, src: staticFile("media/sample-reel.mp4"), words }],
  assets: {},
  aspect: "9:16",
});
