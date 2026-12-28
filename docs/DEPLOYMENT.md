# Deployment on Google Cloud

Not deployed yet. These steps have not been run, and the Docker image has not been built on this computer because Docker is not installed. Replace `clinicos.com`, `PROJECT` and the bucket name.

## 1. Accounts you need

Google Cloud project with billing, MongoDB Atlas, a domain, Razorpay, an email sender (SMTP), and WhatsApp Business API with approved templates.

## 2. Database (Atlas)

- Create a cluster in Mumbai (`ap-south-1` or GCP `asia-south1`). It must be a replica set; every Atlas cluster is.
- Make a user that can read and write only the `clinicos` database.
- Allow only your Cloud Run outgoing address (static IP through Cloud NAT) or use private networking.
- Turn on continuous backup.

## 3. Private file storage

```bash
gcloud storage buckets create gs://YOUR-PRIVATE-BUCKET --location=asia-south1 --uniform-bucket-level-access --public-access-prevention
```

```bash
gcloud storage buckets update gs://YOUR-PRIVATE-BUCKET --versioning
```

Give the Cloud Run service account `roles/storage.objectAdmin` on this bucket only.

## 4. Secrets

Put these in Secret Manager, never in the image: `MONGODB_URI`, `JWT_ACCESS_SECRET`, `FILE_URL_SECRET`, `DATA_ENCRYPTION_KEY`, `JOBS_SECRET`, `SMTP_PASS`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`.

Keep a safe copy of `DATA_ENCRYPTION_KEY`. Without it, the payment and WhatsApp keys saved by clinics cannot be read.

## 5. Build and run

The web app needs the domain at build time, so pass it as a build argument:

```bash
docker build --platform linux/amd64 --build-arg VITE_ROOT_DOMAIN=clinicos.com -t asia-south1-docker.pkg.dev/PROJECT/clinicos/app:1 .
```

Push it, then create a Cloud Run service in `asia-south1` with port 8080 and these settings:

| Setting | Value |
|---|---|
| `ROOT_DOMAIN` | `clinicos.com` |
| `API_HOST` | `api.clinicos.com` |
| `APP_ORIGIN_PORT` | empty |
| `STORAGE_DRIVER` / `GCS_BUCKET` | `gcs` / your bucket |
| `RUN_WORKER` | `0` |
| `TRUST_PROXY` | number of proxies in front (see below) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `MAIL_FROM` | your sender |

`TRUST_PROXY` must be right, or limits on login attempts count the wrong address. After deploying, log in from two networks and check that the activity log shows two different, correct IP addresses.

## 6. Domain and HTTPS

Clinics need `*.clinicos.com`. Use a Global External Application Load Balancer in front of Cloud Run, because the simple Cloud Run domain mapping does not cover a wildcard.

1. Reserve a global IP and add a serverless NEG for the service.
2. In Certificate Manager, make a certificate for `clinicos.com` and `*.clinicos.com` with DNS authorization.
3. In Cloud DNS, point `clinicos.com` and `*.clinicos.com` to the IP.
4. Allow traffic to Cloud Run only from the load balancer.

A clinic's own domain also needs its own certificate on the load balancer, after its TXT record is verified in Super Admin.

## 7. Background work

Cloud Scheduler, every 5 minutes: `POST https://api.clinicos.com/api/v1/internal/jobs/run` with header `x-jobs-secret`.

## 8. First login and webhooks

- Run `npm run create-superadmin` once against the new database.
- Add the platform webhook in Razorpay. Each clinic finds its own webhook address in Clinic Settings.
- Test with Razorpay test keys first: one payment, one failed payment, one webhook sent twice.

## Before real patients

- Build the image, deploy to a test project, and run every flow there.
- Restore a backup into an empty cluster and open it.
- Have a lawyer check the privacy policy, terms and consent wording.
- Get an outside security test.
