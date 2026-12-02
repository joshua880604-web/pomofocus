import { cpSync, mkdirSync, rmSync } from "node:fs";

const source = new URL("../", import.meta.url);
const output = new URL("dist/", source);
const publicPaths = [
  "index.html",
  "style.css",
  "app.js",
  "countdown.js",
  "timer-audio.js",
  "timer-theme.js",
  "timer-fullscreen.js",
  "assets",
  "25-minute-timer",
  "25-minutes-from-now",
  "25-minutes-ago",
  "aesthetic-pomodoro-timer",
  "guides",
  "privacy",
  "robots.txt",
  "ads.txt",
  "llms.txt",
  "sitemap.xml",
];

rmSync(output, { recursive: true, force: true });
mkdirSync(output);
for (const path of publicPaths) {
  cpSync(new URL(path, source), new URL(path, output), { recursive: true });
}
console.log("Built static site in dist/");
