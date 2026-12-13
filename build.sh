#!/usr/bin/env bash
#
# Build step for Railway, Render and any other platform that runs a build
# command before starting the application.
#
#   bash build.sh
#
set -euo pipefail

echo "==> Installing Python dependencies"
# Upgrading pip is a convenience, never a build breaker: some platform
# images ship a pip that cannot reach the index, and that must not fail the
# deployment.
pip install --upgrade pip || echo "    (could not upgrade pip, continuing)"
pip install -r requirements.txt

echo "==> Collecting static files"
# WhiteNoise serves /static from STATIC_ROOT, so the manifest has to exist
# before the web process starts.
python manage.py collectstatic --noinput

echo "==> Build complete"
