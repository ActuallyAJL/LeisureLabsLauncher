<#
.SYNOPSIS
  Deploys the Leisure Labs home page: its Azure infrastructure (infra/main.bicep), the
  leisurelabs.org apex domain, app settings, and the GitHub values CI signs in with.
  Code deploys through GitHub Actions (.github/workflows/deploy.yml) on push to main;
  -Code deploys from this machine instead, for emergencies only (it ships whatever is on disk).
  The resource group rg-homepage-prod must already exist (the root deployment in
  ../deployment creates it); this script refuses to run otherwise.

.EXAMPLE
  ./scripts/deployAzure.ps1                   # infra + domain + settings + GitHub values
  ./scripts/deployAzure.ps1 -SkipBicep        # root already deployed the Bicep; do the rest
  ./scripts/deployAzure.ps1 -SkipInfra -Code  # emergency: build + upload from this machine
#>
param(
  [switch]$SkipBicep,
  [switch]$SkipInfra,
  [switch]$Code,
  [string]$Subscription = 'Leisure_Labs',
  [string]$Domain = 'leisurelabs.org',
  [string]$Repo = 'ActuallyAJL/LeisureLabsLauncher',
  [string]$GitHubUser = 'ActuallyAJL'
)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true

$rg = 'rg-homepage-prod'
$site = 'stapp-homepage-prod'
$deployment = 'homepage-infra-prod'   # Same name the root deployment uses for this module.

Push-Location (Split-Path $PSScriptRoot -Parent)
try {
  $tools = @('az') + ($SkipInfra ? @() : @('gh')) + ($Code ? @('npm', 'npx') : @())
  foreach ($tool in $tools) {
    if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) {
      throw "'$tool' is not on PATH. Install it (or add Node's folder to PATH) and re-run."
    }
  }

  az account set --subscription $Subscription
  az account get-access-token --query expiresOn -o tsv *> $null
  if ($LASTEXITCODE -ne 0) {
    throw "Azure CLI sign-in is missing or expired. Run 'az login', then re-run."
  }
  if ((az group exists --name $rg) -ne 'true') {
    throw "Resource group $rg doesn't exist. Run ../deployment/deployAzure.ps1 first."
  }

  # Returns the custom-domain entry on the Static Web App, or $null if absent.
  function Get-CustomDomain {
    $PSNativeCommandUseErrorActionPreference = $false
    $json = az staticwebapp hostname show --name $site --resource-group $rg --hostname $Domain -o json 2>$null
    if ($LASTEXITCODE -ne 0 -or -not $json) { return $null }
    return $json | ConvertFrom-Json
  }

  function Invoke-Bicep([string]$Token) {
    Write-Host '==> Deploying infrastructure (infra/main.bicep)' -ForegroundColor Cyan
    az deployment group create --resource-group $rg --name $deployment `
      --template-file infra/main.bicep --parameters apexValidationToken=$Token -o none
  }

  # Secrets go straight from az into the SWA settings: never printed or written to disk.
  #  - AZURE_CLIENT_ID / AZURE_CLIENT_SECRET: sign-in (referenced by staticwebapp.config.json).
  #    The secret is created once per app registration.
  #  - LAYOUT_STORAGE: Table Storage connection for the API (layouts, notification devices).
  #  - VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY: identify this site to the push notification services.
  #    Created once: replacing them makes every device turn notifications on again.
  function Set-SiteSettings {
    $out = az deployment group show --resource-group $rg --name $deployment `
      --query properties.outputs -o json | ConvertFrom-Json
    $clientId = $out.authClientId.value
    $current = (az staticwebapp appsettings list --name $site --resource-group $rg -o json | ConvertFrom-Json).properties
    $settings = @()

    $storage = az storage account show-connection-string --name $out.storageAccountName.value `
      --resource-group $rg --query connectionString -o tsv
    if ($current.LAYOUT_STORAGE -ne $storage) { $settings += "LAYOUT_STORAGE=$storage" }

    if ($current.AZURE_CLIENT_ID -ne $clientId) { $settings += "AZURE_CLIENT_ID=$clientId" }
    if (-not $current.AZURE_CLIENT_SECRET -or $current.AZURE_CLIENT_ID -ne $clientId) {
      Write-Host '==> Creating sign-in client secret (stored only in SWA app settings)' -ForegroundColor Cyan
      $secret = az ad app credential reset --id $clientId --append --display-name $site `
        --years 2 --query password -o tsv --only-show-errors
      $settings += "AZURE_CLIENT_SECRET=$secret"
    }
    if (-not $current.VAPID_PUBLIC_KEY -or -not $current.VAPID_PRIVATE_KEY) {
      Write-Host '==> Creating push notification keys (stored only in SWA app settings)' -ForegroundColor Cyan
      $ec = [Security.Cryptography.ECDsa]::Create([Security.Cryptography.ECCurve+NamedCurves]::nistP256)
      $key = $ec.ExportParameters($true)
      $encode = { param([byte[]]$Bytes) [Convert]::ToBase64String($Bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_') }
      $settings += "VAPID_PUBLIC_KEY=$(& $encode (@([byte]4) + $key.Q.X + $key.Q.Y))"
      $settings += "VAPID_PRIVATE_KEY=$(& $encode $key.D)"
    }
    if ($settings) {
      az staticwebapp appsettings set --name $site --resource-group $rg --setting-names @settings -o none
      Write-Host "    Updated: $(($settings | ForEach-Object { $_.Split('=')[0] }) -join ', ')"
    }
  }

  # CI signs in with OIDC as id-homepage-github-prod, so GitHub holds only IDs (as secrets,
  # purely to mask them in public logs). Values are piped to gh so they never hit a command line.
  function Set-GitHubSettings {
    Write-Host "==> Setting GitHub Actions sign-in values on $Repo" -ForegroundColor Cyan
    $clientId = az deployment group show --resource-group $rg --name $deployment `
      --query properties.outputs.ciClientId.value -o tsv
    $env:GH_TOKEN = gh auth token --user $GitHubUser
    try {
      $clientId | gh secret set AZURE_CLIENT_ID --repo $Repo
      az account show --query tenantId -o tsv | gh secret set AZURE_TENANT_ID --repo $Repo
      az account show --query id -o tsv | gh secret set AZURE_SUBSCRIPTION_ID --repo $Repo
    } finally {
      Remove-Item Env:GH_TOKEN -ErrorAction SilentlyContinue
    }
  }

  if (-not $SkipInfra) {
    # Bicep can't register an apex domain on SWA by itself: the TXT validation token only
    # exists after the domain is added. So: deploy with the token if the domain is already
    # registered, otherwise register it and redeploy with the token it issues.
    $cd = Get-CustomDomain
    if (-not $SkipBicep -or ($cd -and $cd.status -ne 'Ready')) {
      Invoke-Bicep -Token ($cd.validationToken ?? '')
    }

    if (-not $cd) {
      Write-Host "==> Registering $Domain on the Static Web App" -ForegroundColor Cyan
      az staticwebapp hostname set --name $site --resource-group $rg --hostname $Domain `
        --validation-method dns-txt-token --no-wait | Out-Null
      for ($i = 0; $i -lt 24 -and -not $cd.validationToken; $i++) {
        Start-Sleep 5
        $cd = Get-CustomDomain
      }
      if (-not $cd.validationToken) { throw "No validation token issued for $Domain." }
      Invoke-Bicep -Token $cd.validationToken
    }

    if ($cd.status -ne 'Ready') {
      Write-Host "==> Waiting for $Domain validation + HTTPS certificate (can take 5-15 min)" -ForegroundColor Cyan
      for ($i = 0; $i -lt 60; $i++) {
        $cd = Get-CustomDomain
        if ($cd.status -in 'Ready', 'Failed') { break }
        Start-Sleep 15
      }
      Write-Host "    $Domain status: $($cd.status) $($cd.errorMessage)"
    }

    Set-SiteSettings
    Set-GitHubSettings
  }

  if ($Code) {
    Write-Host '==> Building site + API' -ForegroundColor Cyan
    npm ci
    npm ci --prefix api --omit=dev
    npm test
    npm run build

    Write-Host '==> Uploading site + API' -ForegroundColor Cyan
    # Token goes through an env var so it never appears on a command line.
    $env:SWA_CLI_DEPLOYMENT_TOKEN = az staticwebapp secrets list --name $site --resource-group $rg --query properties.apiKey -o tsv
    try {
      npx swa deploy ./dist --api-location ./api --api-language node --api-version 22 --env production
    } finally {
      Remove-Item Env:SWA_CLI_DEPLOYMENT_TOKEN -ErrorAction SilentlyContinue
    }
  }

  $default = az staticwebapp show --name $site --resource-group $rg --query defaultHostname -o tsv
  Write-Host "==> HomePage: https://$Domain (also https://$default)" -ForegroundColor Green
} finally {
  Pop-Location
}
