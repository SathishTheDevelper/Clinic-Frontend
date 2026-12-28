# Security, backup and data

## In place

- Passwords are hashed with bcrypt. Login tokens last 15 minutes; the refresh token changes on every use, and using an old one ends the session.
- Login, booking and contact forms have limits. The limits are counted per server copy, so use Cloud Armor too when running several copies.
- Permissions are checked on the server for each request. Diagnosis and procedure records need a clinical role.
- Clinic payment and WhatsApp keys are encrypted (AES-256-GCM) and are never sent back to the browser.
- Photos and documents are private, checked by file content, and opened with 5-minute links.
- A patient photo needs a recorded photography consent first.
- Public pages never return patient records. The before and after gallery shows only pictures chosen by the clinic.
- Changes and medical record views go to the activity log.

## Backup and recovery

- Database: Atlas continuous backup, plus a daily snapshot kept 35 days.
- Files: bucket versioning, with old versions removed after 90 days.
- Practise a restore every three months: restore to a new cluster, point a test service to it, check patient and invoice counts.

## Data rules to decide with a lawyer

Indian rules that may apply include the Digital Personal Data Protection Act 2023 and medical record keeping rules. This software supports them; it does not make a clinic compliant on its own.

- How long to keep records of inactive patients. The clinic sets the number of years (7 by default). The API can list patients past it, but there is no screen for that yet. **Nothing is deleted automatically;** a person decides.
- How a patient asks for a copy, a correction or deletion. Consent and its withdrawal are recorded. "Erase personal data" on a patient removes personal and medical details and photos, and keeps invoices without the name.
- Who to inform after a data leak, and how fast.
