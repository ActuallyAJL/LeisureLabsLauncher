// Entra ID app registration the Static Web App signs users in with.
// Single tenant: only accounts in this directory can sign in.
// The client secret is NOT managed here (Graph Bicep can't create one);
// deploy.ps1 creates it once and stores it straight into the SWA app settings.
extension microsoftGraphV1

@description('Hostnames that serve the home page (custom domain + default SWA host).')
param hostnames array

resource app 'Microsoft.Graph/applications@v1.0' = {
  uniqueName: 'leisurelabs-home'
  displayName: 'Leisure Labs Home'
  signInAudience: 'AzureADMyOrg'
  web: {
    redirectUris: [for h in hostnames: 'https://${h}/.auth/login/aad/callback']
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
resource sp 'Microsoft.Graph/servicePrincipals@v1.0' = {
  appId: app.appId
}

output appId string = app.appId
output objectId string = app.id
