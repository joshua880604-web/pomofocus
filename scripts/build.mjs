import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const source = new URL("../", import.meta.url);
const output = new URL("dist/", source);
const buildBranch = process.env.WORKERS_CI_BRANCH;
let ga4MeasurementId;
if (buildBranch === "main") ga4MeasurementId = "G-RX1DERRRHZ";
if (!buildBranch) ga4MeasurementId = process.env.GA4_MEASUREMENT_ID?.trim();
if (ga4MeasurementId && !/^G-[A-Z0-9]+$/.test(ga4MeasurementId)) {
  throw new Error("GA4_MEASUREMENT_ID must be a web measurement ID starting with G-.");
}

const publicPaths = [
  "index.html",
  "style.css",
  "app.js",
  "countdown.js",
  "timer-audio.js",
  "timer-theme.js",
  "timer-fullscreen.js",
  "timer-wake-lock.js",
  "timer-analytics.js",
  "share.js",
  "assets",
  "25-minute-timer",
  "25-minutes-from-now",
  "25-minutes-ago",
  "aesthetic-pomodoro-timer",
  "aesthetic-stopwatch",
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

if (ga4MeasurementId) {
  const googleTag = `  <script async src="https://www.googletagmanager.com/gtag/js?id=${ga4MeasurementId}"></script>
  <script>
    window.dataLayer = window.dataLayer || [];
    function gtag() { window.dataLayer.push(arguments); }
    gtag("js", new Date());
    gtag("config", "${ga4MeasurementId}", {
      allow_google_signals: false,
      allow_ad_personalization_signals: false
    });
  </script>
`;
  const analyticsDisclosure = `    <h2>Site analytics</h2>
    <p>We use Google Analytics to understand how people find and use pomofocus.top. Google Analytics uses cookies and collects information such as the pages you visit, your referring site, and browser or device details.</p>
    <p>We count focus timer starts and completions by tool and duration. Your browser keeps recent round IDs locally to avoid counting a completed round twice. For the stopwatch, we count starts, first laps, and successful clipboard copies. These stopwatch events record the action only.</p>
    <p>Learn how Google handles analytics data in <a href="https://policies.google.com/technologies/partner-sites">Google's explanation of data from sites that use its services</a>.</p>`;

  for (const entry of readdirSync(output, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith(".html")) continue;
    const path = join(entry.parentPath, entry.name);
    const html = readFileSync(path, "utf8");
    writeFileSync(path, html.replace("</head>", `${googleTag}</head>`).replace("    <!-- analytics-disclosure -->", analyticsDisclosure));
  }
}
console.log("Built static site in dist/");
