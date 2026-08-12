import os
import sqlite3
from datetime import datetime, timedelta

from flask import Flask, render_template, request, redirect, url_for, session, flash, g

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt

# ---------------------------------------------------------------------------
# Paths & app setup
# ---------------------------------------------------------------------------
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(BASE_DIR, 'clat_tracker.db')
CHARTS_DIR = os.path.join(BASE_DIR, 'static', 'charts')
os.makedirs(CHARTS_DIR, exist_ok=True)

app = Flask(__name__)
app.secret_key = os.environ.get('SECRET_KEY', 'dev-secret-change-this-in-production')

# ---------------------------------------------------------------------------
# Static syllabus data
# ---------------------------------------------------------------------------
SUBJECTS = [
    {'id': 'english', 'roman': 'I', 'name': 'English Language', 'max': 24,
     'topics': ['Reading Comprehension', 'Vocabulary in Context', 'Grammar & Usage',
                'Para Jumbles', 'Critical Reasoning in Passages']},
    {'id': 'gk', 'roman': 'II', 'name': 'Current Affairs & GK', 'max': 24,
     'topics': ['National Affairs', 'International Affairs', 'Static GK',
                'Awards & Honours', 'Sports & Miscellaneous']},
    {'id': 'legal', 'roman': 'III', 'name': 'Legal Reasoning', 'max': 28,
     'topics': ['Constitutional Law', 'Law of Contracts', 'Torts',
                'Criminal Law', 'Legal Maxims & Principles']},
    {'id': 'logical', 'roman': 'IV', 'name': 'Logical Reasoning', 'max': 22,
     'topics': ['Critical Reasoning', 'Analogies & Series', 'Syllogisms',
                'Puzzles & Arrangements', 'Statement-Assumption']},
    {'id': 'quant', 'roman': 'V', 'name': 'Quantitative Techniques', 'max': 22,
     'topics': ['Data Interpretation', 'Ratio, Proportion & Averages',
                'Percentages & Profit-Loss', 'Basic Algebra', 'Graphs & Charts']},
]
SUBJECT_MAP = {s['id']: s for s in SUBJECTS}
STATUS_CYCLE = {'not_started': 'in_progress', 'in_progress': 'done', 'done': 'not_started'}
STATUS_LABEL = {'not_started': 'Not started', 'in_progress': 'In progress', 'done': 'Completed'}
REVISION_INTERVALS = [3, 7, 15, 30]

# Chart palette — kept in sync with static/style.css
NAVY = '#1f3a5f'
MAROON = '#a4443f'
GOLD = '#a67c27'
GREEN = '#3f7d5c'
SLATE = '#5b6472'
GRID = '#d8dee8'
PAPER = '#fbfbf9'

# ---------------------------------------------------------------------------
# Database helpers
# ---------------------------------------------------------------------------
def get_db():
    if 'db' not in g:
        g.db = sqlite3.connect(DB_PATH)
        g.db.row_factory = sqlite3.Row
        g.db.execute('PRAGMA foreign_keys = ON')
    return g.db


@app.teardown_appcontext
def close_db(exception=None):
    db = g.pop('db', None)
    if db is not None:
        db.close()


def init_db():
    conn = sqlite3.connect(DB_PATH)
    conn.executescript('''
        CREATE TABLE IF NOT EXISTS profiles (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT UNIQUE NOT NULL,
            exam_date TEXT,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS topic_status (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            profile_id INTEGER NOT NULL REFERENCES profiles(id),
            subject_id TEXT NOT NULL,
            topic TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'not_started',
            UNIQUE(profile_id, subject_id, topic)
        );

        CREATE TABLE IF NOT EXISTS mock_tests (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            profile_id INTEGER NOT NULL REFERENCES profiles(id),
            date TEXT NOT NULL,
            total_score REAL NOT NULL,
            accuracy REAL,
            english REAL, gk REAL, legal REAL, logical REAL, quant REAL
        );

        CREATE TABLE IF NOT EXISTS study_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            profile_id INTEGER NOT NULL REFERENCES profiles(id),
            date TEXT NOT NULL,
            subject_id TEXT NOT NULL,
            hours REAL NOT NULL
        );

        CREATE TABLE IF NOT EXISTS revision_items (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            profile_id INTEGER NOT NULL REFERENCES profiles(id),
            topic_key TEXT NOT NULL,
            stage INTEGER NOT NULL DEFAULT 0,
            next_date TEXT NOT NULL,
            retired INTEGER NOT NULL DEFAULT 0
        );
    ''')
    conn.commit()
    conn.close()


def get_or_create_profile(name):
    db = get_db()
    row = db.execute('SELECT * FROM profiles WHERE name = ?', (name,)).fetchone()
    if row:
        return row
    db.execute('INSERT INTO profiles (name) VALUES (?)', (name,))
    db.commit()
    profile_id = db.execute('SELECT id FROM profiles WHERE name = ?', (name,)).fetchone()['id']
    rows = [(profile_id, s['id'], t) for s in SUBJECTS for t in s['topics']]
    db.executemany(
        'INSERT OR IGNORE INTO topic_status (profile_id, subject_id, topic) VALUES (?, ?, ?)',
        rows
    )
    db.commit()
    return db.execute('SELECT * FROM profiles WHERE id = ?', (profile_id,)).fetchone()


def today_iso():
    return datetime.now().strftime('%Y-%m-%d')


def add_days(date_str, n):
    return (datetime.strptime(date_str, '%Y-%m-%d') + timedelta(days=n)).strftime('%Y-%m-%d')


def fmt_date(date_str):
    return datetime.strptime(date_str, '%Y-%m-%d').strftime('%d %b %Y')


def roll_number(profile_id):
    year = datetime.now().year + 1
    return f'CLT{year}{profile_id:05d}'


# ---------------------------------------------------------------------------
# Auth guard
# ---------------------------------------------------------------------------
@app.before_request
def require_login():
    open_endpoints = {'login', 'static'}
    if request.endpoint not in open_endpoints and 'profile_id' not in session:
        return redirect(url_for('login'))


@app.context_processor
def inject_profile():
    if 'profile_id' in session:
        return {
            'current_profile_name': session.get('profile_name'),
            'current_roll_no': roll_number(session['profile_id']),
        }
    return {}


# ---------------------------------------------------------------------------
# Routes — auth
# ---------------------------------------------------------------------------
@app.route('/login', methods=['GET', 'POST'])
def login():
    if request.method == 'POST':
        name = request.form.get('name', '').strip().lower()
        if not name:
            flash('Enter a profile name to continue.')
            return redirect(url_for('login'))
        profile = get_or_create_profile(name)
        session['profile_id'] = profile['id']
        session['profile_name'] = profile['name']
        return redirect(url_for('dashboard'))
    return render_template('login.html')


@app.route('/logout')
def logout():
    session.clear()
    return redirect(url_for('login'))


@app.route('/')
def index():
    return redirect(url_for('dashboard'))


# ---------------------------------------------------------------------------
# Routes — dashboard
# ---------------------------------------------------------------------------
@app.route('/dashboard')
def dashboard():
    db = get_db()
    profile_id = session['profile_id']
    profile = db.execute('SELECT * FROM profiles WHERE id = ?', (profile_id,)).fetchone()

    total_topics = sum(len(s['topics']) for s in SUBJECTS)
    done_topics = db.execute(
        "SELECT COUNT(*) c FROM topic_status WHERE profile_id = ? AND status = 'done'",
        (profile_id,)
    ).fetchone()['c']
    overall_pct = round((done_topics / total_topics) * 100) if total_topics else 0

    latest_mock = db.execute(
        'SELECT * FROM mock_tests WHERE profile_id = ? ORDER BY date DESC, id DESC LIMIT 1',
        (profile_id,)
    ).fetchone()

    today_hours = db.execute(
        'SELECT COALESCE(SUM(hours), 0) h FROM study_logs WHERE profile_id = ? AND date = ?',
        (profile_id, today_iso())
    ).fetchone()['h']

    due_revisions = db.execute(
        'SELECT COUNT(*) c FROM revision_items WHERE profile_id = ? AND retired = 0 AND next_date <= ?',
        (profile_id, today_iso())
    ).fetchone()['c']

    days_left = None
    if profile['exam_date']:
        days_left = (datetime.strptime(profile['exam_date'], '%Y-%m-%d') - datetime.now()).days

    trend_chart = f'charts/trend_{profile_id}.png'
    has_trend_chart = os.path.exists(os.path.join(BASE_DIR, 'static', trend_chart))

    return render_template(
        'dashboard.html',
        overall_pct=overall_pct, done_topics=done_topics, total_topics=total_topics,
        latest_mock=latest_mock, today_hours=today_hours, due_revisions=due_revisions,
        exam_date=profile['exam_date'], days_left=days_left, fmt_date=fmt_date,
        trend_chart=trend_chart if has_trend_chart else None,
    )


@app.route('/exam-date', methods=['POST'])
def set_exam_date():
    db = get_db()
    exam_date = request.form.get('exam_date', '').strip()
    db.execute('UPDATE profiles SET exam_date = ? WHERE id = ?', (exam_date or None, session['profile_id']))
    db.commit()
    return redirect(url_for('dashboard'))


# ---------------------------------------------------------------------------
# Routes — subjects / topics
# ---------------------------------------------------------------------------
@app.route('/subjects')
def subjects():
    db = get_db()
    profile_id = session['profile_id']
    rows = db.execute('SELECT * FROM topic_status WHERE profile_id = ?', (profile_id,)).fetchall()
    status_by_key = {f"{r['subject_id']}::{r['topic']}": r['status'] for r in rows}

    subject_view = []
    for s in SUBJECTS:
        topic_rows = [
            {'topic': t, 'status': status_by_key.get(f"{s['id']}::{t}", 'not_started'),
             'label': STATUS_LABEL[status_by_key.get(f"{s['id']}::{t}", 'not_started')]}
            for t in s['topics']
        ]
        done = sum(1 for t in topic_rows if t['status'] == 'done')
        subject_view.append({**s, 'topic_rows': topic_rows, 'done': done, 'total': len(s['topics'])})

    return render_template('subjects.html', subject_view=subject_view)


@app.route('/subjects/toggle', methods=['POST'])
def toggle_topic():
    db = get_db()
    profile_id = session['profile_id']
    subject_id = request.form['subject_id']
    topic = request.form['topic']

    row = db.execute(
        'SELECT * FROM topic_status WHERE profile_id = ? AND subject_id = ? AND topic = ?',
        (profile_id, subject_id, topic)
    ).fetchone()
    new_status = STATUS_CYCLE[row['status']]
    db.execute(
        'UPDATE topic_status SET status = ? WHERE id = ?',
        (new_status, row['id'])
    )

    if new_status == 'done':
        key = f'{subject_id}::{topic}'
        existing = db.execute(
            'SELECT id FROM revision_items WHERE profile_id = ? AND topic_key = ? AND retired = 0',
            (profile_id, key)
        ).fetchone()
        if not existing:
            db.execute(
                'INSERT INTO revision_items (profile_id, topic_key, stage, next_date, retired) VALUES (?, ?, 0, ?, 0)',
                (profile_id, key, add_days(today_iso(), REVISION_INTERVALS[0]))
            )
    db.commit()
    return redirect(url_for('subjects'))


# ---------------------------------------------------------------------------
# Routes — mock tests
# ---------------------------------------------------------------------------
@app.route('/mocks', methods=['GET', 'POST'])
def mocks():
    db = get_db()
    profile_id = session['profile_id']

    if request.method == 'POST':
        date = request.form.get('date') or today_iso()
        total_score = request.form.get('total_score', type=float)
        accuracy = request.form.get('accuracy', type=float)
        section_scores = {s['id']: request.form.get(s['id'], type=float) for s in SUBJECTS}

        if total_score is not None:
            db.execute(
                '''INSERT INTO mock_tests (profile_id, date, total_score, accuracy, english, gk, legal, logical, quant)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)''',
                (profile_id, date, total_score, accuracy,
                 section_scores['english'], section_scores['gk'], section_scores['legal'],
                 section_scores['logical'], section_scores['quant'])
            )
            db.commit()
            generate_charts(profile_id)
        return redirect(url_for('mocks'))

    rows = db.execute(
        'SELECT * FROM mock_tests WHERE profile_id = ? ORDER BY date DESC, id DESC', (profile_id,)
    ).fetchall()

    trend_chart = f'charts/trend_{profile_id}.png'
    section_chart = f'charts/sections_{profile_id}.png'
    has_trend = os.path.exists(os.path.join(BASE_DIR, 'static', trend_chart))
    has_section = os.path.exists(os.path.join(BASE_DIR, 'static', section_chart))

    return render_template(
        'mocks.html', mocks=rows, subjects=SUBJECTS, fmt_date=fmt_date, today=today_iso(),
        trend_chart=trend_chart if has_trend else None,
        section_chart=section_chart if has_section else None,
    )


def generate_charts(profile_id):
    """Regenerate the score-trend and latest-section-breakdown PNGs for a profile."""
    db = get_db()
    rows = db.execute(
        'SELECT * FROM mock_tests WHERE profile_id = ? ORDER BY date ASC, id ASC', (profile_id,)
    ).fetchall()
    if not rows:
        return

    plt.rcParams['font.family'] = 'serif'

    # --- Score trend line chart ---
    dates = [r['date'][5:] for r in rows]
    scores = [r['total_score'] for r in rows]
    fig, ax = plt.subplots(figsize=(6, 2.6), dpi=150)
    fig.patch.set_facecolor(PAPER)
    ax.set_facecolor(PAPER)
    ax.plot(dates, scores, color=NAVY, linewidth=2, marker='o', markersize=4, markerfacecolor=GOLD, markeredgecolor=NAVY)
    ax.set_title('Mock Test Score Trend', color=NAVY, fontsize=11, loc='left')
    ax.grid(color=GRID, linewidth=0.6)
    ax.spines[['top', 'right']].set_visible(False)
    ax.spines[['left', 'bottom']].set_color(SLATE)
    ax.tick_params(colors=SLATE, labelsize=8)
    fig.tight_layout()
    fig.savefig(os.path.join(CHARTS_DIR, f'trend_{profile_id}.png'))
    plt.close(fig)

    # --- Latest section breakdown bar chart ---
    latest = rows[-1]
    labels = [s['roman'] for s in SUBJECTS]
    values = [latest[s['id']] or 0 for s in SUBJECTS]
    fig2, ax2 = plt.subplots(figsize=(6, 2.6), dpi=150)
    fig2.patch.set_facecolor(PAPER)
    ax2.set_facecolor(PAPER)
    bars = ax2.bar(labels, values, color=MAROON, width=0.5)
    for b in bars:
        ax2.text(b.get_x() + b.get_width() / 2, b.get_height() + 0.3, f'{b.get_height():.0f}',
                  ha='center', fontsize=8, color=NAVY)
    ax2.set_title('Latest Mock — Section-wise Score', color=NAVY, fontsize=11, loc='left')
    ax2.grid(color=GRID, linewidth=0.6, axis='y')
    ax2.spines[['top', 'right']].set_visible(False)
    ax2.spines[['left', 'bottom']].set_color(SLATE)
    ax2.tick_params(colors=SLATE, labelsize=8)
    fig2.tight_layout()
    fig2.savefig(os.path.join(CHARTS_DIR, f'sections_{profile_id}.png'))
    plt.close(fig2)


# ---------------------------------------------------------------------------
# Routes — study log
# ---------------------------------------------------------------------------
@app.route('/study', methods=['GET', 'POST'])
def study():
    db = get_db()
    profile_id = session['profile_id']

    if request.method == 'POST':
        date = request.form.get('date') or today_iso()
        subject_id = request.form.get('subject_id')
        hours = request.form.get('hours', type=float)
        if subject_id and hours:
            db.execute(
                'INSERT INTO study_logs (profile_id, date, subject_id, hours) VALUES (?, ?, ?, ?)',
                (profile_id, date, subject_id, hours)
            )
            db.commit()
        return redirect(url_for('study'))

    totals = db.execute(
        '''SELECT subject_id, COALESCE(SUM(hours), 0) total
           FROM study_logs WHERE profile_id = ? GROUP BY subject_id''',
        (profile_id,)
    ).fetchall()
    totals_map = {r['subject_id']: r['total'] for r in totals}
    subject_totals = [{**s, 'total': totals_map.get(s['id'], 0)} for s in SUBJECTS]

    return render_template('study.html', subjects=SUBJECTS, subject_totals=subject_totals, today=today_iso())


# ---------------------------------------------------------------------------
# Routes — revision queue
# ---------------------------------------------------------------------------
@app.route('/revision')
def revision():
    db = get_db()
    profile_id = session['profile_id']
    rows = db.execute(
        '''SELECT * FROM revision_items WHERE profile_id = ? AND retired = 0
           ORDER BY next_date ASC''',
        (profile_id,)
    ).fetchall()

    items = []
    for r in rows:
        subject_id, topic = r['topic_key'].split('::', 1)
        subject_name = SUBJECT_MAP[subject_id]['name']
        items.append({
            'id': r['id'], 'label': f'{subject_name} — {topic}',
            'next_date': r['next_date'], 'due': r['next_date'] <= today_iso(),
        })

    return render_template('revision.html', items=items, fmt_date=fmt_date)


@app.route('/revision/mark/<int:item_id>', methods=['POST'])
def mark_revised(item_id):
    db = get_db()
    profile_id = session['profile_id']
    row = db.execute(
        'SELECT * FROM revision_items WHERE id = ? AND profile_id = ?', (item_id, profile_id)
    ).fetchone()
    if row:
        next_stage = min(row['stage'] + 1, len(REVISION_INTERVALS) - 1)
        retired = 1 if row['stage'] >= len(REVISION_INTERVALS) - 1 else 0
        db.execute(
            'UPDATE revision_items SET stage = ?, next_date = ?, retired = ? WHERE id = ?',
            (next_stage, add_days(today_iso(), REVISION_INTERVALS[next_stage]), retired, item_id)
        )
        db.commit()
    return redirect(url_for('revision'))


# ---------------------------------------------------------------------------
if __name__ == '__main__':
    init_db()
    port = int(os.environ.get('PORT', 5000))
    app.run(host='0.0.0.0', port=port)
else:
    init_db()
