# Container image for Fly.io, DigitalOcean, AWS, Azure and any Docker host.
#
#   docker build -t flexifinance .
#   docker run -p 8000:8000 --env-file .env flexifinance
#
FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

RUN apt-get update \
 && apt-get install -y --no-install-recommends build-essential libpq-dev curl \
 && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# The settings module reads platform environment variables first and tolerates a
# missing .env file, so this step works inside the image without any secrets.
RUN python manage.py collectstatic --noinput

EXPOSE 8000

CMD ["gunicorn", "flexifinance.wsgi", "--bind", "0.0.0.0:8000", "--log-file", "-", "--access-logfile", "-", "--workers", "2", "--timeout", "120"]
