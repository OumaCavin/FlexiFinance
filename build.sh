#!/usr/bin/env bash
#
# Build step for Railway, Render and any other platform that runs a build
# command before starting the application.
#
#   bash build.sh
#
set -euo pipefail

echo "==> Installing Python dependencies"
pip install --upgrade pip
pip install -r requirements.txt

echo "==> Collecting static files"
# WhiteNoise serves /static from STATIC_ROOT, so the manifest has to exist
# before the web process starts.
python manage.py collectstatic --noinput

echo "==> Build complete"
