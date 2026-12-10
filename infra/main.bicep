// Leisure Labs HomePage — all Azure infrastructure.
// Deploy with scripts/deploy.ps1 (subscription scope: creates the resource group too).
targetScope = 'subscription'

@description('Region for the resource group and Static Web App. Free/Standard SWA is limited to: westus2, centralus, eastus2, westeurope, eastasia.')
@allowed(['westus2', 'centralus', 'eastus2', 'westeurope', 'eastasia'])
param location string = 'eastus2'

@description('Resource group holding everything for the home page.')
param resourceGroupName string = 'rg-leisurelabs-home'

@description('Static Web App name (part of its default URL).')
param staticSiteName string = 'swa-leisurelabs-home'

@description('Static Web App tier. Standard ($9/mo) is required for sign-in locked to our Entra tenant.')
@allowed(['Free', 'Standard'])
param staticSiteSku string = 'Standard'

@description('Existing Azure DNS zone for the custom domain, and the resource group it lives in.')
param dnsZoneName string = 'leisurelabs.org'
param dnsZoneResourceGroup string = 'rg-homePage'

@description('SWA validation token for the apex domain (deploy.ps1 supplies it).')
param apexValidationToken string = ''

@description('Monthly subscription budget in USD. Alerts at 80% actual and 100% forecast.')
param monthlyBudget int = 20

@description('Email for budget alerts. Passed in by deploy.ps1 so it is not stored in the repo.')
param budgetContactEmail string

@description('First day of the month the budget starts. Must not change after first deploy.')
param budgetStartDate string = '2026-12-01'

var tags = {
  project: 'leisurelabs-home'
}

resource rg 'Microsoft.Resources/resourceGroups@2024-03-01' = {
  name: resourceGroupName
  location: location
  tags: tags
}

module home 'modules/staticSite.bicep' = {
  name: 'home-static-site'
  scope: rg
  params: {
    name: staticSiteName
    location: location
    sku: staticSiteSku
    tags: tags
  }
}

module dns 'modules/dns.bicep' = {
  name: 'home-dns'
  scope: resourceGroup(dnsZoneResourceGroup)
  params: {
    zoneName: dnsZoneName
    staticSiteId: home.outputs.id
    apexValidationToken: apexValidationToken
  }
}

module storage 'modules/storage.bicep' = {
  name: 'home-storage'
  scope: rg
  params: {
    // Globally unique, lowercase, max 24 chars.
    name: take('stllhome${uniqueString(subscription().id, resourceGroupName)}', 24)
    location: location
    tags: tags
  }
}

module auth 'modules/appRegistration.bicep' = {
  name: 'home-app-registration'
  scope: rg // Graph resources are tenant-wide; the scope only hosts the deployment.
  params: {
    hostnames: [dnsZoneName, home.outputs.defaultHostname]
  }
}

resource budget 'Microsoft.Consumption/budgets@2023-11-01' = {
  name: 'budget-leisurelabs-monthly'
  properties: {
    category: 'Cost'
    amount: monthlyBudget
    timeGrain: 'Monthly'
    timePeriod: {
      startDate: budgetStartDate
    }
    notifications: {
      actual80: {
        enabled: true
        operator: 'GreaterThanOrEqualTo'
        threshold: 80
        thresholdType: 'Actual'
        contactEmails: [budgetContactEmail]
      }
      forecast100: {
        enabled: true
        operator: 'GreaterThanOrEqualTo'
        threshold: 100
        thresholdType: 'Forecasted'
        contactEmails: [budgetContactEmail]
      }
    }
  }
}

output resourceGroupName string = rg.name
output staticSiteName string = home.outputs.name
output authClientId string = auth.outputs.appId
output authAppObjectId string = auth.outputs.objectId
output tenantId string = tenant().tenantId
output storageAccountName string = storage.outputs.name
output defaultUrl string = 'https://${home.outputs.defaultHostname}'
output homeUrl string = 'https://${dnsZoneName}'
