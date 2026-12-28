# Architecture

One service sends both the web app and the API. The web address decides what opens.

| Address | Opens |
|---|---|
| `ROOT_DOMAIN` | ClinicOS page |
| `admin.ROOT_DOMAIN/admin` | Super Admin |
| `<clinic>.ROOT_DOMAIN` | Clinic website |
| `<clinic>.ROOT_DOMAIN/admin` | Clinic panel |
| A clinic's own verified domain | The same clinic |

## How clinics are kept apart

1. `resolveHost` finds the clinic from the web address in the `Domain` table. Only verified, active domains count.
2. `clinicAuth` checks that the login belongs to that same clinic. A login from clinic A fails on clinic B's address.
3. The request runs inside that clinic's context. `tenantPlugin` adds `tenantId` to every read, change, count and aggregate, and stops a query that has no clinic.
4. A `tenantId` sent by the browser is never used.

## Main rules in the code

- **Double booking:** each appointment holds 5-minute slots for the doctor and the room in `BookingSlot`, with a unique index. Two people booking at once cannot both win.
- **Money** is stored in paise as whole numbers. Screens show rupees.
- **Payments:** an online payment counts only after the server checks the Razorpay signature. A unique index stops the same payment being saved twice.
- **Sessions:** starting a 6-session package creates 6 session records in the same transaction as the plan and invoice.
- **Files** are private. The API gives a link that works for 5 minutes.
- **Plans:** `feature()` checks the clinic's plan on the server. Hiding a menu is only for looks.

## API

Base path `/api/v1`. Success: `{ success, data, meta }`. Error: `{ success: false, error: { code, message, details } }`.
Lists accept `page`, `limit`, `q`, `sort` and filters.

Groups: `auth superadmin public tenants subscriptions domains patients gallery notes prescriptions doctors appointments treatments packages treatment-plans treatment-sessions invoices payments refunds inventory expenses follow-ups staff roles websites notifications reports tickets audit webhooks`.

## Background work

`runJobs()` sends reminders and messages, and moves subscriptions through renewal, grace period and expiry. Locally it runs inside the API (`RUN_WORKER=1`). On Cloud Run, Cloud Scheduler calls it.
