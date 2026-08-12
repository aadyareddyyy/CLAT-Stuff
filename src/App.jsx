import React, { useState, useCallback } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar } from 'recharts';

const SUBJECTS = [
  { id: 'english', roman: 'I', name: 'English Language', max: 24, topics: ['Reading Comprehension', 'Vocabulary in Context', 'Grammar & Usage', 'Para Jumbles', 'Critical Reasoning in Passages'] },
  { id: 'gk', roman: 'II', name: 'Current Affairs & GK', max: 24, topics: ['National Affairs', 'International Affairs', 'Static GK', 'Awards & Honours', 'Sports & Miscellaneous'] },
  { id: 'legal', roman: 'III', name: 'Legal Reasoning', max: 28, topics: ['Constitutional Law', 'Law of Contracts', 'Torts', 'Criminal Law', 'Legal Maxims & Principles'] },
  { id: 'logical', roman: 'IV', name: 'Logical Reasoning', max: 22, topics: ['Critical Reasoning', 'Analogies & Series', 'Syllogisms', 'Puzzles & Arrangements', 'Statement-Assumption'] },
  { id: 'quant', roman: 'V', name: 'Quantitative Techniques', max: 22, topics: ['Data Interpretation', 'Ratio, Proportion & Averages', 'Percentages & Profit-Loss', 'Basic Algebra', 'Graphs & Charts'] },
];

const STATUS = { NOT_STARTED: 'not_started', IN_PROGRESS: 'in_progress', DONE: 'done' };
const STATUS_LABEL = { not_started: 'Not started', in_progress: 'In progress', done: 'Completed' };
const STATUS_NEXT = { not_started: 'in_progress', in_progress: 'done', done: 'not_started' };
const REVISION_INTERVALS = [3, 7, 15, 30];
const STORAGE_PREFIX = 'clat-profile:';

function emptyData() {
  const topicStatus = {};
  SUBJECTS.forEach(s => s.topics.forEach(t => { topicStatus[`${s.id}::${t}`] = STATUS.NOT_STARTED; }));
  return { examDate: '', topicStatus, mockTests: [], studyLogs: [], revisionItems: [] };
}

function todayISO() { return new Date().toISOString().slice(0, 10); }
function daysBetween(a, b) { return Math.round((new Date(b) - new Date(a)) / 86400000); }
function fmtDate(d) { return new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }); }
function addDays(dateStr, n) {
  const d = new Date(dateStr + 'T00:00:00'); d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}

const GlobalStyle = () => (
  <style>{`
    @import url('https://fonts.googleapis.com/css2?family=Spectral:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500;600&family=Inter:wght@400;500;600;700&display=swap');
    .clat-root { --ink:#11161d; --ink2:#1a222c; --ink3:#212b37; --paper:#ece5d3; --paper-dim:#c9c0a9; --brass:#b6905a; --brass-light:#d9b98a; --maroon:#9a4444; --sage:#5f7f5c; --text:#f2eee3; --text-dim:#9aa0a8; --border:rgba(242,238,227,0.10);
      font-family:'Inter',sans-serif; background:var(--ink); color:var(--text); min-height:100vh; }
    .clat-root * { box-sizing:border-box; }
    .serif { font-family:'Spectral',serif; }
    .mono { font-family:'IBM Plex Mono',monospace; }
    .wrap { max-width:1080px; margin:0 auto; padding:28px 20px 60px; }
    .masthead { display:flex; justify-content:space-between; align-items:flex-end; border-bottom:2px solid var(--brass); padding-bottom:16px; margin-bottom:24px; flex-wrap:wrap; gap:14px; }
    .masthead h1 { font-size:28px; font-weight:600; margin:0; letter-spacing:0.3px; }
    .masthead .eyebrow { text-transform:uppercase; letter-spacing:2px; font-size:11px; color:var(--brass-light); margin-bottom:4px; }
    .profile-chip { font-family:'IBM Plex Mono',monospace; font-size:12px; color:var(--text-dim); display:flex; align-items:center; gap:10px; }
    .profile-chip button { background:none; border:1px solid var(--border); color:var(--text-dim); padding:5px 10px; border-radius:3px; cursor:pointer; font-family:inherit; font-size:11px; }
    .profile-chip button:hover { border-color:var(--brass); color:var(--brass-light); }
    .tabs { display:flex; gap:2px; margin-bottom:26px; border-bottom:1px solid var(--border); flex-wrap:wrap; }
    .tab { padding:10px 16px; background:none; border:none; color:var(--text-dim); font-family:'IBM Plex Mono',monospace; font-size:12px; letter-spacing:0.5px; cursor:pointer; border-bottom:2px solid transparent; text-transform:uppercase; }
    .tab.active { color:var(--paper); border-bottom-color:var(--brass); }
    .tab:hover:not(.active) { color:var(--text); }
    .card { background:var(--ink2); border:1px solid var(--border); border-radius:6px; padding:20px; }
    .grid-4 { display:grid; grid-template-columns:repeat(4,1fr); gap:14px; margin-bottom:24px; }
    .grid-2 { display:grid; grid-template-columns:1fr 1fr; gap:16px; }
    @media (max-width:760px) { .grid-4 { grid-template-columns:1fr 1fr; } .grid-2 { grid-template-columns:1fr; } }
    .seal { text-align:center; padding:18px 10px; }
    .seal .num { font-family:'IBM Plex Mono',monospace; font-size:30px; font-weight:600; color:var(--paper); line-height:1; }
    .seal .label { font-size:10px; text-transform:uppercase; letter-spacing:1.5px; color:var(--text-dim); margin-top:8px; }
    .stamp { border:2px solid var(--maroon); color:var(--brass-light); display:inline-block; padding:10px 18px; transform:rotate(-2deg); border-radius:4px; font-family:'IBM Plex Mono',monospace; text-align:center; background:rgba(154,68,68,0.08); }
    .stamp .n { font-size:34px; font-weight:600; display:block; color:var(--paper); }
    .stamp .t { font-size:10px; letter-spacing:2px; text-transform:uppercase; }
    h2.section-title { font-family:'Spectral',serif; font-size:19px; margin:0 0 16px; color:var(--paper); }
    .art-num { color:var(--brass-light); font-family:'IBM Plex Mono',monospace; font-size:12px; margin-right:8px; }
    .subject-block { border:1px solid var(--border); border-radius:6px; margin-bottom:14px; overflow:hidden; }
    .subject-head { display:flex; justify-content:space-between; align-items:center; padding:14px 16px; background:var(--ink3); }
    .subject-head h3 { margin:0; font-family:'Spectral',serif; font-size:16px; font-weight:600; }
    .bar-track { height:5px; background:var(--ink); border-radius:3px; overflow:hidden; width:120px; }
    .bar-fill { height:100%; background:var(--sage); }
    .topic-row { display:flex; justify-content:space-between; align-items:center; padding:10px 16px; border-top:1px solid var(--border); font-size:13.5px; }
    .status-btn { font-family:'IBM Plex Mono',monospace; font-size:10.5px; text-transform:uppercase; letter-spacing:0.5px; padding:5px 10px; border-radius:3px; cursor:pointer; border:1px solid; background:none; }
    .status-btn.not_started { color:var(--text-dim); border-color:var(--border); }
    .status-btn.in_progress { color:#e0b968; border-color:#e0b968; }
    .status-btn.done { color:var(--sage); border-color:var(--sage); }
    input, select { background:var(--ink); border:1px solid var(--border); color:var(--text); padding:8px 10px; border-radius:4px; font-family:'Inter',sans-serif; font-size:13px; width:100%; }
    input:focus, select:focus { outline:none; border-color:var(--brass); }
    label { font-size:11px; text-transform:uppercase; letter-spacing:1px; color:var(--text-dim); display:block; margin-bottom:5px; }
    .field { margin-bottom:12px; }
    .btn-primary { background:var(--brass); color:var(--ink); border:none; padding:10px 18px; border-radius:4px; font-weight:600; cursor:pointer; font-size:13px; }
    .btn-primary:hover { background:var(--brass-light); }
    .btn-ghost { background:none; border:1px solid var(--border); color:var(--text-dim); padding:8px 14px; border-radius:4px; cursor:pointer; font-size:12px; }
    .btn-ghost:hover { border-color:var(--brass); color:var(--brass-light); }
    table { width:100%; border-collapse:collapse; font-size:13px; }
    th { text-align:left; text-transform:uppercase; font-size:10.5px; letter-spacing:1px; color:var(--text-dim); padding:8px 10px; border-bottom:1px solid var(--border); }
    td { padding:9px 10px; border-bottom:1px solid var(--border); }
    .empty { color:var(--text-dim); font-size:13px; padding:20px; text-align:center; border:1px dashed var(--border); border-radius:6px; }
    .login-wrap { max-width:420px; margin:80px auto; padding:32px; }
    .login-wrap p.note { font-size:12px; color:var(--text-dim); line-height:1.6; margin-top:14px; }
    .revision-item { display:flex; justify-content:space-between; align-items:center; padding:12px 16px; border:1px solid var(--border); border-radius:6px; margin-bottom:10px; }
    .revision-item.due { border-color:var(--maroon); background:rgba(154,68,68,0.06); }
  `}</style>
);

function ProfileGate({ onEnter }) {
  const [name, setName] = useState('');
  return (
    <div className="clat-root">
      <GlobalStyle />
      <div className="login-wrap card">
        <div style={{ color: 'var(--brass-light)', fontSize: 11, letterSpacing: 2, textTransform: 'uppercase', marginBottom: 8 }}>CLAT Preparation Docket</div>
        <h1 className="serif" style={{ fontSize: 24, margin: '0 0 18px' }}>Open your file</h1>
        <div className="field">
          <label>Profile name</label>
          <input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. ananya" onKeyDown={e => e.key === 'Enter' && name.trim() && onEnter(name.trim().toLowerCase())} />
        </div>
        <button className="btn-primary" style={{ width: '100%' }} disabled={!name.trim()} onClick={() => onEnter(name.trim().toLowerCase())}>Enter</button>
        <p className="note">Your progress is saved in this browser under this profile name. It stays on this device only — open the same name on a different browser or device and it'll start empty. This is not a secure login.</p>
      </div>
    </div>
  );
}

export default function App() {
  const [profile, setProfile] = useState(null);
  const [data, setData] = useState(null);
  const [tab, setTab] = useState('dashboard');

  const loadProfile = useCallback((name) => {
    try {
      const raw = localStorage.getItem(STORAGE_PREFIX + name);
      setData(raw ? JSON.parse(raw) : emptyData());
    } catch {
      setData(emptyData());
    }
    setProfile(name);
  }, []);

  const save = useCallback((next) => {
    setData(next);
    if (!profile) return;
    try { localStorage.setItem(STORAGE_PREFIX + profile, JSON.stringify(next)); } catch { /* storage full or unavailable */ }
  }, [profile]);

  if (!profile) return <ProfileGate onEnter={loadProfile} />;
  if (!data) return <div className="clat-root"><GlobalStyle /><div className="wrap">Loading your file…</div></div>;

  const totalTopics = SUBJECTS.reduce((n, s) => n + s.topics.length, 0);
  const doneTopics = Object.values(data.topicStatus).filter(v => v === STATUS.DONE).length;
  const overallPct = Math.round((doneTopics / totalTopics) * 100);
  const sortedMocks = [...data.mockTests].sort((a, b) => a.date.localeCompare(b.date));
  const latestMock = sortedMocks[sortedMocks.length - 1];
  const daysLeft = data.examDate ? daysBetween(todayISO(), data.examDate) : null;
  const todayHours = data.studyLogs.filter(l => l.date === todayISO()).reduce((n, l) => n + Number(l.hours), 0);
  const dueRevisions = data.revisionItems.filter(r => !r.retired && r.nextDate <= todayISO());

  function cycleTopic(key) {
    const cur = data.topicStatus[key];
    const nextStatus = STATUS_NEXT[cur];
    const next = { ...data, topicStatus: { ...data.topicStatus, [key]: nextStatus } };
    if (nextStatus === STATUS.DONE) {
      const exists = data.revisionItems.find(r => r.key === key && !r.retired);
      if (!exists) {
        next.revisionItems = [...data.revisionItems, { key, stage: 0, nextDate: addDays(todayISO(), REVISION_INTERVALS[0]), retired: false }];
      }
    }
    save(next);
  }

  function markRevised(item) {
    const nextStage = Math.min(item.stage + 1, REVISION_INTERVALS.length - 1);
    const retired = item.stage >= REVISION_INTERVALS.length - 1;
    const updated = data.revisionItems.map(r => r === item ? { ...r, stage: nextStage, nextDate: addDays(todayISO(), REVISION_INTERVALS[nextStage]), retired } : r);
    save({ ...data, revisionItems: updated });
  }

  function topicLabel(key) {
    const [subId, topic] = key.split('::');
    const subj = SUBJECTS.find(s => s.id === subId);
    return `${subj.name} — ${topic}`;
  }

  return (
    <div className="clat-root">
      <GlobalStyle />
      <div className="wrap">
        <div className="masthead">
          <div>
            <div className="eyebrow">Case File</div>
            <h1 className="serif">CLAT Preparation Docket</h1>
          </div>
          <div className="profile-chip">
            <span>Profile: {profile}</span>
            <button onClick={() => { setProfile(null); setData(null); }}>Switch</button>
          </div>
        </div>

        <div className="tabs">
          {['dashboard', 'subjects', 'mocks', 'study log', 'revision'].map(t => {
            const id = t.replace(' ', '');
            return <button key={t} className={`tab ${tab === id ? 'active' : ''}`} onClick={() => setTab(id)}>{t}</button>;
          })}
        </div>

        {tab === 'dashboard' && (
          <Dashboard overallPct={overallPct} doneTopics={doneTopics} totalTopics={totalTopics} latestMock={latestMock}
            daysLeft={daysLeft} todayHours={todayHours} dueRevisions={dueRevisions} sortedMocks={sortedMocks}
            examDate={data.examDate} onSetExamDate={d => save({ ...data, examDate: d })} />
        )}

        {tab === 'subjects' && (
          <div>
            <h2 className="section-title">Sections of the Paper</h2>
            {SUBJECTS.map(s => {
              const total = s.topics.length;
              const done = s.topics.filter(t => data.topicStatus[`${s.id}::${t}`] === STATUS.DONE).length;
              return (
                <div className="subject-block" key={s.id}>
                  <div className="subject-head">
                    <h3><span className="art-num">SEC. {s.roman}</span>{s.name}</h3>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span className="mono" style={{ fontSize: 12, color: 'var(--text-dim)' }}>{done}/{total}</span>
                      <div className="bar-track"><div className="bar-fill" style={{ width: `${(done / total) * 100}%` }} /></div>
                    </div>
                  </div>
                  {s.topics.map(t => {
                    const key = `${s.id}::${t}`;
                    const st = data.topicStatus[key];
                    return (
                      <div className="topic-row" key={key}>
                        <span>{t}</span>
                        <button className={`status-btn ${st}`} onClick={() => cycleTopic(key)}>{STATUS_LABEL[st]}</button>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        )}

        {tab === 'mocks' && <MockTests data={data} save={save} sortedMocks={sortedMocks} />}
        {tab === 'studylog' && <StudyLog data={data} save={save} />}
        {tab === 'revision' && <Revision items={data.revisionItems} topicLabel={topicLabel} onRevised={markRevised} />}
      </div>
    </div>
  );
}

function Dashboard({ overallPct, doneTopics, totalTopics, latestMock, daysLeft, todayHours, dueRevisions, sortedMocks, examDate, onSetExamDate }) {
  const chartData = sortedMocks.map(m => ({ date: m.date.slice(5), score: Number(m.totalScore) }));
  return (
    <div>
      <div className="grid-4">
        <div className="card seal"><div className="num">{overallPct}%</div><div className="label">Syllabus covered · {doneTopics}/{totalTopics}</div></div>
        <div className="card seal"><div className="num">{latestMock ? latestMock.totalScore : '—'}</div><div className="label">Latest mock score</div></div>
        <div className="card seal"><div className="num">{todayHours || 0}h</div><div className="label">Studied today</div></div>
        <div className="card seal"><div className="num">{dueRevisions.length}</div><div className="label">Revisions due</div></div>
      </div>

      <div className="grid-2" style={{ marginBottom: 24 }}>
        <div className="card">
          <h2 className="section-title">Hearing Date</h2>
          {!examDate ? (
            <div className="field"><label>Set your CLAT exam date</label><input type="date" onChange={e => onSetExamDate(e.target.value)} /></div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 18, flexWrap: 'wrap' }}>
              <div className="stamp"><span className="n">{daysLeft >= 0 ? daysLeft : 0}</span><span className="t">Days To Go</span></div>
              <div style={{ fontSize: 13, color: 'var(--text-dim)' }}>Exam date: {fmtDate(examDate)}<br /><button className="btn-ghost" style={{ marginTop: 8 }} onClick={() => onSetExamDate('')}>Change date</button></div>
            </div>
          )}
        </div>
        <div className="card">
          <h2 className="section-title">Score Trend</h2>
          {chartData.length === 0 ? <div className="empty">Log a mock test to see your trend.</div> : (
            <ResponsiveContainer width="100%" height={140}>
              <LineChart data={chartData}>
                <CartesianGrid stroke="rgba(242,238,227,0.08)" />
                <XAxis dataKey="date" tick={{ fill: '#9aa0a8', fontSize: 10 }} />
                <YAxis tick={{ fill: '#9aa0a8', fontSize: 10 }} width={30} />
                <Tooltip contentStyle={{ background: '#1a222c', border: '1px solid rgba(242,238,227,0.1)', fontSize: 12 }} />
                <Line type="monotone" dataKey="score" stroke="#b6905a" strokeWidth={2} dot={{ r: 3, fill: '#d9b98a' }} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
    </div>
  );
}

function MockTests({ data, save, sortedMocks }) {
  const [form, setForm] = useState({ date: todayISO(), totalScore: '', accuracy: '', sections: Object.fromEntries(SUBJECTS.map(s => [s.id, ''])) });
  function submit() {
    if (!form.totalScore) return;
    const entry = { date: form.date, totalScore: Number(form.totalScore), accuracy: form.accuracy ? Number(form.accuracy) : null, sections: form.sections };
    save({ ...data, mockTests: [...data.mockTests, entry] });
    setForm({ date: todayISO(), totalScore: '', accuracy: '', sections: Object.fromEntries(SUBJECTS.map(s => [s.id, ''])) });
  }
  const latest = sortedMocks[sortedMocks.length - 1];
  const sectionChartData = latest ? SUBJECTS.map(s => ({ name: s.roman, score: Number(latest.sections?.[s.id] || 0) })) : [];
  return (
    <div className="grid-2">
      <div className="card">
        <h2 className="section-title">Log a Mock Test</h2>
        <div className="grid-2">
          <div className="field"><label>Date</label><input type="date" value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} /></div>
          <div className="field"><label>Total score</label><input type="number" value={form.totalScore} onChange={e => setForm({ ...form, totalScore: e.target.value })} placeholder="/ 120" /></div>
        </div>
        <div className="field"><label>Accuracy %</label><input type="number" value={form.accuracy} onChange={e => setForm({ ...form, accuracy: e.target.value })} placeholder="optional" /></div>
        <label style={{ marginTop: 4 }}>Section-wise scores</label>
        <div className="grid-2">
          {SUBJECTS.map(s => (
            <div className="field" key={s.id}><label style={{ textTransform: 'none', letterSpacing: 0 }}>{s.name}</label>
              <input type="number" value={form.sections[s.id]} onChange={e => setForm({ ...form, sections: { ...form.sections, [s.id]: e.target.value } })} placeholder={`/ ${s.max}`} />
            </div>
          ))}
        </div>
        <button className="btn-primary" onClick={submit}>Save mock test</button>
      </div>
      <div className="card">
        <h2 className="section-title">Latest Breakdown</h2>
        {!latest ? <div className="empty">No mock tests logged yet.</div> : (
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={sectionChartData}>
              <CartesianGrid stroke="rgba(242,238,227,0.08)" />
              <XAxis dataKey="name" tick={{ fill: '#9aa0a8', fontSize: 11 }} />
              <YAxis tick={{ fill: '#9aa0a8', fontSize: 10 }} width={26} />
              <Tooltip contentStyle={{ background: '#1a222c', border: '1px solid rgba(242,238,227,0.1)', fontSize: 12 }} />
              <Bar dataKey="score" fill="#b6905a" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
        <div style={{ marginTop: 18, maxHeight: 220, overflowY: 'auto' }}>
          <table>
            <thead><tr><th>Date</th><th>Score</th><th>Accuracy</th></tr></thead>
            <tbody>
              {[...sortedMocks].reverse().map((m, i) => (
                <tr key={i}><td>{fmtDate(m.date)}</td><td className="mono">{m.totalScore}</td><td className="mono">{m.accuracy ?? '—'}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function StudyLog({ data, save }) {
  const [form, setForm] = useState({ date: todayISO(), subject: SUBJECTS[0].id, hours: '' });
  function submit() {
    if (!form.hours) return;
    save({ ...data, studyLogs: [...data.studyLogs, { ...form, hours: Number(form.hours) }] });
    setForm({ ...form, hours: '' });
  }
  const bySubject = SUBJECTS.map(s => ({ ...s, total: data.studyLogs.filter(l => l.subject === s.id).reduce((n, l) => n + l.hours, 0) }));
  return (
    <div className="grid-2">
      <div className="card">
        <h2 className="section-title">Log Study Hours</h2>
        <div className="field"><label>Date</label><input type="date" value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} /></div>
        <div className="field"><label>Section</label>
          <select value={form.subject} onChange={e => setForm({ ...form, subject: e.target.value })}>
            {SUBJECTS.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <div className="field"><label>Hours</label><input type="number" step="0.5" value={form.hours} onChange={e => setForm({ ...form, hours: e.target.value })} /></div>
        <button className="btn-primary" onClick={submit}>Add entry</button>
      </div>
      <div className="card">
        <h2 className="section-title">Total Hours by Section</h2>
        {bySubject.map(s => (
          <div key={s.id} style={{ marginBottom: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 4 }}><span>{s.name}</span><span className="mono">{s.total}h</span></div>
            <div className="bar-track" style={{ width: '100%' }}><div className="bar-fill" style={{ width: `${Math.min(100, s.total * 4)}%` }} /></div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Revision({ items, topicLabel, onRevised }) {
  const active = items.filter(r => !r.retired).sort((a, b) => a.nextDate.localeCompare(b.nextDate));
  return (
    <div className="card">
      <h2 className="section-title">Revision Queue</h2>
      {active.length === 0 ? <div className="empty">Complete topics in Sections to add them here for spaced revision.</div> : (
        active.map((r, i) => {
          const due = r.nextDate <= todayISO();
          return (
            <div className={`revision-item ${due ? 'due' : ''}`} key={i}>
              <div>
                <div style={{ fontSize: 13.5 }}>{topicLabel(r.key)}</div>
                <div className="mono" style={{ fontSize: 11, color: 'var(--text-dim)', marginTop: 3 }}>{due ? 'Due today' : `Due ${fmtDate(r.nextDate)}`}</div>
              </div>
              <button className="btn-ghost" onClick={() => onRevised(r)}>Mark revised</button>
            </div>
          );
        })
      )}
    </div>
  );
}
