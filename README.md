# Calendar Display (google-calendar-display)

An always-up-to-date Google Calendar wall display, at
**https://owenmoogk.com/google-calendar-display/**. Made for an old iPad (iOS 12–14) whose
Google Calendar app stops refreshing: sign in with Google and it shows **all** your calendars
in a Google-Calendar-like layout, refreshes on its own, and runs full screen from the home
screen. It only reads calendars; it can't change them.

Views: **Day**, **Week** (Sun–Sat), **Upcoming** (yesterday, today and the next five days),
**2 weeks** (two calendar weeks) and **Month**. Each calendar can be turned on or off. View,
calendars, hours shown, text size, theme and clock format are saved per device.

## How it works

```
browser ──▶ gcal.owenmoogk.com (Cloudflare Tunnel → basement server)
              ├ Google sign-in; tokens stay on the server (sessions.enc, encrypted)
              └ calendar list + events, fetched from the Google Calendar API
```

- **Read-only scopes:** `calendar.calendarlist.readonly` and `calendar.events.readonly`
  (plus your name and email). Google tokens never reach the browser.
- **Staying current:** events reload every 5 minutes (configurable), the calendar list every
  hour, and both when the page is shown again. The view moves to the new day at midnight, the
  page reloads itself around 3 a.m. (only if the site answers), and after 2 minutes without
  a touch it goes back to today. If a refresh fails, the last events stay up with an
  "Updated 10:42" badge.
- **Linking a display:** a home-screen web app on iOS has its own cookies, and Google's
  sign-in page opens outside it. So when signed out, the display shows a code and a QR code;
  open `/link` on your phone (or scan it), sign in, and enter the code. The display then gets
  its own session. Sessions slide, so a display in use never signs itself out.
- **Old Safari:** no UI library; every page is plain CSS that Safari 12 supports. (Mantine
  was removed: it crashed iOS 12 to a blank screen, and its CSS needs Safari 14+.) The build lowers syntax to Safari 12 and adds
  the missing APIs with `@vitejs/plugin-legacy`.
- **About and Privacy pages:** static HTML in `frontend/public/about/` and
  `frontend/public/privacy/`, which Google requires for the OAuth consent screen.

## Layout

Yarn workspaces:

| Folder | What |
|---|---|
| `shared/` | `@gcal/shared`: API types, query and pairing-code schemas |
| `backend/` | Hono API, bundled by tsup into one file, `backend/dist/server.js` |
| `frontend/` | Vite + React 19 with plain CSS modules, served by GitHub Pages |

## Development

```sh
yarn install
cp backend/.env.example backend/.env    # then fill in SESSION_KEY (command is in the file)
yarn dev                                 # backend :8792 + frontend http://localhost:3000/google-calendar-display/
```

The example `.env` runs without Google: "Sign in" logs you in as a fake user (`DEV_LOGIN`)
with five made-up calendars full of events. To try linking, open the display in one browser
profile and `http://localhost:3000/google-calendar-display/link` in another.

```sh
yarn lint        # eslint + prettier, all workspaces
yarn typecheck
yarn build
```

## Releasing

```sh
yarn ver:patch   # or ver:minor / ver:major
```

This bumps the root version and pushes a `vX.Y.Z` tag. CI then:

1. lints, typechecks and builds;
2. creates a GitHub Release with `backend-dist` and `frontend-dist` zips;
3. deploys `frontend/dist` to GitHub Pages;
4. builds the backend Docker image (`Dockerfile`) and pushes it to
   `ghcr.io/owenmoogk/google-calendar-display:vX.Y.Z` (and `:latest`);
5. SSHes to the server through the Cloudflare Tunnel and pipes `backend/deploy/compose.yaml`
   and a `secrets.env` built from this repo's secrets into `~/google-calendar-display/deploy.sh`
   (`backend/deploy/deploy.sh`), which installs them, pulls the image, restarts the
   container, checks `/healthz`, and rolls back if the check fails.

## One-time setup

### 1. Google Cloud OAuth client
Google requires a public home page and privacy policy before the app can leave "Testing":
- Home page: `https://owenmoogk.com/google-calendar-display/about/`
- Privacy policy: `https://owenmoogk.com/google-calendar-display/privacy/`

1. **Deploy the frontend** once (a `v*` tag), so both pages are live.
2. **Prove you own `owenmoogk.com`** in [Google Search Console](https://search.google.com/search-console),
   with the same Google account as the Cloud project (a Domain property, verified with a DNS
   TXT record).
3. In [Google Cloud Console](https://console.cloud.google.com/), create a project and enable
   the **Google Calendar API** (APIs & Services → Library).
4. **Google Auth Platform** (APIs & Services → OAuth consent screen → Get started): app name
   `Calendar Display` (it must match the home page), audience *External*, your contact email.
5. **Branding:** the home page and privacy policy URLs above, and the authorized domain
   `owenmoogk.com`. No logo needed.
6. **Data Access:** `openid`, `userinfo.email`, `userinfo.profile`,
   `calendar.calendarlist.readonly`, `calendar.events.readonly`.
7. **Audience → Publish app.** In "Testing", Google expires refresh tokens after 7 days and
   the display would sign itself out every week. The calendar scopes are "sensitive", so
   until Google reviews them, sign-in shows "Google hasn't verified this app" (Advanced → Go
   to …). That's fine for personal use (up to 100 users).
8. **Clients → Create client:** *Web application*, redirect URIs
   `https://gcal.owenmoogk.com/auth/callback` and `http://localhost:3000/auth/callback`.
   Copy the secret right away; Google shows it only once.

Put the **Client ID** in `GOOGLE_CLIENT_ID` in `backend/deploy/compose.yaml`, and the client
secret in the `GOOGLE_CLIENT_SECRET` repo secret.

### 2. Server (same box and pattern as ical-display)
```
~/google-calendar-display/
  compose.yaml   installed by each deploy (from backend/deploy/compose.yaml)
  .env           TAG=vX.Y.Z, APP_UID=, APP_GID= (the user that owns data/)
  secrets.env    installed by each deploy from GitHub secrets (chmod 600)
  deploy.sh      copy of backend/deploy/deploy.sh (the deploy key's forced command)
  data/          sessions.enc
```
```sh
mkdir -p ~/google-calendar-display/data && cd ~/google-calendar-display
cp <repo>/backend/deploy/deploy.sh . && chmod +x deploy.sh
printf 'TAG=\nAPP_UID=%s\nAPP_GID=%s\n' "$(id -u)" "$(id -g)" > .env
```
The container shares the host network and listens on `127.0.0.1:8792` (learn-mcp uses 8787,
the-compiler 8788, ical-display 8789, trip-prices 8790, nhl-fantasy 8791). `data/` only holds sessions; losing it just signs displays out.

Add a **new** deploy key to `~/.ssh/authorized_keys` (a forced command is per key):
```
command="/home/USER/google-calendar-display/deploy.sh",no-port-forwarding,no-agent-forwarding,no-X11-forwarding,no-pty ssh-ed25519 AAAA... google-calendar-display-deploy
```

### 3. Cloudflare
In the existing tunnel, add a public hostname `gcal.owenmoogk.com` → `http://localhost:8792`.

### 4. This repo's settings
- **Pages:** Source = *GitHub Actions*.
- **Secrets:** `DEPLOY_SSH_KEY` (the new key's private half), `DEPLOY_KNOWN_HOSTS`,
  `CF_ACCESS_CLIENT_ID`, `CF_ACCESS_CLIENT_SECRET`, `SESSION_KEY` (32 random bytes,
  base64) and `GOOGLE_CLIENT_SECRET`.
- **Variables:** `DEPLOY_HOST`, `DEPLOY_USER`

## Setting up the iPad

1. In Safari, open **https://owenmoogk.com/google-calendar-display/**.
2. Share → **Add to Home Screen**, then open it from the new icon. It runs full screen
   with no Safari bars.
3. It shows a code. On your phone, scan the QR code (or open `/link`), sign in with Google
   and enter the code. The calendar appears within a few seconds.
4. Tap the settings button to pick the view and calendars.
5. iPad Settings: **Display & Brightness → Auto-Lock → Never**, and keep it plugged in.
   To lock the iPad to the app, turn on **Accessibility → Guided Access** and triple-click
   the home button in the app.

In plain Safari (not from the home screen) there's also a full-screen button in the header,
on iPads whose Safari supports it.
