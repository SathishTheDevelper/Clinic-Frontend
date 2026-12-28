# Deploy on Google Cloud Run (one service)

This project sends the API **and** the website. You deploy from the clinic folder that holds `backend/` and `frontend/`.
The Docker image was not built on the developer's computer (no Docker there) and these commands were not run yet. The same files were tested with `NODE_ENV=production` and Node 24; the image uses Node 22.

Change the four values in step 1. Run all commands in the clinic project folder, in the same terminal.

## Every time the website changes

```bash
npm run client
```

This builds `frontend/` and puts it in `backend/client`. Commit `backend/client` if you deploy from GitHub.

## 1. Your values

```bash
export PROJECT=your-project-id BUCKET=your-private-bucket REGION=asia-south1 SERVICE=clinicos
```

```bash
gcloud config set project $PROJECT && export NUMBER=$(gcloud projects describe $PROJECT --format='value(projectNumber)') && export HOST=$SERVICE-$NUMBER.$REGION.run.app && export SA=clinicos-run@$PROJECT.iam.gserviceaccount.com && echo "Your website: https://$HOST"
```

## 2. First time only

Turn on the services:

```bash
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com secretmanager.googleapis.com storage.googleapis.com iamcredentials.googleapis.com cloudscheduler.googleapis.com
```

A private bucket for pictures and patient files, and an account that can use it:

```bash
gcloud storage buckets create gs://$BUCKET --location=$REGION --uniform-bucket-level-access --public-access-prevention
```

```bash
gcloud iam service-accounts create clinicos-run
```

```bash
gcloud storage buckets add-iam-policy-binding gs://$BUCKET --member=serviceAccount:$SA --role=roles/storage.objectAdmin
```

This one lets the service make short private links to files:

```bash
gcloud iam service-accounts add-iam-policy-binding $SA --member=serviceAccount:$SA --role=roles/iam.serviceAccountTokenCreator
```

Copy the clinic pictures you already have:

```bash
gcloud storage cp -r storage/tenants gs://$BUCKET/
```

## 3. Secrets (first time only)

If you keep the same database, use the **same values as your current server**. With a new `DATA_ENCRYPTION_KEY`, saved payment and WhatsApp keys cannot be read. For a new database make each one with `openssl rand -hex 32`.

Run this and paste each value when asked. Nothing is shown on the screen:

```bash
for n in MONGODB_URI JWT_ACCESS_SECRET FILE_URL_SECRET DATA_ENCRYPTION_KEY JOBS_SECRET; do printf "$n: "; read -rs v; echo; printf %s "$v" | gcloud secrets create $n --data-file=- && gcloud secrets add-iam-policy-binding $n --member=serviceAccount:$SA --role=roles/secretmanager.secretAccessor >/dev/null; done; unset v
```

MongoDB Atlas must accept Cloud Run: Atlas > Network Access. Cloud Run has no fixed address unless you add Cloud NAT.

## 4. Deploy

```bash
gcloud run deploy $SERVICE --source . --region $REGION --service-account $SA --allow-unauthenticated --memory 512Mi --set-env-vars ROOT_DOMAIN=$HOST,API_HOST=$HOST,STORAGE_DRIVER=gcs,GCS_BUCKET=$BUCKET,TRUST_PROXY=1,RUN_WORKER=0 --set-secrets MONGODB_URI=MONGODB_URI:latest,JWT_ACCESS_SECRET=JWT_ACCESS_SECRET:latest,FILE_URL_SECRET=FILE_URL_SECRET:latest,DATA_ENCRYPTION_KEY=DATA_ENCRYPTION_KEY:latest,JOBS_SECRET=JOBS_SECRET:latest
```

Later, after a code change: `npm run client`, then `gcloud run deploy $SERVICE --source . --region $REGION`. Settings stay.

The service sleeps when nobody uses it, and the first visitor then waits some seconds. To keep one copy always awake (Google charges for it every hour):

```bash
gcloud run services update $SERVICE --region $REGION --min-instances 1
```

Put the service and the MongoDB Atlas cluster in the same region (for example Mumbai). Every click asks the database, so the distance is felt on every click.

| Page | Address |
|---|---|
| Main website | `https://HOST/` |
| Super Admin | `https://HOST/admin` |
| A clinic | `https://HOST/skinatlas` |
| Its login | `https://HOST/skinatlas/admin` |
| Health check | `https://HOST/api/v1/health` |

New database only: run `npm run create-superadmin` once on your computer with that `MONGODB_URI`.

## 5. Reminders and plan checks

Cloud Run sleeps when nobody visits, so Cloud Scheduler calls it every 5 minutes. Paste `JOBS_SECRET` when asked:

```bash
printf "JOBS_SECRET: "; read -rs J; echo; gcloud scheduler jobs create http clinicos-jobs --location $REGION --schedule "*/5 * * * *" --uri https://$HOST/api/v1/internal/jobs/run --http-method POST --headers x-jobs-secret=$J; unset J
```

Turn off the old server when the new one works. Two servers on one database can send the same reminder twice, and new pictures would be saved in two places.

## 6. Optional settings

- Email: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`.
- Clinic plan payments: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`. Change the webhook addresses in Razorpay to the new address.
- Own domain: set `ROOT_DOMAIN=clinicos.com`. Clinics then open as `name.clinicos.com`, which needs a load balancer with a wildcard certificate. No new website build is needed.
