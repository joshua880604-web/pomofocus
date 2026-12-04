# pomofocus.top

pomofocus.top is a free online Pomodoro timer with a task list and focus history. A cycle starts with 25 minutes of focus and a 5-minute short break. After four focus sessions, it offers a 15-minute long break. You can change the durations and set phases to start automatically.

## Run locally

From the repository root, start a static server and open `http://localhost:3000` in your browser.

```sh
python3 -m http.server 3000
```

The site uses HTML, CSS, and JavaScript and can be hosted on any static web host. Tasks, settings, and focus history are stored in the current browser.

## Production domain

The canonical URL is `https://pomofocus.top/`. To go live, publish the repository to a static host, add `pomofocus.top` as its custom domain, and enter the DNS records supplied by the host. Verify HTTPS before sharing the URL.

## Pages

- `/` is the full Pomodoro workspace.
- `/25-minute-timer/` runs a standalone countdown with an alarm.
- `/guides/` links to the method, study, and 50/10 guides. The 50/10 guide includes its own focus and break timer.

`robots.txt` links to the production sitemap. The first planned AdSense placement is after the main article on `/guides/pomodoro-technique/`. Update the privacy page to reflect the actual advertising and consent configuration before enabling ads.

## Deploy with Cloudflare Workers

Cloudflare Workers serves the static build from `dist/`. The build copies only public site files.

1. Push the site to the GitHub repository's production branch.
2. In Cloudflare, open **Workers & Pages → Create application → Import a repository**. Connect GitHub and select this repository. Create a Worker named `pomofocus-top`.
3. Set the production branch to `main`, use the repository root, set **Build command** to `node scripts/build.mjs`, and set **Deploy command** to `npx wrangler deploy`.
4. In the Worker's **Domains & Routes** settings, confirm that `pomofocus.top` is the production Custom Domain. Add it there when setting up the Worker for the first time.
5. Verify the deployment at `https://pomofocus.top/`, including `/25-minute-timer/` and `/sitemap.xml`. The Wrangler configuration disables the default `workers.dev` production URL.

Workers Builds adds the Google tag and privacy disclosure on `main` using the site's GA4 measurement ID in `scripts/build.mjs`. To test the tag locally, set `GA4_MEASUREMENT_ID` for the build.

To build locally:

```sh
node scripts/build.mjs
```

## Content clusters

Give each tool page one primary task and put the working control first. Follow it with an explanation, instructions, a worked example, a comparison grounded in verified features, and questions that affect how someone uses the tool. Link examples back to the relevant control and link to guides where a reader needs more detail.

| Page | Search intent | Related guide or tool |
| --- | --- | --- |
| `/` | Run a full Pomodoro cycle with tasks, breaks, and history | Pomodoro Technique guide and 50/10 timer |
| `/25-minute-timer/` | Start a single 25-minute countdown with an alarm | Full Pomodoro workspace for repeated cycles and study guide for a plan |
| `/guides/50-10-pomodoro/` | Try a 50-minute focus block with a 10-minute break | Full Pomodoro workspace for repeated rounds and study guide for a plan |
