// DNS records in the shared leisurelabs.org Azure DNS zone (lives in rg-shared-prod,
// shared with other Leisure Labs apps — this module only touches the records below).
param zoneName string
param staticSiteId string

@description('SWA apex-domain validation token. Empty = leave the TXT record alone.')
param apexValidationToken string = ''

resource zone 'Microsoft.Network/dnsZones@2018-05-01' existing = {
  name: zoneName
}

// leisurelabs.org → the Static Web App (alias record: apex can't be a CNAME).
resource apex 'Microsoft.Network/dnsZones/A@2018-05-01' = {
  parent: zone
  name: '@'
  properties: {
    TTL: 3600
    targetResource: {
      id: staticSiteId
    }
  }
}

// Proves domain ownership to the Static Web App.
resource apexValidation 'Microsoft.Network/dnsZones/TXT@2018-05-01' = if (!empty(apexValidationToken)) {
  parent: zone
  name: '_dnsauth'
  properties: {
    TTL: 3600
    TXTRecords: [
      { value: [apexValidationToken] }
    ]
  }
}
