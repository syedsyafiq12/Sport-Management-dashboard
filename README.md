# TNB Sport Management Dashboard

A multi-section sports management dashboard for Tenaga Nasional Berhad, organised into Hockey, Golf and Sports CSR. The static frontend is hosted on GitHub Pages; records are stored in a dedicated Firebase Firestore project and Google sign-in is restricted to administrators listed in `config/access.admins`.

## Management sections
- **Hockey:** TNB Thunderstars, TNB Thunderbolts, national / elite hockey, school hockey development, hockey equipment, facilities, events and other hockey activities.
- **Golf:** TNB Golf Team, golf development, tournaments, sponsorship, facilities and other golf activities.
- **Sports CSR:** Malaysia Hockey Confederation (MHC), Sekolah Angkat, Serahan Kayu Hoki, Golf CSR and Other Sports CSR.

## Data and reporting
- Historical records and FY2027 onwards are supported through the financial-year field.
- Programme records include section, programme type, status, state, location, partner, programme lead, approved allocation, actual expenditure, beneficiaries / participants, date and impact summary.
- CSV import and export support historical data migration and Excel reporting.

## Files
- `index.html`, `styles.css`, `app.js`: dashboard application
- `config.js`: public Firebase web-app configuration and site identity
- `firestore.rules`: administrator-only database security rules
- `sample-import.csv`: historical and current programme import template
- `IMPLEMENTATION-GUIDE.md`: setup and deployment instructions

## Setup
Follow `IMPLEMENTATION-GUIDE.md`. Do not commit service-account keys, private credentials or confidential personal data to this repository. Firebase web config is not a secret; Firestore rules enforce data access.
