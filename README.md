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
4. Test the deployed `workers.dev` site, including `/25-minute-timer/` and `/sitemap.xml`.
5. When ready to switch traffic, open the Worker's **Settings → Domains & Routes → Add → Custom Domain** and enter `pomofocus.top`. If Cloudflare reports a conflicting DNS record or another service binding, keep a copy of the old configuration and remove only the conflicting root-host entry as part of the cutover.

To build locally:

```sh
node scripts/build.mjs
```
