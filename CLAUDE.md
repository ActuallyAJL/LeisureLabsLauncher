# HomePage

Azure deployment follows the umbrella strategy in [`..\CLAUDE.md`](../CLAUDE.md).

- `infra\main.bicep` (RG scope → `rg-homepage-prod`): Static Web App `stapp-homepage-prod`
  (**Standard**, ~$9/mo, for sign-in limited to the owner's Entra tenant), storage
  `sthomepageprod002` (`layouts` table), the apex A/TXT records in the shared zone, and the
  Entra app registration `homepage-auth-prod` (Graph extension).
- `scripts\deployAzure.ps1`: Bicep → apex domain registration (two-pass TXT token) → app
  settings (`AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET` created once, `LAYOUT_STORAGE`) → build,
  test, `swa deploy` with the managed `api\`. `-SkipBicep` (root already deployed),
  `-SkipInfra` (code only), `-SkipCode`.
