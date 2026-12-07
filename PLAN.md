# Plan: google-calendar-display

Goal: a read-only, always-up-to-date Google Calendar wall display for an old iPad (iOS 12–14),
at **owenmoogk.com/google-calendar-display/**. You sign in with Google and it shows **all** your
calendars in a Google-Calendar-like layout, with day / week / upcoming / two-week / month views.
It refreshes on its own and runs full screen from the home screen. It is built like
ical-display: Yarn workspaces, a Hono backend in Docker deployed on a `v*` tag, and the frontend
on GitHub Pages.

Decisions so far:

- **iPad runs iOS 12–14.** This shapes the frontend build and styling (see §4).
- **Weeks start on Sunday** (Sun–Sat).
- **Display settings are per device** (localStorage): view, hidden calendars and hours shown.
  The iPad and your phone can each show something different.
- **Hosting:** backend `gcal.owenmoogk.com` on `127.0.0.1:8790`, image
  `ghcr.io/owenmoogk/google-calendar-display`, workspaces `@gcal/shared`, `@gcal/backend` and
  `@gcal/frontend`.
- **No editing.** It only reads calendars.

## 1. Repo layout (same as ical-display / the-compiler)

| Folder | What |
|---|---|
| `shared/` | `@gcal/shared`: zod schemas and API types (calendar, event, `Me`, pairing) |
| `backend/` | Hono API, bundled by tsup into one file, `backend/dist/server.js` |
| `frontend/` | Vite + React 19 + Mantine 8, served by GitHub Pages |

Copied as-is in spirit from ical-display (names changed): root `package.json` scripts (`dev`,
`build`, `lint`, `typecheck`, `test`, `ver:*`), `tsconfig.base.json`, `eslint.config.mjs`,
`.prettierrc`, `.gitignore`, `.dockerignore`, `.gitattributes`, `Dockerfile`, `.github/workflows/ci.yml`,
`backend/deploy/{compose.yaml,deploy.sh}`, `backend/tsup.config.ts`, `backend/.env.example`,
`frontend/{vite.config.ts,postcss.config.cjs,public/404.html,index.html}`, `cssVariableResolver.ts`,
`theme.ts`, `main.css`, `globals.d.ts`, `.claude/launch.json`. Same code style: no type annotations
where inference covers it, `consistent-type-imports`, strictTypeChecked, prettier.

## 2. Backend

### Copied from ical-display, adapted to Google
- `config.ts`: zod env. `GITHUB_APP_*` is replaced by `GOOGLE_CLIENT_ID` and
  `GOOGLE_CLIENT_SECRET`. Keeps `DEV_LOGIN` (localhost only), `SESSION_KEY` and `DATA_DIR`.
- `http.ts`: error handler and zod validators. `GithubError` becomes `GoogleError`, and a Google
  401 means "sign in again".
- `app.ts`: `/healthz`, CORS + CSRF pinned to the frontend origin, body limit, typed `AppType`.
- `auth/sessions.ts`: the AES-256-GCM encrypted `sessions.enc`. Tokens never reach the browser.

### Google OAuth (`auth/google.ts`, `auth/routes.ts`)
- `/auth/login` → Google consent with `access_type=offline` and `prompt=consent` (to get a
  refresh token), plus `state` with a cookie check (same as now).
- Scopes: `openid email profile`, `calendar.calendarlist.readonly` and
  `calendar.events.readonly`. These are the narrowest read-only scopes; it can't read Gmail,
  Drive, etc.
- `/auth/callback` → exchanges the code, reads the user from the `id_token` / userinfo.
- `/auth/me`, `/auth/logout`. The access token is refreshed automatically 5 min before expiry,
  with concurrent refreshes deduplicated (the same pattern as the GitHub one).
- **Accounts and sessions are separate records**: `accounts` (Google `sub` → tokens) and
  `sessions` (cookie id → `sub`). A paired iPad and your phone then share one Google token, and
  logout revokes the Google token only when the account's last session goes.
- **Sliding expiry**: each use pushes the session out another 180 days, so the display never
  logs itself out.

### Pairing a display (`auth/pair.ts`), needed because of the iOS home-screen app
A home-screen web app on iOS has its **own cookie jar**, and navigating to accounts.google.com
throws you out of it into Safari. A sign-in done there doesn't reach the full-screen app.
So the display signs in like a TV:
1. On the iPad, the app shows **"Link this display"**: a short code (`K7Q-4MD`) and a QR code.
   Behind it is `POST /auth/pair` → `{ pairId, code }`, valid for 10 min, rate limited.
2. On your phone, scan the QR or open `/link`, sign in with Google if needed, and confirm the code
   (`POST /auth/pair/approve`, signed in).
3. The iPad polls `GET /auth/pair/:pairId` every 3 s. Once the code is approved, that response
   sets a new session cookie **in the iPad app's own cookie jar** and the display loads.

Plain "Sign in with Google" still works in normal browsers.

### Calendar API (`calendars/google.ts`, `calendars/routes.ts`), all behind `tools.required`
| Method + path | What |
|---|---|
| `GET /api/calendars` | `calendarList` (all pages): id, name, colors, primary, Google's own `selected` and `hidden` flags |
| `GET /api/calendars/:id/events?start&end` | `events.list` with `singleEvents=true`, all pages, cancelled events dropped, normalized to `{ id, title, start, end, allDay, location, description, color? }` |
| `GET /api/colors` | Google's event color palette, so events given their own color show it |

- All-day events stay as `YYYY-MM-DD` strings so time zones can't shift them a day. Timed events
  are ISO strings with an offset.
- A small in-memory cache (60 s, keyed by account + calendar + range) means several screens and
  reloads don't use up Google's quota.
- `DEV_LOGIN`: a fake account with ~5 fake calendars and generated events (recurring, all-day,
  multi-day, overlapping) around today. The whole UI then runs locally without Google.

## 3. Frontend features

### Views (all with a Google-Calendar-like look)
| View | Range | Layout |
|---|---|---|
| Day | today | time grid, 1 column |
| Week | Sun–Sat containing today | time grid, 7 columns |
| Upcoming | yesterday, today, +5 days | time grid, 7 columns (yesterday dimmed) |
| Two weeks | this calendar week + next (Sun–Sat ×2) | month-style grid, 2 rows |
| Month | calendar month, 5–6 week rows | month-style grid |

- **Time grid**: an all-day / multi-day row on top, then hour rows. Overlapping events are laid
  out side by side like Google, with a red "now" line. Default hours shown are **7:00–22:00,
  fitted to the screen height with no scrolling**, since nobody scrolls a wall display. The
  range is a setting, and events outside it are pinned to the top or bottom edge.
- **Month grid**: multi-day events as bars spanning days (wrapping at week rows), timed
  events as dot + time + title, and "+N more" when a cell is full. Today is highlighted; other
  months' days are dimmed.
- The grids are **custom-built**, not react-big-calendar. RBC has no "upcoming" or "two-week"
  view, and doing the layout myself lets me keep the CSS to what iOS 12 supports.
- Tapping an event opens its details: time, calendar, location, description (links shown).

### Controls
- Header: date range title, prev / today / next, view switcher, clock, and a settings button.
- **Settings panel**: view, calendar toggles (each calendar with its Google color, plus all /
  none; defaults to Google's own "selected" calendars), hours range, refresh interval,
  light / dark theme, sign out. All stored in localStorage, per device.
- **Auto-hide**: on the iPad the controls fade out after 30 s without a touch; tap anywhere to
  bring them back.
- **Back to today** after 2 min idle, if you navigated away.

### Staying current (the actual point)
- Events re-fetched every 5 min (setting), the calendar list every hour, and both when the
  page becomes visible again.
- The day rolls over at midnight (the view moves, "today" moves). The "now" line ticks every
  minute.
- **Full page reload at ~3:00 a.m. daily**, which picks up new deploys and clears any slow
  memory growth in old Safari.
- If a fetch fails, the last good events stay up with a small "Last updated 10:42" badge.
  If the session is gone, the pairing screen comes back.

## 4. Old iPad support (iOS 12–14)

### Build
- `@vitejs/plugin-legacy` with targets `ios >= 12, safari >= 12` and `modernPolyfills: true`.
  iOS 12 loads ES modules, so it gets the modern bundle, with syntax lowered (Vite
  `build.target: ['safari12', 'ios12']`) and APIs it lacks polyfilled (`Object.fromEntries`,
  `AbortController`, `globalThis`, etc.).
- No `ResizeObserver` (iOS 13.4+): sizes are re-measured on window resize/orientation instead.
- `100vh` is wrong on iOS, so the app height comes from `window.innerHeight` into a CSS variable.

### Styling
- **Mantine 8's CSS relies on `:where()` (Safari 14+) and flex `gap` (Safari 14.1+)**. On iOS 12–13
  Mantine components render largely unstyled. So:
  - **Mantine is used for the pages you use from a phone or laptop**: the sign-in landing page,
    `/link` (confirm a display), the user menu, notifications, theme and color variables.
  - **What the iPad shows is plain CSS modules** using only what Safari 12 supports (flexbox
    with margins instead of `gap`, no `:where`, no `aspect-ratio`, no `inset`): the display, its
    header and settings panel, the event popup and the pairing screen. Same file conventions as
    `HeaderMenu.module.css` / `CalendarView.module.css`.
  - If the iPad is actually on **iOS 14.5+**, I can move the settings panel and popups to
    Mantine as well. Check Settings → General → About.

### Full screen (what's possible on iPad Safari)
1. **Add to Home Screen as a web app**: this is the real fix, and it works on every iOS
   version. `apple-mobile-web-app-capable`, a `black-translucent` status bar,
   `apple-touch-icon`, a `manifest.webmanifest` with `display: standalone`, and
   `viewport-fit=cover` with safe-area padding. Launched from the icon, there's no Safari UI
   at all. Pairing (above) is what makes sign-in work there.
2. **Fullscreen API button** (`webkitRequestFullscreen`, which iPad Safari 12+ has for
   elements). It's shown only when the call is available, for when you're in plain Safari.
3. No rubber-band scrolling or zoom: `user-scalable=no`, and `touchmove` is blocked outside the
   scrollable panels (iOS 12 has no `overscroll-behavior`).
4. README tips: Auto-Lock → Never, and **Guided Access** (triple-click home) to lock the iPad to
   the app.

## 5. Docker and deploy (same as ical-display)
- `Dockerfile`: the same two-stage `node:22-alpine` build, exposing 8790.
- `backend/deploy/compose.yaml`: project `google-calendar-display`, host network
  `127.0.0.1:8790`, `./data:/data` (only `sessions.enc` now, since there's no calendar data
  to keep), read-only root, `cap_drop: ALL`, healthcheck, `PUBLIC_URL=https://gcal.owenmoogk.com`,
  `FRONTEND_URL=https://owenmoogk.com/google-calendar-display/`, and `GOOGLE_CLIENT_ID` (not secret).
- `backend/deploy/deploy.sh`: the same script, with `PORT=8790` and the new image name.
- `ci.yml`: the same jobs (build, test, image, release with zips, Pages, backend deploy over
  the Cloudflare tunnel). The secrets bundle has `SESSION_KEY` and `GOOGLE_CLIENT_SECRET`.

## 6. One-time setup (written up in the README)
1. **Google Cloud project** → enable the Google Calendar API → OAuth consent screen (External)
   with the two calendar read-only scopes → OAuth client (Web) with redirect
   `https://gcal.owenmoogk.com/auth/callback` and `http://localhost:3000/auth/callback`.
   **Set the publishing status to "In production"**: in "Testing", Google expires refresh
   tokens after 7 days and the display would sign itself out every week. Unverified, it
   shows a "Google hasn't verified this app" screen at sign-in (click Advanced → continue),
   which is fine for personal use (up to 100 users).
2. Server: `~/google-calendar-display/{data,.env,deploy.sh}` and a new deploy key with a forced command.
3. Cloudflare tunnel: `gcal.owenmoogk.com` → `http://localhost:8790`.
4. Repo secrets and variables: `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS`, `CF_ACCESS_CLIENT_ID`,
   `CF_ACCESS_CLIENT_SECRET`, `SESSION_KEY`, `GOOGLE_CLIENT_SECRET`; vars `DEPLOY_HOST`, `DEPLOY_USER`.
   Pages source = GitHub Actions.

## 7. Order of work
1. Scaffold the workspaces and all tooling (eslint, prettier, tsconfigs, scripts) until
   `yarn lint` and `yarn typecheck` pass.
2. `shared/` schemas and types.
3. Backend: config, sessions + accounts, Google OAuth, pairing, calendar/event routes, cache,
   `DEV_LOGIN` fixtures.
4. Frontend: session, API client, sign-in and `/link` pages (Mantine), pairing screen, display
   shell (header, settings, auto-hide, refresh loop), time grid (day/week/upcoming), month
   grid (two-week/month), event popup, legacy build and full-screen meta.
5. Dockerfile, compose, deploy.sh, CI, README, `.claude/launch.json`.
6. Check: `yarn lint`, `yarn typecheck`, `yarn build`, `docker build`, and a local run with
   `DEV_LOGIN` in the browser pane at iPad size, going through every view, toggles, pairing
   with two browser tabs, and the midnight rollover (by faking the clock). **I can't test on
   real iOS 12 Safari from here.** That check, and real Google sign-in (it needs your OAuth
   client), are for you.

## Open points (defaults chosen, say if you want otherwise)
- The pairing flow (instead of only "Sign in with Google") is the biggest extra piece, and it's
  what makes the home-screen full-screen app sign in at all.
- Light theme by default, dark as a setting.
- Events from calendars you've **hidden** in Google (not just unselected) are still listed in
  settings, but off by default.
- No `react-big-calendar` dependency. The views are custom, as explained in §3.
