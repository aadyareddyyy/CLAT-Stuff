# CLAT Preparation Docket — Flask Edition

A server-rendered Flask app for tracking CLAT prep: subject/topic progress, mock test scores (with matplotlib-generated charts), study hours, spaced-repetition revision, and an exam countdown. Data lives in a local SQLite database.

## Setup

```bash
pip install -r requirements.txt
python app.py
```

Open `http://127.0.0.1:5000`. The database (`clat_tracker.db`) and `static/charts/` images are created automatically on first run.

## Project structure

```
app.py                 Flask app + all routes, DB logic, chart generation
templates/              Jinja2 HTML pages
static/style.css        Styling (admit-card theme)
static/charts/          Auto-generated PNG charts (score trend, section breakdown)
clat_tracker.db         SQLite database (auto-created)
```

## Notes

- Profiles are name-only, no passwords — data is separated by profile name in SQLite, not securely authenticated. Fine for personal or small shared use; not for public deployment as-is.
- Charts are regenerated as PNG files each time you log a mock test, saved per-profile in `static/charts/`.
- Set a real `SECRET_KEY` environment variable before deploying anywhere public:
  ```bash
  export SECRET_KEY="something-long-and-random"
  ```
- To deploy (e.g. Render as a Web Service): build command `pip install -r requirements.txt`, start command `gunicorn app:app` (add `gunicorn` to `requirements.txt` first). Note that SQLite + local chart files won't persist across redeploys on most platforms unless you attach a persistent disk.
