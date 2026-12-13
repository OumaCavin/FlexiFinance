# FlexiFinance Deployment Guide

Every option for putting this Django project online, with the free tier where one
exists, the exact environment variables each platform needs, and the switch that
takes you back to a local run.

- [How the configuration decides between local and cloud](#how-the-configuration-decides-between-local-and-cloud)
- [Recommended: Railway](#recommended-railway)
- [Render (free tier blueprint)](#render-free-tier-blueprint)
- [Fly.io](#flyio)
- [Heroku](#heroku)
- [PythonAnywhere](#pythonanywhere)
- [DigitalOcean, Koyeb and the clouds](#digitalocean-koyeb-and-the-clouds)
- [A VPS you manage yourself](#a-vps-you-manage-yourself)
- [Static hosting for the front end only](#static-hosting-for-the-front-end-only)
- [Environment variables](#environment-variables)
- [Storing KYC documents](#storing-kyc-documents)
- [M-Pesa callbacks](#m-pesa-callbacks)
- [Going back to a local run](#going-back-to-a-local-run)
- [Troubleshooting](#troubleshooting)

---

## How the configuration decides between local and cloud

`flexifinance/settings.py` resolves everything from environment variables, and the
platform is detected automatically. Nothing has to be edited per platform.

| Setting | Cloud mode (`DEBUG=False`) | Local mode (`DEBUG=True`) |
| --- | --- | --- |
| Database | `DATABASE_URL` | `DATABASE_URL`, falling back to the `DB_*` variables |
| Cache | Redis when `REDIS_URL` is set, otherwise the local memory cache | Local memory cache |
| Sessions | Redis when `REDIS_URL` is set, otherwise the database | Database |
| Media files | S3 compatible storage when a bucket is set, otherwise local disk | Local disk in `MEDIA_ROOT` |
| Cookies | Secure, and `X-Forwarded-Proto` is honoured | Not secure |

Two rules make this work:

1. **The `.env` file is optional.** The settings read the real process environment
   first and the `.env` file second, and a missing file is no longer an error.
   Railway, Render, Fly.io and Heroku inject environment variables directly and
   never ship a `.env` file, because it is excluded from version control.
2. **`DEBUG=False` turns cloud mode on.** With `DEBUG=True` the local
   configuration stays in charge, so a development checkout behaves exactly as it
   did before.

The configuration files that ship with the repository:

| File | Purpose |
| --- | --- |
| `Procfile` | Process definitions for Railway and Heroku |
| `build.sh` | Build step: installs dependencies and collects static files |
| `runtime.txt` | Pins Python 3.12.5 for Railway and Heroku |
| `railway.json` | Railway build and deploy configuration |
| `render.yaml` | Render blueprint, pre-set to the free tier |
| `Dockerfile` | Container image for Fly.io, DigitalOcean, AWS, Azure or any Docker host |
| `.dockerignore` | Keeps secrets and local artifacts out of the image |

---

## Recommended: Railway

Railway is the smoothest fit for this project: the application, PostgreSQL and
Redis all come from the same repository, and each one is a separate service.

**Free tier:** a one time $5 credit that lasts 30 days, then $1 a month of usage
credit. The credit covers a small service for a few days at a time. The **Hobby**
plan is $5 a month and includes $5 of usage, which is the cheapest way to keep
the stack running continuously.

### Steps

1. Push the repository to GitHub (already done) and open
   [railway.app/new](https://railway.app/new).
2. Choose **Deploy from GitHub repo** and select `OumaCavin/FlexiFinance`.
3. Railway detects the `Procfile`. Add a **PostgreSQL** service and a **Redis**
   service from the **New** menu, then link both to the web service.
4. Set the environment variables listed in [Environment variables](#environment-variables).
   `DATABASE_URL` and `REDIS_URL` are filled in automatically when you link the
   services with the **Variables** tab.
5. Deploy. The `release` phase runs `python manage.py migrate --noinput` before
   the web process starts.

### Useful Railway commands

```bash
railway login
railway link
railway up
railway logs
railway variables
```

---

## Render (free tier blueprint)

**Free tier:** the web service spins down after 15 minutes without traffic and
wakes up in about a minute, and the workspace includes 750 free instance hours a
month. The free PostgreSQL database **expires 30 days after it is created**, so
plan on moving to the paid $6 a month database before that.

### Steps

1. Open [render.com](https://render.com) and create a workspace.
2. Choose **New > Blueprint**, point it at `OumaCavin/FlexiFinance` and select
   `render.yaml`. Render creates the web service and the database from the
   blueprint.
3. Add the secrets in the **Environment** tab. The blueprint already sets
   `DEBUG=False`, generates a `SECRET_KEY` and creates the free Postgres
   database.
4. Deploy. The build step runs `bash build.sh`.

To add the remaining variables as a group, create a secret group called
`flexifinance-secrets` in the Render dashboard and attach it to the service.

---

## Fly.io

**Free tier:** $5 of usage credit a month, and the smallest always-on machine is
$2.19 to $3.69 a month. Managed PostgreSQL starts at $38 a month, so point at
an external database on the free tier.

### Steps

```bash
fly launch --no-deploy --name flexifinance
fly postgres create --name flexifinance-db
fly postgres attach flexifinance-db
fly secrets set --from-secret
fly deploy
```

The `Dockerfile` in the repository is used automatically. Run the migrations with
a release command:

```bash
fly ssh console -C "python manage.py migrate --noinput"
```

---

## Heroku

**Free tier:** none. The cheapest dyno is $5 a month (Eco, which sleeps) and the
standard dyno is $7 a month.

```bash
heroku create flexifinance
heroku addons:create heroku-postgresql:essential-0
heroku config:set DJANGO_SETTINGS_MODULE=flexifinance.settings DEBUG=False
heroku config:set --from-secret-file .env
git push heroku main
heroku run python manage.py migrate
```

Heroku reads the `Procfile`, so the `release` phase runs the migrations for you.

---

## PythonAnywhere

**Free tier:** the Beginner account runs one web application with limited CPU
seconds and outbound internet access. **Developer** is $10 a month and includes
MySQL; PostgreSQL is available as a paid add-on.

This is the simplest option when you have never deployed before, because there is
no server and no container to manage. The steps are:

1. Upload the project with `git clone` from the **Console** tab.
2. Create a **virtual environment** and install `requirements.txt`.
3. Set the environment variables in **Files > .env** or in the WSGI file.
4. Point the WSGI configuration at `flexifinance.wsgi`.
5. Map `/static` to `/home/<user>/FlexiFinance/staticfiles` and `/media` to
   `/home/<user>/FlexiFinance/media`, then set the web app URL to
   `flexifinance.pythonanywhere.com`.
6. Run `python manage.py migrate` from the console.

---

## DigitalOcean, Koyeb and the clouds

| Platform | Free tier | Paid entry | Notes |
| --- | --- | --- | --- |
| DigitalOcean App Platform | Free for static sites only | $5 a month | 50 GiB of bundled bandwidth |
| Koyeb | Limited free tier | about $29 a month | Serverless PostgreSQL available |
| Google Cloud Run | Monthly free allowance | Usage based | Needs Cloud SQL for PostgreSQL |
| AWS App Runner / Elastic Beanstalk | 12 month free tier | about $12 a month | App Runner is the simplest entry point |
| Azure App Service | Monthly free allowance | Usage based | Needs Azure Database for PostgreSQL |

All of them build the `Dockerfile` in this repository, or you can run the
`Procfile` and `build.sh` directly.

---

## A VPS you manage yourself

Hetzner, DigitalOcean, Vultr and Akamai Linode all start between $4 and $6.49 a
month. You get the whole server, which means you also own the operating system,
the TLS certificates, the firewall and the database backups.

```bash
# On the server
git clone https://github.com/OumaCavin/FlexiFinance.git
cd FlexiFinance
python3.12 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
python manage.py migrate
python manage.py collectstatic --noinput
gunicorn flexifinance.wsgi --bind 0.0.0.0:8000
```

Put `gunicorn` behind nginx or Caddy for TLS and keep it running with systemd.

---

## Static hosting for the front end only

Vercel, Netlify, Cloudflare Pages and GitHub Pages serve static files only. They
cannot run Django, so they are useful for a front end that talks to a separate
API, not for this project on its own.

A static preview of the application can be generated from the real templates and
served from any of them, which is useful for a portfolio or a demo link:

```bash
python manage.py collectstatic --noinput
# copy the rendered HTML and static/ into a folder with an index.html
```

---

## Environment variables

### Required in every deployment

| Variable | Example | Notes |
| --- | --- | --- |
| `DATABASE_URL` | `postgresql://user:pass@host:5432/db` | Supplied by the platform when you link the database |
| `SECRET_KEY` | a long random string | Generate with `python -c "import secrets; print(secrets.token_urlsafe(64))"` |
| `DEBUG` | `False` | Turns cloud mode on |
| `ALLOWED_HOSTS` | `app.up.railway.app` | The defaults already cover the platform domains |
| `DJANGO_SETTINGS_MODULE` | `flexifinance.settings` | Set by most platforms automatically |

### Payment and integration variables

| Variable | Purpose |
| --- | --- |
| `MPESA_CONSUMER_KEY`, `MPESA_CONSUMER_SECRET`, `MPESA_PASSKEY`, `MPESA_SHORTCODE` | M-Pesa Daraja API credentials |
| `MPESA_ENVIRONMENT` | `sandbox` or `production` |
| `MPESA_CONFIRMATION_URL` | Public callback URL, see [M-Pesa callbacks](#m-pesa-callbacks) |
| `STRIPE_PUBLISHABLE_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Stripe card payments |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_KEY` | Contact form and data storage |
| `RESEND_API_KEY`, `FROM_EMAIL`, `FROM_NAME` | Transactional email |
| `FRONTEND_URL` | Public URL of the running site |
| `NGROK_URL` | Only for local M-Pesa testing |

### Optional

| Variable | Effect when set |
| --- | --- |
| `REDIS_URL` | Enables the Redis cache and Redis backed sessions |
| `AWS_STORAGE_BUCKET_NAME` | Enables object storage for uploaded documents |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | Object storage credentials |
| `AWS_S3_REGION_NAME` | `us-east-1` for AWS, `auto` for R2 and Supabase |
| `AWS_S3_ENDPOINT_URL` | Endpoint for R2, MinIO or Supabase |
| `BUSINESS_NAME`, `BUSINESS_EMAIL`, `BUSINESS_PHONE`, `SUPPORT_EMAIL` | Contact details shown on the site |

The complete list with every variable lives in `.env.example`.

---

## Storing KYC documents

Uploaded identity documents are written to `MEDIA_ROOT`. A cloud platform wipes
local disk on every redeploy, so the files disappear. Three ways to handle it:

**1. Object storage (recommended).** Set `AWS_STORAGE_BUCKET_NAME` and the
credentials. The bucket has to be private, and the settings sign every URL on
request so a document link expires instead of staying public forever.

- AWS S3: region `us-east-1`, bucket name set, credentials set.
- Cloudflare R2: region `auto`, `AWS_S3_ENDPOINT_URL=https://<account>.r2.cloudflarestorage.com`.
- Supabase: region `auto`, `AWS_S3_ENDPOINT_URL=https://<project>.supabase.co/storage/v1/s3`.

**2. A platform disk volume.** Railway and Render can mount a persistent volume
and point `MEDIA_ROOT` at it. Simple, but the files only exist on that one
platform.

**3. Local disk.** Fine for development. On a platform the files are lost on the
next deploy, which is why option 1 is the one to pick for production.

---

## M-Pesa callbacks

M-Pesa calls the application back over the public internet, so the callback URL
has to point at the live deployment.

1. Set `MPESA_CONFIRMATION_URL` to the callback address of the deployment, for
   example `https://flexifinance.up.railway.app/api/payments/mpesa/callback/`.
2. Register the same address in the M-Pesa Daraja portal under
   **LIPA > URL Configuration > Confirm URL**.
3. Set `FRONTEND_URL` to the public address of the site so the redirect after a
   payment returns to the right place.
4. Set `MPESA_ENVIRONMENT` to `sandbox` while testing and `production` for
   live payments.

---

## Going back to a local run

The local configuration is preserved in `flexifinance/settings.py` as commented
blocks. Uncomment the one you need.

**Force a local PostgreSQL server** even when `DATABASE_URL` is present:
uncomment the **LOCAL POSTGRESQL (explicit local override)** block near the
database settings. The active configuration reads `DATABASE_URL` first, and this
block overrides it.

**Force the local memory cache and database sessions:**
uncomment the **REDIS CACHE (explicit override)** block near the cache settings
to force Redis, or comment the `SESSION_ENGINE` line in the cache selection
block to go back to cache backed sessions.

**Force local disk for uploaded documents:**
uncomment the **LOCAL FILE STORAGE (explicit local override)** block near the
storage settings.

**Force a specific environment source:**
the configuration block near the top of the file has two commented lines. Uncomment
the first to always read the `.env` file, or the second to always read the
process environment.

A normal local run needs none of this. With `DEBUG=True` and a `.env` file in
the project root, the local PostgreSQL server, the local memory cache and local
disk are all selected automatically:

```bash
cp .env.example .env
python manage.py migrate
python manage.py runserver
```

---

## Troubleshooting

| Symptom | Cause and fix |
| --- | --- |
| `FileNotFoundError: .env` on startup | Already fixed. The settings no longer require the file |
| `connection to server at localhost port 5432 failed` | `DATABASE_URL` is not set in the platform, or the database service is not linked |
| `django.core.exceptions.ImproperlyConfigured: You're using the staticfiles app without setting STATIC_ROOT` | `collectstatic` did not run. Check the build step |
| Every asset returns 404 | `collectstatic` did not run, so WhiteNoise has nothing to serve from `STATIC_ROOT` |
| `Missing staticfiles manifest entry` | A template references an image that does not exist in `static/` |
| Users are logged out at random | Redis is missing on a multi-instance deployment, so sessions fell back to the cache |
| Uploaded documents vanish after a deploy | Media is on local disk. Switch to object storage |
| `DisallowedHost` | Add the domain to `ALLOWED_HOSTS` |
| M-Pesa callback never arrives | `MPESA_CONFIRMATION_URL` does not match the URL registered in the Daraja portal |
| The app is slow to start on Render | The free tier sleeps after 15 minutes without traffic |
