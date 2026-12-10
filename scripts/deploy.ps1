<#
.SYNOPSIS
  Deploys the Leisure Labs home page: Azure infrastructure (Bicep), then the built site.

.EXAMPLE
  ./scripts/deploy.ps1            # infra + site
  ./scripts/deploy.ps1 -SkipInfra # site only (faster)
#>
param(
  [switch]$SkipInfra,
  [string]$Subscription = 'Leisure_Labs',
  [string]$Location = 'eastus2'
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
  throw "Azure CLI sign-in is missing or expired. Run 'az login', then re-run this script."
}

$rg = 'rg-leisurelabs-home'
$site = 'swa-leisurelabs-home'

if (-not $SkipInfra) {
  Write-Host '==> Deploying infrastructure (infra/main.bicep)' -ForegroundColor Cyan
  $email = az account show --query user.name -o tsv
  $outputs = az deployment sub create `
    --name "leisurelabs-home-$(Get-Date -Format yyyyMMdd-HHmmss)" `
    --location $Location `
    --template-file infra/main.bicep `
    --parameters location=$Location resourceGroupName=$rg staticSiteName=$site budgetContactEmail=$email `
    --query properties.outputs -o json | ConvertFrom-Json
  $rg = $outputs.resourceGroupName.value
  $site = $outputs.staticSiteName.value
}

Write-Host '==> Building site' -ForegroundColor Cyan
npm ci
npm run build

Write-Host '==> Uploading site' -ForegroundColor Cyan
# Token goes through an env var so it never appears on a command line.
$env:SWA_CLI_DEPLOYMENT_TOKEN = az staticwebapp secrets list --name $site --resource-group $rg --query properties.apiKey -o tsv
try {
  npx swa deploy ./dist --env production
} finally {
  Remove-Item Env:SWA_CLI_DEPLOYMENT_TOKEN -ErrorAction SilentlyContinue
}

$hostName = az staticwebapp show --name $site --resource-group $rg --query defaultHostname -o tsv
Write-Host "==> Live at https://$hostName" -ForegroundColor Green
