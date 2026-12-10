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

Live: https://zealous-hill-0d3f1f10f.8.azurestaticapps.net

Needs the Azure CLI, signed in to the `Leisure_Labs` subscription.

```powershell
./scripts/deploy.ps1            # Bicep infra + site
./scripts/deploy.ps1 -SkipInfra # site only
```

Infrastructure lives in [`infra/main.bicep`](infra/main.bicep).

## Install on a phone

Open the site URL, then:
- **iPhone (Safari):** Share → *Add to Home Screen*
- **Android (Chrome):** ⋮ → *Install app*
