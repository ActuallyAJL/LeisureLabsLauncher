// Leisure Labs HomePage — everything only the home page uses. Resource-group scope
// (rg-homepage-prod, created by ../deployment/main.bicep). Deploy with
// scripts/deployAzure.ps1, or as a module of the root deployment.
extension microsoftGraphV1

@description('Region for the Static Web App and storage. Free/Standard SWA is limited to: westus2, centralus, eastus2, westeurope, eastasia.')
@allowed(['westus2', 'centralus', 'eastus2', 'westeurope', 'eastasia'])
param location string = 'eastus2'

@description('Static Web App tier. Standard (~$9/mo) is required for sign-in locked to our Entra tenant.')
@allowed(['Free', 'Standard'])
param staticSiteSku string = 'Standard'

@description('Shared Azure DNS zone for the custom domain, and the resource group it lives in.')
param dnsZoneName string = 'leisurelabs.org'
param dnsZoneResourceGroup string = 'rg-shared-prod'

@description('SWA validation token for the apex domain (deployAzure.ps1 supplies it). Empty = leave the TXT record alone.')
param apexValidationToken string = ''

resource site 'Microsoft.Web/staticSites@2024-04-01' = {
  name: 'stapp-homepage-prod'
  location: location
  sku: {
    name: staticSiteSku
    tier: staticSiteSku
  }
  properties: {
    stagingEnvironmentPolicy: 'Disabled' // Deliberate: no pull-request preview environments.
  }
}

// Per-user home-screen layouts (Table Storage). One row per user:
// PartitionKey = SWA user id, RowKey = 'layout'.
resource storage 'Microsoft.Storage/storageAccounts@2023-05-01' = {
  name: 'sthomepageprod002'
  location: location
  sku: {
    name: 'Standard_LRS'
  }
  kind: 'StorageV2'
}

resource tableService 'Microsoft.Storage/storageAccounts/tableServices@2023-05-01' = {
  parent: storage
  name: 'default'
}

resource layouts 'Microsoft.Storage/storageAccounts/tableServices/tables@2023-05-01' = {
  parent: tableService
  name: 'layouts'
}

// Apex records live in the shared zone (another resource group), hence a module.
module dns 'modules/dns.bicep' = {
  name: 'homepage-dns-prod'
  scope: resourceGroup(dnsZoneResourceGroup)
  params: {
    zoneName: dnsZoneName
    staticSiteId: site.id
    apexValidationToken: apexValidationToken
  }
}

// Entra ID app registration the SWA signs users in with. Single tenant.
// The client secret is not managed here; deployAzure.ps1 creates it once.
resource authApp 'Microsoft.Graph/applications@v1.0' = {
  uniqueName: 'homepage-auth-prod'
  displayName: 'Leisure Labs Home'
  signInAudience: 'AzureADMyOrg'
  web: {
    redirectUris: [
      'https://${dnsZoneName}/.auth/login/aad/callback'
      'https://${site.properties.defaultHostname}/.auth/login/aad/callback'
    ]
    // SWA's built-in auth uses the OpenID Connect hybrid flow.
    implicitGrantSettings: {
      enableIdTokenIssuance: true
    }
  }
  requiredResourceAccess: [
    {
      resourceAppId: '00000003-0000-0000-c000-000000000000' // Microsoft Graph
      resourceAccess: [
        { id: 'e1fe6dd8-ba31-4d61-89e7-88639da4683d', type: 'Scope' } // User.Read
      ]
    }
  ]
}

// Makes the app usable for sign-in in this tenant.
resource authSp 'Microsoft.Graph/servicePrincipals@v1.0' = {
  appId: authApp.appId
}

output staticSiteName string = site.name
output defaultHostname string = site.properties.defaultHostname
output authClientId string = authApp.appId
output storageAccountName string = storage.name
