# Phase status

"Tested" means checked on this computer with a local database: automatic API tests, a real browser, or both.

| Phase | Built | Tested here | Not tested yet |
|---|---|---|---|
| 1 Setup | Yes | Yes | |
| 2 Login, clinics, Super Admin | Yes | Create clinic, first password, suspend, isolation | |
| 3 Dashboard, roles, patients | Yes | Add patient, 5 roles' access | |
| 4 Doctors, appointments | Yes | Book, clash, five bookings at once, online booking, drag to move | |
| 5 Hair and skin | Yes | Assessment, note, prescription, photo with consent | |
| 6 Packages, sessions | Yes | 6 sessions created, one completed, one booked | |
| 7 Billing | Yes | Part payment, refund limit, PDF, repeat webhook with a stand-in Razorpay | Real Razorpay |
| 8 Website builder | Yes | Edit, preview, draft, publish, all public pages | Clinic's own domain |
| 8b Website themes | Yes | Give, preview, switch off, one clinic at a time, phone and desktop | - |
| 9 Subscriptions | Yes | Plan limits, renewal and expiry rules | Real payment |
| 10 Messages, reports, deployment | Built; files ready | Reports, message queue | Real email, real WhatsApp, Google Cloud, Docker image |

## Not built

- **Many branches, custom modules and advanced integrations** (Enterprise). They exist only as switches on the plan.
- Automatic deletion of old records.
