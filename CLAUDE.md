# HomePage

Azure deployment follows the umbrella strategy in [`..\CLAUDE.md`](../CLAUDE.md).

- `infra\main.bicep` (RG scope → `rg-homepage-prod`): Static Web App `stapp-homepage-prod`
  (**Standard**, ~$9/mo, for sign-in limited to the owner's Entra tenant), storage
  `sthomepageprod002` (`layouts` and `pushsubscriptions` tables), the apex A/TXT records in the shared zone, and the
  Entra app registration `homepage-auth-prod` (Graph extension).
- `scripts\deployAzure.ps1`: Bicep → apex domain registration (two-pass TXT token) → app
  settings (`AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET` created once, `LAYOUT_STORAGE`, `VAPID_*` push keys created once) → GitHub
  secrets `AZURE_CLIENT_ID/TENANT_ID/SUBSCRIPTION_ID` (CI identity IDs). `-SkipBicep` (root
  already deployed), `-SkipInfra`, `-Code` (emergency local build + `swa deploy`).
- **Code:** CI, `.github\workflows\deploy.yml` on push to `main`: test → build → `swa deploy`
  with a token fetched per run. OIDC identity `id-homepage-github-prod` (Contributor on the
  SWA only).
