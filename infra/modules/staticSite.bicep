// The home page itself: an Azure Static Web App (site + future /api + built-in auth).
param name string
param location string
@allowed(['Free', 'Standard'])
param sku string
param tags object = {}

resource site 'Microsoft.Web/staticSites@2024-04-01' = {
  name: name
  location: location
  tags: tags
  sku: {
    name: sku
    tier: sku
  }
  properties: {
    // Content is uploaded by deploy.ps1 (SWA CLI); no linked repo yet.
    allowConfigFileUpdates: true
    stagingEnvironmentPolicy: 'Disabled'
  }
}

output id string = site.id
output name string = site.name
output defaultHostname string = site.properties.defaultHostname
