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
| Running apps | Full-screen in-app view (iframe) with a "home" button; falls back to a new window | Feels like a phone. Apps must allow being framed by the home page. |
| Dummy apps | Tiny web apps on a **Linux App Service Free (F1)** plan | $0. Real "Azure Web Apps" so the launch path is tested for real. |
| Domain | **https://leisurelabs.org** (apex) on the existing Azure DNS zone in `rg-homePage`; apps on subdomains (`<app>.leisurelabs.org`) | Free managed HTTPS. Home + apps share one site, so app sign-in cookies work inside the home screen (Safari blocks cross-site iframe cookies). |
| Infrastructure | **`infra/main.bicep`** (subscription scope) + `scripts/deploy.ps1` | One command deploys infra + site. Kept current as features land. |

### Cost target (< $20/month)

| Resource | Est. / month |
|---|---|
| Static Web App — Free (Phase 0) → Standard (Phase 1+) | $0 → $9 |
| Storage account (Table Storage, tiny) | < $0.10 |
| App Service plan F1 (dummy apps) | $0 |
| Budget alert at $20 (Bicep) | $0 |
| **Total** | **≈ $9–10** |

---

## Phase 0 — Something on my phone  ← *current*

- [x] Remove the Expo scaffold
- [x] Vite + React + TypeScript project
- [x] PWA: manifest, icons, service worker, iOS standalone meta tags
- [x] Static home screen: wallpaper, responsive icon grid, dock, two placeholder icons, safe-area insets
- [x] `infra/main.bicep`: resource group + Static Web App (Free) + $20 monthly budget alert
- [x] `scripts/deploy.ps1`: Bicep → build → upload
- [x] Deploy to the **Leisure_Labs** subscription — live at https://zealous-hill-0d3f1f10f.8.azurestaticapps.net
- [ ] `leisurelabs.org` → Static Web App (alias A + `_dnsauth` TXT in Bicep; domain registration in `deploy.ps1`)
- [ ] Open the URL on the phone → Add to Home Screen → launches full-screen

## Phase 1 — Tenant sign-in

- [ ] Entra app registration (single tenant) + client secret
- [ ] SWA → Standard; custom Entra provider; `staticwebapp.config.json` requires sign-in on every route
- [ ] Sign-in redirect works inside the installed PWA (iOS and Android)
- [ ] Show the signed-in user; sign-out
- [ ] Confirm an account outside the tenant is refused

## Phase 2 — Move apps and remember placement

- [ ] Layout model: pages × grid slots + dock
- [ ] Long-press → edit ("jiggle") mode; drag to reposition; drag between pages; Done
- [ ] Touch, mouse and keyboard support
- [ ] Save to `localStorage`
- [ ] API `GET/PUT /api/layout` → Table Storage (storage account added to Bicep)
- [ ] Reconcile saved layouts when apps are added to / removed from the registry

## Phase 3 — Dummy apps and launching

- [ ] `apps.json` registry
- [ ] Bicep: App Service plan (F1, Linux) + two dummy web apps on `*.leisurelabs.org` subdomains
- [ ] App view: full-screen iframe + home button / swipe; new-window fallback
- [ ] Dummy apps send `Content-Security-Policy: frame-ancestors` allowing the home page

## Phase 4 — Access levels and polish

- [ ] Entra app roles (e.g. `Home.User`, `Home.Admin`); per-app `allowedRoles`
- [ ] SWA roles function maps token roles → SWA roles; hide apps the user can't open
- [ ] "New version available" prompt; offline screen
- [ ] GitHub Actions deploy on push to `main`

---

## Open questions (decide when we get there)

- **Domain auto-renew is OFF** for `leisurelabs.org` (expires 2027-06-10). Turn it on
  in the portal (App Service Domain → Renewal) or set a reminder.
- **F1 subdomains:** App Service Free (F1) can't bind custom domains. Dummy apps on
  `*.leisurelabs.org` need either Basic B1 (~$13/mo, too close to budget) or hosting
  as Static Web Apps (Free allows custom domains). Decide in Phase 3.
- **Who besides you** will be in the tenant, and should they see every app?
