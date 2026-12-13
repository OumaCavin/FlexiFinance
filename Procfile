web: gunicorn flexifinance.wsgi --log-file - --access-logfile - --workers 2 --timeout 120
release: python manage.py migrate --noinput

# Uncomment when Celery is enabled in flexifinance/settings.py:
# worker: celery -A flexifinance worker -l info
# beat: celery -A flexifinance beat -l info
