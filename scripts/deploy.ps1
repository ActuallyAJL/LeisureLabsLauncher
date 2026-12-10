<#
.SYNOPSIS
  Deploys the Leisure Labs home page: Azure infrastructure (Bicep), the
  leisurelabs.org custom domain, then the built site.

.EXAMPLE
  ./scripts/deploy.ps1            # infra + domain + site
  ./scripts/deploy.ps1 -SkipInfra # site only (faster)
#>
param(
  [switch]$SkipInfra,
  [string]$Subscription = 'Leisure_Labs',
  [string]$Location = 'eastus2',
  [string]$Domain = 'leisurelabs.org'
)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$root = Split-Path $PSScriptRoot -Parent
Set-Location $root

foreach ($tool in 'az', 'npm', 'npx') {
  if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) {
    throw "'$tool' is not on PATH. Install it (or add Node's folder to PATH) and re-run."
  }
}

Write-Host "==> Azure subscription: $Subscription" -ForegroundColor Cyan
az account set --subscription $Subscription
# Fail fast with a clear message if the CLI sign-in has expired.
az account get-access-token --query expiresOn -o tsv *> $null
if ($LASTEXITCODE -ne 0) {
  throw "Azure CLI sign-in is missing or expired. Run 'az login --tenant <tenant-id>', then re-run."
}

$rg = 'rg-leisurelabs-home'
$site = 'swa-leisurelabs-home'

# Returns the custom-domain entry on the Static Web App, or $null if absent.
function Get-CustomDomain {
  $PSNativeCommandUseErrorActionPreference = $false
  $json = az staticwebapp hostname show --name $site --resource-group $rg --hostname $Domain -o json 2>$null
  if ($LASTEXITCODE -ne 0 -or -not $json) { return $null }
  return $json | ConvertFrom-Json
}

function Invoke-Infra([string]$Token) {
  Write-Host '==> Deploying infrastructure (infra/main.bicep)' -ForegroundColor Cyan
  $email = az account show --query user.name -o tsv
  az deployment sub create `
    --name "leisurelabs-home-$(Get-Date -Format yyyyMMdd-HHmmss)" `
    --location $Location `
    --template-file infra/main.bicep `
    --parameters location=$Location resourceGroupName=$rg staticSiteName=$site `
                 dnsZoneName=$Domain budgetContactEmail=$email apexValidationToken=$Token `
    --query properties.outputs -o json | ConvertFrom-Json
}

# SWA app settings the site needs. Secrets are piped straight into the settings and
# never printed or written to disk.
#  - AZURE_CLIENT_ID / AZURE_CLIENT_SECRET: sign-in (names referenced by
#    staticwebapp.config.json). The secret is created once.
#  - LAYOUT_STORAGE: Table Storage connection for the /api/layout function.
function Set-SiteSettings([string]$ClientId, [string]$StorageAccount) {
  $current = (az staticwebapp appsettings list --name $site --resource-group $rg -o json | ConvertFrom-Json).properties
  $settings = @()

  $storage = az storage account show-connection-string --name $StorageAccount --resource-group $rg `
    --query connectionString -o tsv
  if ($current.LAYOUT_STORAGE -ne $storage) { $settings += "LAYOUT_STORAGE=$storage" }

  if ($current.AZURE_CLIENT_ID -ne $ClientId) { $settings += "AZURE_CLIENT_ID=$ClientId" }
  if (-not $current.AZURE_CLIENT_SECRET -or $current.AZURE_CLIENT_ID -ne $ClientId) {
    Write-Host '==> Creating sign-in client secret (stored only in SWA app settings)' -ForegroundColor Cyan
    $secret = az ad app credential reset --id $ClientId --append --display-name 'swa-leisurelabs-home' `
      --years 2 --query password -o tsv --only-show-errors
    $settings += "AZURE_CLIENT_SECRET=$secret"
  }
  if ($settings) {
    az staticwebapp appsettings set --name $site --resource-group $rg --setting-names @settings -o none
    Write-Host "    Updated: $(($settings | ForEach-Object { $_.Split('=')[0] }) -join ', ')"
  }
}

if (-not $SkipInfra) {
  # Bicep can't register an apex domain on SWA by itself: the TXT validation token
  # only exists after the domain is added. So: read the token if the domain is
  # already registered, deploy, then register + redeploy with the token if needed.
  $cd = Get-CustomDomain
  $out = Invoke-Infra -Token ($cd.validationToken ?? '')

  if (-not $cd) {
    Write-Host "==> Registering $Domain on the Static Web App" -ForegroundColor Cyan
    az staticwebapp hostname set --name $site --resource-group $rg --hostname $Domain `
      --validation-method dns-txt-token --no-wait | Out-Null
    for ($i = 0; $i -lt 24 -and -not $cd.validationToken; $i++) {
      Start-Sleep 5
      $cd = Get-CustomDomain
    }
    if (-not $cd.validationToken) { throw "No validation token issued for $Domain." }
    $out = Invoke-Infra -Token $cd.validationToken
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

  Set-SiteSettings -ClientId $out.authClientId.value -StorageAccount $out.storageAccountName.value
}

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

$default = az staticwebapp show --name $site --resource-group $rg --query defaultHostname -o tsv
Write-Host "==> Live at https://$Domain (also https://$default)" -ForegroundColor Green
