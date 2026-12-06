// Publishes animation templates and their runtime kit (the "kit/" the skills
// expect: gsap, three.js, fonts) under public/anim-kit/ for the renderer.
import { copyFile, mkdir, readdir, stat } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const kit = path.join(root, "public", "anim-kit");

const FONTS: Record<string, string> = {
  "inter-500-normal.woff2": "@fontsource/inter/files/inter-latin-500-normal.woff2",
  "inter-600-normal.woff2": "@fontsource/inter/files/inter-latin-600-normal.woff2",
  "inter-700-normal.woff2": "@fontsource/inter/files/inter-latin-700-normal.woff2",
  "inter-tight-latin-700-normal.woff2": "@fontsource/inter-tight/files/inter-tight-latin-700-normal.woff2",
  "poppins-latin-400-normal.woff2": "@fontsource/poppins/files/poppins-latin-400-normal.woff2",
  "jetbrains-mono-latin-500-normal.woff2": "@fontsource/jetbrains-mono/files/jetbrains-mono-latin-500-normal.woff2",
};

const VENDOR: Record<string, string> = {
  "vendor/gsap.min.js": "gsap/dist/gsap.min.js",
  "vendor/three/three.module.js": "three/build/three.module.js",
  "vendor/three/three.core.js": "three/build/three.core.js",
  "vendor/three/addons/environments/RoomEnvironment.js": "three/examples/jsm/environments/RoomEnvironment.js",
};

async function copy(from: string, to: string) {
  await mkdir(path.dirname(to), { recursive: true });
  await copyFile(from, to);
}

export async function syncAnimations() {
  for (const [dest, src] of Object.entries({ ...VENDOR, ...Object.fromEntries(Object.entries(FONTS).map(([k, v]) => [`fonts/${k}`, v])) }))
    await copy(path.join(root, "node_modules", src), path.join(kit, dest));

  const dir = path.join(root, "animations");
  const names: string[] = [];
  for (const name of await readdir(dir)) {
    if (!(await stat(path.join(dir, name))).isDirectory()) continue;
    await copy(path.join(dir, name, "template.html"), path.join(kit, "templates", `${name}.html`));
    names.push(name);
  }
  console.log(`✓ animations : ${names.join(", ")}`);
}
