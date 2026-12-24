# Leisure Labs HomePage — Plan

A phone-style home screen, installable from the web, that launches the Leisure Labs
web apps hosted in Azure. Users in the Leisure Labs Entra tenant sign in; they can
**move** app icons around and the placement is remembered. No installing or deleting.

The old Expo prototype is preserved in git history (commit `ac9885d`).

---

## Decisions

| Topic | Choice | Why |
|---|---|---|
| Language / framework | **TypeScript + React 19 + Vite** | Fastest modern build tooling, best drag-and-drop ecosystem, same React skills as before. |
| Install on phone | **Progressive Web App** (`vite-plugin-pwa`) | "Add to Home Screen" from the browser on iOS and Android; no app store. Expo would mean shipping a heavy React Native web build just to end up as a PWA anyway. |
| Hosting | **Azure Static Web Apps (SWA)** | Global HTTPS hosting + built-in auth + built-in API (Functions). Free tier in Phase 0; Standard ($9/mo) from Phase 1. |
| Sign-in | SWA built-in auth with a **custom Entra ID provider locked to the Leisure Labs tenant** (Standard tier) | Auth is enforced at the edge for every route — nothing loads for people outside the tenant. No auth code in the app itself. |
| Access levels | **Entra app roles** → SWA roles | Everyone in the tenant gets basic access; roles control which apps a user sees. |
| Layout storage | `localStorage` (instant/offline) + **Azure Table Storage** via the SWA API | Pennies per month; follows the user across devices. |
| Apps registry | `apps.json` in this repo (name, icon, URL, allowed roles) | Adding an app = one entry + redeploy. |
| Running apps | Installed: full-screen in-app view (iframe) with a home bar. Browser: same tab | Feels like a phone. Apps must allow being framed by the home page. |
| Dummy apps | Tiny web apps on a **Linux App Service Free (F1)** plan | $0. Real "Azure Web Apps" so the launch path is tested for real. |
| Domain | **https://leisurelabs.org** (apex) on the existing Azure DNS zone in `rg-homePage`; apps on subdomains (`<app>.leisurelabs.org`) | Free managed HTTPS. Home + apps share one site, so app sign-in cookies work inside the home screen (Safari blocks cross-site iframe cookies). |
| Infrastructure | **`infra/main.bicep`** (resource-group scope) + `scripts/deployAzure.ps1`; code via `.github/workflows/deploy.yml` (OIDC) | One command deploys infra; every push to `main` deploys the site. Kept current as features land. |

### Cost target (< $20/month)

| Resource | Est. / month |
|---|---|
| Static Web App — Free (Phase 0) → Standard (Phase 1+) | $0 → $9 |
| Storage account (Table Storage, tiny) | < $0.10 |
| App Service plan F1 (dummy apps) | $0 |
| Budget alert at $20 (Bicep) | $0 |
| **Total** | **≈ $9–10** |

---

## Phase 0 — Something on my phone

- [x] Remove the Expo scaffold
- [x] Vite + React + TypeScript project
- [x] PWA: manifest, icons, service worker, iOS standalone meta tags
- [x] Static home screen: wallpaper, responsive icon grid, dock, two placeholder icons, safe-area insets
- [x] `infra/main.bicep`: resource group + Static Web App (Free) + $20 monthly budget alert
- [x] `scripts/deployAzure.ps1`: Bicep → build → upload
- [x] Deploy to the **Leisure_Labs** subscription — live at https://leisurelabs.org
- [x] `leisurelabs.org` → Static Web App (alias A + `_dnsauth` TXT in Bicep; domain registration in `deployAzure.ps1`)
- [ ] Open the URL on the phone → Add to Home Screen → launches full-screen

## Phase 1 — Tenant sign-in

Design: the page shell is public but shows only a **black screen with a grey lock**.
Tapping the lock signs in via SWA built-in auth (custom Entra provider, single tenant).
Everything behind it lives under `/data/*` (and later `/api/*`), which SWA only serves
to signed-in users. GitHub/Twitter built-in logins are blocked so "authenticated" can
only mean "signed in through our tenant".

- [x] Entra app registration (single tenant) in Bicep (`modules/appRegistration.bicep`, Graph extension)
- [x] Client secret created once by `deployAzure.ps1`, stored only in SWA app settings
- [x] SWA → Standard; custom Entra provider in `staticwebapp.config.json`
- [x] Lock screen (black, grey padlock) → sign in → home; app list moved to protected `/data/apps.json`
- [x] Account button: signed-in name + sign-out
- [x] Verified locally with the SWA emulator (lock → mock sign-in → home → sign-out → lock; `/data` 401 when signed out)
- [x] Deployed to https://leisurelabs.org (Standard tier; lock screen live; `/data` 401 and GitHub login 404 when signed out; sign-in redirects to the Leisure_Labs tenant)
- [x] Real sign-in with a tenant account completes and shows the home screen (owner confirmed)
- [x] Works on the owner's phone in the browser and installed to the home screen; sign-out works
- [ ] Confirm an account outside the tenant is refused

## Phase 2 — Move apps and remember placement  ← *current*

Layout model (`src/layout.ts`): the grid is **one list of slots in reading order**
(left → right, then top → bottom), so slot N means the same on a 4-column phone and an
8-column desktop; blanks are kept. The dock is 4 fixed slots.
Rules: a removed app **leaves a blank**; a new app takes the **first blank in reading
order** (else goes at the end); dropping on a blank moves, dropping on an app swaps.

- [x] Layout model + reconcile rules, unit-tested (`tests/layout.test.ts`)
- [x] Long-press (or account menu → *Edit home screen*) → jiggle mode; drag to move/swap; dock; Done / Esc / tap wallpaper
- [x] Touch, mouse and keyboard (arrow keys move the focused app in edit mode)
- [x] Save to `localStorage` per user (instant + offline)
- [x] API `GET/PUT /api/layout` (SWA managed Function, `api/`) → Table Storage `layouts` (storage account in Bicep); unit-tested
- [x] Server copy wins on load; edits save locally at once and to the server ~0.6 s later
- [x] Verified locally in the emulator (drag to dock, drag to blank, keyboard swap, reload keeps layout, 4 vs 8 columns)
- [ ] Deployed; layout follows the owner between phone and computer
- [ ] Pages (swipe between screens) — deferred until there are enough apps to need them

## Phase 3 — Real apps and launching

- [x] `apps.json` registry (protected, `public/data/apps.json`): **NickTV**, **Anansi**,
      **Notes**, **Suggestions**, **Web of Trust**, **Messenger** → `https://<app>.leisurelabs.org`
      (placeholder icons)
- [x] Repo, "Coming soon" page and Bicep for each app (Static Web Apps, Free plan); listed in the
      `leisureLabsDeployment` README
- [x] Deploy each app to its subdomain
- [x] App view (`src/AppView.tsx`): in the installed app, a full-screen iframe with a home bar (tap,
      swipe up, or the phone's back gesture). In a browser the app opens in the same tab.
      Sign-in pages that refuse to be framed (Discord, Microsoft) must open in the top window, then
      return to `https://leisurelabs.org/?app=<id>`
- [ ] NickTV in the app view: it is `"framed": false` in `apps.json` (opens in a browser view) because
      its Discord sign-in runs in its own window. Fix in the NickTV overhaul, then drop the flag
- [ ] Apps send `Content-Security-Policy: frame-ancestors https://leisurelabs.org` so they can be framed

## Notifications

The home page receives notifications for every app (a framed app can't ask for permission itself).

- [x] Turn on/off per device, *Send me a test*, badge on the app icon (see README)
- [x] Deployed; works with the app closed on the owner's iPhone (sound and icon badge included) and
      on Windows/Chrome

Next, in this order. Start when an app (probably Messenger) has something to send:

1. [ ] **Other apps can send.** Their servers notify a user through the home page's API
       (`notifyUser` in `api/src/push.js`). Decide how it recognises our own apps, so nobody else can
       send, and how an app names the user to notify.
2. [ ] **Tapping opens the right app.** The message carries the app's id and `public/push-sw.js` opens
       `/?app=<id>`. That link works only in the installed app today; a browser needs handling too, and
       so does a home page that is already open.
3. [ ] **Unread badges on the tiles**, with the app icon showing the total. Needs unread counts kept on
       the server (the test always sends 1).
4. [ ] **Mute switch per app**, inside Leisure Labs: the phone sees a single app, so its own settings
       can't mute just one of ours.

Not possible from a web app: custom notification sounds, or ringing like a phone call.

## Phase 4 — Access levels and polish

- [ ] Entra app roles (e.g. `Home.User`, `Home.Admin`); per-app `allowedRoles`
- [ ] SWA roles function maps token roles → SWA roles; hide apps the user can't open
- [ ] "New version available" prompt; offline screen
- [x] GitHub Actions deploy on push to `main` (OIDC, no stored credentials)

---

## Open questions (decide when we get there)

- **Domain auto-renew is OFF** for `leisurelabs.org` (expires 2027-06-10). Turn it on
  in the portal (App Service Domain → Renewal) or set a reminder.
- **Who besides you** will be in the tenant, and should they see every app?
