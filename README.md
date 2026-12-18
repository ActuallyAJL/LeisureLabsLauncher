# Leisure Labs HomePage

A phone-style home screen for the Leisure Labs web apps — an installable PWA
(TypeScript + React + Vite) hosted on Azure Static Web Apps.

See [PLAN.md](PLAN.md) for the roadmap and decisions.

## Develop

```powershell
npm install
npm run dev
```

## Deploy

Live: https://leisurelabs.org

Needs the Azure CLI, signed in to the `Leisure_Labs` subscription. The resource group
`rg-homepage-prod` must already exist — the subscription-wide deployment in the
`leisureLabsDeployment` repo creates it and also calls this app's Bicep.

Code deploys from GitHub Actions ([`deploy.yml`](.github/workflows/deploy.yml)) on every push to
`main`: tests, build, upload. It signs in to Azure with OIDC as the managed identity
`id-homepage-github-prod`, so GitHub holds no credentials, only the IDs the script writes.

```powershell
./scripts/deployAzure.ps1                   # Bicep infra + domain + settings + GitHub sign-in IDs
./scripts/deployAzure.ps1 -SkipInfra -Code  # emergency only: build + upload from this machine
```

Infrastructure lives in [`infra/main.bicep`](infra/main.bicep) (resource-group scope).

## Notifications

Account menu → *Turn on notifications*, then *Send me a test* (it arrives after 5 seconds, so there
is time to leave the app). On iPhone and iPad this only works in the app added to the Home Screen.

- [`public/push-sw.js`](public/push-sw.js) shows notifications and sets the icon badge.
- [`src/push.ts`](src/push.ts) turns them on and off for a device.
- [`api/src/push.js`](api/src/push.js) stores devices and sends (`notifyUser`).

Apps in a frame can't ask for notification permission, so the home page receives them for every app.

The server's keys (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`) and the `pushsubscriptions` table are
created by `./scripts/deployAzure.ps1`. The keys are made once and live only in the Static Web App's
settings; replacing them makes every device turn notifications on again.

## Install on a phone

Open the site URL, then:
- **iPhone (Safari):** Share → *Add to Home Screen*
- **Android (Chrome):** ⋮ → *Install app*
