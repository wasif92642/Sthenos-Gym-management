import { useCallback, useEffect, useRef, useState } from 'react';
import { Sparkles, Send, Dumbbell, MessageSquare, AlertCircle, FileText, Plug, MessagesSquare } from 'lucide-react';
import { aiAPI, customerAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../context/I18nContext';
import { LoadingSpinner } from '../components/Shared';
import ConnectPanel from '../components/ai/ConnectPanel';
import SummariesPanel from '../components/ai/SummariesPanel';
import ReminderQueue from '../components/ai/ReminderQueue';
import toast from 'react-hot-toast';

function NotConnected({ goConnect, canManage }) {
  const { t } = useI18n();
  return (
    <div className="ai-banner">
      <AlertCircle size={18} />
      <span>
        {t('ai.chat.notConfigured')}{' '}
        {canManage && <button className="btn-link-sm" onClick={goConnect}>{t('ai.connect.open')}</button>}
      </span>
    </div>
  );
}

function Chat({ configured, goConnect, canManage }) {
  const { t, lang } = useI18n();
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const endRef = useRef(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages, busy]);

  const send = async (text) => {
    const content = (text ?? input).trim();
    if (!content || busy) return;
    const next = [...messages, { role: 'user', content }];
    setMessages(next);
    setInput('');
    setBusy(true);
    try {
      const res = await aiAPI.chat({ messages: next, language: lang });
      setMessages([...next, { role: 'assistant', content: res.data.data.reply }]);
    } catch (err) {
      setMessages(next.slice(0, -1));
      setInput(content);
      toast.error(err.response?.data?.message || 'AI request failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {!configured && <NotConnected goConnect={goConnect} canManage={canManage} />}
      <div className="card ai-chat">
        <div className="ai-messages">
          {messages.length === 0 && (
            <div className="ai-suggestions">
              {['ai.chat.s1', 'ai.chat.s2', 'ai.chat.s3', 'ai.chat.s4'].map((k) => (
                <button key={k} className="btn btn-secondary btn-sm" onClick={() => send(t(k))} disabled={!configured || busy}>{t(k)}</button>
              ))}
            </div>
          )}
          {messages.map((m, i) => <div key={i} className={`ai-msg ${m.role}`} dir="auto">{m.content}</div>)}
          {busy && <div className="ai-msg assistant ai-muted">{t('ai.chat.thinking')}</div>}
          <div ref={endRef} />
        </div>
        <form className="ai-input" onSubmit={(e) => { e.preventDefault(); send(); }}>
          <input
            className="form-control"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t('ai.chat.placeholder')}
            maxLength={2000}
            disabled={!configured}
            dir="auto"
          />
          <button className="btn btn-primary" type="submit" disabled={!configured || busy || !input.trim()} aria-label={t('common.send')}>
            <Send size={15} />
          </button>
        </form>
      </div>
    </>
  );
}

function WorkoutPlanner({ configured, goConnect, canManage }) {
  const { t, lang, languages } = useI18n();
  const [members, setMembers] = useState([]);
  const [form, setForm] = useState({ customer_id: '', goal: '', days_per_week: 4, language: lang });
  const [plan, setPlan] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    customerAPI.getAll({ status: 'active' }).then((res) => setMembers(res.data.data || [])).catch(() => {});
  }, []);

  const generate = async () => {
    if (!form.customer_id) return;
    setBusy(true);
    setPlan('');
    try {
      const res = await aiAPI.workoutPlan(form);
      setPlan(res.data.data.plan);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to generate plan');
    } finally {
      setBusy(false);
    }
  };

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <div className="card">
      {!configured && <NotConnected goConnect={goConnect} canManage={canManage} />}
      <div className="form-row">
        <div className="form-group">
          <label>{t('ai.workout.member')}</label>
          <select className="form-control" value={form.customer_id} onChange={set('customer_id')}>
            <option value="">{t('ai.workout.select')}</option>
            {members.map((m) => <option key={m.id} value={m.id}>{m.customer_code} — {m.name}</option>)}
          </select>
        </div>
        <div className="form-group">
          <label>{t('ai.workout.goal')}</label>
          <input className="form-control" value={form.goal} onChange={set('goal')} placeholder={t('ai.workout.goalPh')} maxLength={200} />
        </div>
        <div className="form-group">
          <label>{t('ai.workout.days')}</label>
          <select className="form-control" value={form.days_per_week} onChange={set('days_per_week')}>
            {[2, 3, 4, 5, 6].map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
        </div>
        <div className="form-group">
          <label>{t('common.language')}</label>
          <select className="form-control" value={form.language} onChange={set('language')}>
            {languages.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
          </select>
        </div>
      </div>
      <button className="btn btn-primary" onClick={generate} disabled={!configured || busy || !form.customer_id}>
        <Dumbbell size={15} /> {t('common.generate')}
      </button>
      {busy && <LoadingSpinner />}
      {plan && (
        <>
          <pre className="ai-plan" dir="auto" style={{ marginTop: '1rem' }}>{plan}</pre>
          <p className="ai-muted" style={{ marginTop: 8 }}>{t('ai.workout.disclaimer')}</p>
        </>
      )}
    </div>
  );
}

export default function AIAssistant() {
  const { t } = useI18n();
  const { admin } = useAuth();
  const canManage = admin?.role === 'super_admin' || admin?.role === 'admin';
  const [tab, setTab] = useState('chat');
  const [status, setStatus] = useState(null);

  const loadStatus = useCallback(() => {
    aiAPI.status().then((res) => setStatus(res.data.data)).catch(() => setStatus({ configured: false }));
  }, []);
  useEffect(() => { loadStatus(); }, [loadStatus]);

  const tabs = [
    { id: 'chat', icon: MessageSquare, label: t('ai.tab.chat') },
    { id: 'summaries', icon: FileText, label: t('ai.tab.summaries') },
    { id: 'queue', icon: MessagesSquare, label: t('ai.tab.queue') },
    { id: 'workout', icon: Dumbbell, label: t('ai.tab.workout') },
    ...(canManage ? [{ id: 'connect', icon: Plug, label: t('ai.tab.connect') }] : []),
  ];
  const goConnect = () => setTab('connect');

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1><Sparkles size={22} /> {t('ai.chat.title')}</h1>
          <p>{t('ai.chat.subtitle')}</p>
        </div>
        {status && (
          <span className={`badge ${status.configured ? 'badge-active' : 'badge-inactive'}`}>
            {status.configured ? `${status.provider} · ${status.model}` : t('ai.connect.offline')}
          </span>
        )}
      </div>

      <div className="tabs" role="tablist">
        {tabs.map(({ id, icon: Icon, label }) => (
          <button key={id} role="tab" aria-selected={tab === id} className={`tab ${tab === id ? 'active' : ''}`} onClick={() => setTab(id)}>
            <Icon size={14} /> {label}
          </button>
        ))}
      </div>

      {!status ? <LoadingSpinner /> : (
        <>
          {tab === 'chat' && <Chat configured={status.configured} goConnect={goConnect} canManage={canManage} />}
          {tab === 'summaries' && <SummariesPanel configured={status.configured} />}
          {tab === 'queue' && <ReminderQueue />}
          {tab === 'workout' && <WorkoutPlanner configured={status.configured} goConnect={goConnect} canManage={canManage} />}
          {tab === 'connect' && canManage && <ConnectPanel onChanged={loadStatus} />}
        </>
      )}
    </div>
  );
}
