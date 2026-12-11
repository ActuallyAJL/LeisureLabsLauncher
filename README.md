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
`leisure_labs_deployment` repo creates it and also calls this app's Bicep.

Code deploys from GitHub Actions ([`deploy.yml`](.github/workflows/deploy.yml)) on every push to
`main`: tests, build, upload. It signs in to Azure with OIDC as the managed identity
`id-homepage-github-prod`, so GitHub holds no credentials, only the IDs the script writes.

```powershell
./scripts/deployAzure.ps1                   # Bicep infra + domain + settings + GitHub sign-in IDs
./scripts/deployAzure.ps1 -SkipInfra -Code  # emergency only: build + upload from this machine
```

Infrastructure lives in [`infra/main.bicep`](infra/main.bicep) (resource-group scope).

## Install on a phone

Open the site URL, then:
- **iPhone (Safari):** Share → *Add to Home Screen*
- **Android (Chrome):** ⋮ → *Install app*
