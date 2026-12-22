# TNB Sport Management Dashboard — Implementation Guide

## 1. Create the GitHub repository
1. Sign in to the TNB-approved GitHub account or organisation.
2. Open https://github.com/mukhrizbasar/TNB-CSR-dashboard and select **Use this template** (or Fork if required).
3. Create a repository named `tnb-sport-management-dashboard`.
4. Replace the template files with the files in this customised package.
5. Confirm with TNB IT whether GitHub Pages and the repository visibility are approved. GitHub Pages on a free plan generally requires a public repository. Do not place confidential programme data in GitHub.

## 2. Create a dedicated Firebase project
1. Open https://console.firebase.google.com and create a project for TNB Sport Management.
2. Create Firestore Database. Confirm the approved data-residency region with TNB IT before selecting a location.
3. In Firestore Rules, paste `firestore.rules` and publish.
4. In Firestore Data, create collection `config`, document `access`, field `admins` as an array of authorised Google email addresses (lowercase).
5. In Authentication, enable Google sign-in.
6. Register a Web App and copy its `apiKey`, `authDomain`, `projectId` and `appId`.

## 3. Configure the app
1. Edit `config.js`.
2. Set `siteHost` to the GitHub Pages hostname and `repositoryName` to the exact repository name.
3. Replace the Firebase placeholders with the Web App values.
4. Commit the configuration. Never add Firebase service-account credentials or private keys.

## 4. Publish with GitHub Pages
1. Open repository Settings → Pages.
2. Choose Deploy from a branch, branch `main`, folder `/ (root)`, then Save.
3. Add the GitHub Pages hostname (hostname only) under Firebase Authentication → Settings → Authorized domains.
4. Open the published URL and sign in with an email listed in `config/access.admins`.

## 5. Data model and programme sections
All records are stored in the Firestore collection `sports_programmes`. Each record has: `name`, `section`, `category`, `year`, `status`, `state`, `location`, `partner`, `lead`, `budget`, `spent`, `beneficiaries`, `programmeDate`, `impact`, `createdAt`, `createdBy`, `updatedAt`, `updatedBy`.

### Hockey
TNB Thunderstars; TNB Thunderbolts; National Team / Elite Hockey; School Hockey Development; Hockey Equipment & Facilities; Hockey Events & Competitions; Other Hockey.

### Golf
TNB Golf Team; Golf Development; Golf Tournament / Event; Golf Sponsorship; Golf Facilities; Other Golf.

### Sports CSR
Malaysia Hockey Confederation (MHC); Sekolah Angkat; Serahan Kayu Hoki; Golf CSR; Other Sports CSR.

## 6. Historical data and FY2027
- Use Programme Register → Add Programme for individual entries.
- Use Reports & Data → Download CSV Template for batch preparation.
- Include the original year for historical records.
- Use FY2027 for new-year records; do not relabel historical actuals as FY2027.
- Import does not overwrite existing records. Export the full register periodically for management reporting.

## 7. Security and governance
- The current version is admin-only. Google accounts not listed in `config/access.admins` are denied access.
- Firestore rules protect records. The browser app does not contain a service-account key.
- GitHub Pages is static hosting and may require a public repository on a free plan. Keep confidential CSR / athlete data out of source control.
- Before production use, TNB IT/security should approve hosting, data classification, retention, backup, audit requirements, identity policy and Firebase ownership.
- This version provides basic created/updated metadata but is not an immutable audit system or multi-level approval workflow.


## 8. Automatic programme mapping (Leaflet + OpenStreetMap)
- The Executive Overview includes a Malaysia map. It plots records only when both `latitude` and `longitude` are saved.
- When adding/editing a programme, enter a venue and state, then select **Find location on map**. Alternatively, click the map to place a pin and drag it to refine the location.
- Save the programme. Its coordinates are stored in the existing `sports_programmes` document and the overview map refreshes automatically.
- Map pins are colour-coded by Hockey, Golf and Sports CSR. The year and section filters also filter map pins.
- OpenStreetMap tiles and Nominatim search are third-party services. Nominatim search is user-initiated; for high-volume production use, consider an approved geocoding provider or self-hosted service.
- Existing records without coordinates remain intact and will not appear on the map until edited and geolocated. No existing Firebase records are overwritten by this code update.
