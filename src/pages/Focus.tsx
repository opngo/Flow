import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useClock } from '../hooks/useClock';
import { format } from 'date-fns';
import { motion } from 'framer-motion';
import { useFlow } from '../store';
import { useUI } from '../ui';
import {
  Badge, Btn, Chip, Field, Icon, IconBtn, Modal, Panel, ProgressRing, SectionHead, Segmented, Select,
  Stat, TextArea, TextInput, Toggle,
} from '../components/ui';
import { bucketSessions } from '../lib/analytics';
import { minsToClock, minsToHM, cn } from '../lib/utils';
import { computeSubjectGrade } from '../lib/grades';

const RATINGS = [
  { value: 1, icon: 'CloudRain', label: 'Scattered' },
  { value: 2, icon: 'Cloud', label: 'Distracted' },
  { value: 3, icon: 'CloudSun', label: 'Okay' },
  { value: 4, icon: 'Sun', label: 'Locked in' },
  { value: 5, icon: 'Sparkles', label: 'Flow state' },
];

export default function Focus() {
  const db = useFlow((s) => s.db);
  // Actions are stable references in the store, so individual selectors never
  // re-render this page just because the database object changed.
  const startFocus = useFlow((s) => s.startFocus);
  const pauseFocus = useFlow((s) => s.pauseFocus);
  const resumeFocus = useFlow((s) => s.resumeFocus);
  const resetFocus = useFlow((s) => s.resetFocus);
  const skipPhase = useFlow((s) => s.skipPhase);
  const extendFocus = useFlow((s) => s.extendFocus);
  const finishPhase = useFlow((s) => s.finishPhase);
  const bumpDistraction = useFlow((s) => s.bumpDistraction);
  const patchFocus = useFlow((s) => s.patchFocus);
  const updateSettings = useFlow((s) => s.updateSettings);
  const focusMode = useUI((s) => s.focusMode);
  const setFocusMode = useUI((s) => s.setFocusMode);
  const setImmersive = useUI((s) => s.setImmersive);
  const navigate = useNavigate();
  const [promptOpen, setPromptOpen] = useState(false);
  const [rating, setRating] = useState<number | undefined>();
  const [note, setNote] = useState('');
  const [attachTask, setAttachTask] = useState<string>('');

  /* The block counts down against the wall clock; this makes React look at it
     every second instead of whenever something else happens to change. */
  const now = useClock(!!db.focus?.running);

  const f = db.focus;
  const profile = db.settings.timerProfiles.find((p) => p.id === (f?.profileId ?? db.settings.activeProfileId)) ?? db.settings.timerProfiles[0];
  const phase = f?.phase ?? 'focus';
  const total = phase === 'focus' ? profile?.focus ?? 25 : phase === 'short-break' ? profile?.shortBreak ?? 5 : profile?.longBreak ?? 15;
  const remainingMs = f?.running && f.endsAt ? new Date(f.endsAt).getTime() - now : f?.remainingMs ?? total * 60000;
  const pct = Math.min(100, Math.max(0, 100 - (remainingMs / (total * 60000)) * 100));
  const running = !!f?.running;

  const bucket = useMemo(() => bucketSessions(db.focusSessions), [db.focusSessions]);
  const today = format(new Date(), 'yyyy-MM-dd');
  const todayMinutes = bucket[today]?.minutes ?? 0;
  const todaySessions = db.focusSessions.filter((s) => format(new Date(s.startedAt), 'yyyy-MM-dd') === today && s.kind === 'focus');
  const weekMinutes = Object.entries(bucket)
    .filter(([d]) => (Date.now() - new Date(`${d}T12:00:00`).getTime()) < 7 * 86400000)
    .reduce((a, [, v]) => a + v.minutes, 0);

  /* The clock column used to end in empty glass under the buttons. These give
     it something true to say: when this block lands, the week around today, and
     the last blocks actually logged. */
  const endAt = running && f?.endsAt ? new Date(f.endsAt) : new Date(now + remainingMs);
  const week = useMemo(() => {
    const days = Array.from({ length: 7 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (6 - i));
      const key = format(d, 'yyyy-MM-dd');
      return { key, minutes: bucket[key]?.minutes ?? 0, isToday: i === 6, day: format(d, 'EEEEE') };
    });
    const max = Math.max(1, ...days.map((d) => d.minutes));
    return { days, max };
  }, [bucket]);
  const recent = useMemo(
    () => [...db.focusSessions].filter((s) => s.kind === 'focus').sort((a, b) => +new Date(b.startedAt) - +new Date(a.startedAt)).slice(0, 5),
    [db.focusSessions],
  );

  const task = db.todos.find((t) => t.id === f?.todoId);
  const subject = db.subjects.find((s) => s.id === f?.subjectId);
  const queue = db.todos.filter((t) => t.status !== 'done' && t.status !== 'archived').slice(0, 6);

  const phaseColor = phase === 'focus' ? 'var(--accent)' : 'var(--success)';

  const onFinish = () => {
    if (phase === 'focus') setPromptOpen(true);
    else finishPhase();
  };

  return (
    <div className="space-y-4 pb-8">
      <div className="flex flex-wrap items-end justify-between gap-3 pt-2">
        <div>
          <h1 className="h1">Focus</h1>
          <div className="mt-0.5 text-[12px] text-muted">
            {profile?.name} · {profile?.focus}/{profile?.shortBreak}/{profile?.longBreak} · long break every {profile?.sessionsBeforeLong}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Select
            value={db.settings.activeProfileId}
            onChange={(v) => { updateSettings((s) => ({ ...s, activeProfileId: v })); startFocus({ profileId: v, subjectId: f?.subjectId, todoId: f?.todoId }); }}
            options={db.settings.timerProfiles.map((p) => ({ value: p.id, label: p.name }))}
          />
          <Btn variant="primary" icon="Maximize" onClick={() => setImmersive(true)}>Immersive</Btn>
          <Btn variant="soft" icon={focusMode ? 'Minimize2' : 'Crosshair'} onClick={() => setFocusMode(!focusMode)}>
            {focusMode ? 'Exit focus mode' : 'Focus mode'}
          </Btn>
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-[1.4fr_1fr]">
        <Panel className="relative flex h-full flex-col overflow-hidden p-5 pb-[104px]">
          {/* The clock, the controls and the foot share the height evenly, so a
              tall neighbouring column no longer opens a hole under the buttons. */}
          <div className="flex flex-1 flex-col items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              {(['focus', 'short-break', 'long-break'] as const).map((p) => (
                <button key={p} onClick={() => skipPhase()} data-tip={`Switch to a ${p.replace('-', ' ')}`}
                  className={cn('focusable chip capitalize', phase === p && 'text-accent')}
                  style={phase === p ? { background: 'var(--accent-soft)' } : undefined}>
                  <Icon name={p === 'focus' ? 'Timer' : p === 'short-break' ? 'Coffee' : 'Moon'} size={11} />
                  {p.replace('-', ' ')}
                </button>
              ))}
              <span className="ml-2 flex items-center gap-1">
                {Array.from({ length: profile?.sessionsBeforeLong ?? 4 }, (_, i) => (
                  <span key={i} className="h-1.5 w-1.5 rounded-full" style={{ background: i < (f?.sessionsDone ?? 0) % (profile?.sessionsBeforeLong ?? 4) ? 'var(--accent)' : 'var(--surface-3)' }} />
                ))}
              </span>
            </div>

            {/* The ring grows with the column instead of sitting at a fixed
                248 px in the middle of a much taller panel. */}
            <div className="relative flex aspect-square w-[min(100%,clamp(280px,42vh,460px))] items-center justify-center">
              <svg viewBox="0 0 248 248" className="absolute h-full w-full -rotate-90">
                <circle cx={124} cy={124} r={112} fill="none" stroke="var(--surface-2)" strokeWidth={10} />
                <motion.circle
                  cx={124} cy={124} r={112} fill="none" stroke={phaseColor} strokeWidth={10} strokeLinecap="round"
                  strokeDasharray={2 * Math.PI * 112}
                  animate={{ strokeDashoffset: 2 * Math.PI * 112 * (1 - pct / 100) }}
                  /* Running: the ring creeps with the second instead of
                     snapping a notch each tick. */
                  transition={{ duration: running ? 1.05 : 0.6, ease: running ? 'linear' : 'easeOut' }}
                />
              </svg>
              {/* liquid fill */}
              <div className="absolute inset-[10.5%] overflow-hidden rounded-full">
                <motion.div
                  className="absolute inset-x-0 bottom-0"
                  animate={{ height: `${pct}%` }}
                  transition={{ duration: running ? 1.05 : 0.6, ease: running ? 'linear' : 'easeOut' }}
                  style={{ background: `linear-gradient(180deg, color-mix(in srgb, ${phaseColor} 35%, transparent), color-mix(in srgb, ${phaseColor} 12%, transparent))` }}
                />
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <div className="num text-[clamp(34px,4.4vw,52px)] font-semibold leading-none tracking-tight">{minsToClock(remainingMs / 60000)}</div>
                  <div className="mt-1 text-[10.5px] uppercase tracking-[0.14em] text-muted">{running ? 'running' : 'paused'}</div>
                  <div className="mt-1 text-[10px] text-faint">{(f?.sessionsDone ?? 0) + (running ? 1 : 0)} of {profile?.sessionsBeforeLong ?? 4} to a long break</div>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              {running ? (
                <Btn variant="primary" size="lg" icon="Pause" onClick={pauseFocus}>Pause</Btn>
              ) : (
                <Btn variant="primary" size="lg" icon="Play" onClick={() => (f?.remainingMs && f.phase ? resumeFocus() : startFocus({ todoId: attachTask || undefined, subjectId: subject?.id, mixId: profile?.mixId }))}>
                  {f?.remainingMs ? 'Resume' : 'Start focus'}
                </Btn>
              )}
              <Btn variant="soft" icon="SkipForward" onClick={skipPhase}>Skip</Btn>
              <Btn variant="soft" icon="Plus" onClick={() => extendFocus(5)}>+5 min</Btn>
              <Btn variant="soft" icon="RotateCcw" onClick={resetFocus}>Reset</Btn>
              <Btn variant="tonal" icon="Check" onClick={onFinish}>Finish &amp; log</Btn>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-1.5">
              <Chip icon="CircleAlert" onClick={bumpDistraction}>Distractions: {f?.distractions ?? 0}</Chip>
              {task && <Chip icon="CheckSquare" onClick={() => navigate('/todos')}>{task.title}</Chip>}
              {subject && <Chip icon={subject.icon} color={subject.color}>{subject.name}</Chip>}
              {profile?.strict && <Badge tone="warning">strict mode</Badge>}
            </div>
          </div>

          {/* The foot of the clock: the cycle as four steps, when this block
              lands, and the week it belongs to. */}
          <div className="absolute inset-x-5 bottom-4">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                {Array.from({ length: profile?.sessionsBeforeLong ?? 4 }, (_, i) => {
                  const done = i < (f?.sessionsDone ?? 0) % (profile?.sessionsBeforeLong ?? 4);
                  const current = i === (f?.sessionsDone ?? 0) % (profile?.sessionsBeforeLong ?? 4) && phase === 'focus';
                  return (
                    <span
                      key={i}
                      data-label="meta"
                      className="flex h-5 items-center gap-1 rounded-[6px] px-1.5 text-[10px]"
                      style={{
                        background: done ? 'color-mix(in srgb, var(--accent) 22%, transparent)' : current ? 'var(--accent-soft)' : 'var(--surface-1)',
                        color: done ? 'var(--accent)' : current ? 'var(--accent)' : 'var(--text-faint)',
                      }}
                    >
                      <Icon name={done ? 'Check' : current ? 'Play' : 'Circle'} size={9} />
                      <span className="num">{i + 1}</span>
                    </span>
                  );
                })}
                <span className="ml-1 text-[10.5px] text-faint" data-label="meta">
                  {phase === 'focus' ? 'focus' : phase === 'short-break' ? 'short break' : 'long break'} ends {format(endAt, 'h:mm a')}
                </span>
              </div>
              <div className="mt-2 flex items-end gap-1">
                {week.days.map((d) => (
                  <div key={d.key} className="flex w-8 flex-col items-center gap-1" data-tip={`${d.day} · ${minsToHM(d.minutes)}`}>
                    <span
                      className="w-full rounded-[3px]"
                      style={{
                        height: `${Math.max(3, (d.minutes / week.max) * 22)}px`,
                        background: d.minutes
                          ? d.isToday ? 'var(--accent)' : 'color-mix(in srgb, var(--accent) 42%, transparent)'
                          : 'color-mix(in srgb, var(--text-faint) 16%, transparent)',
                      }}
                    />
                    <span data-label="meta" className={cn('text-[9px]', d.isToday ? 'text-accent' : 'text-faint')}>{d.day}</span>
                  </div>
                ))}
                <span className="ml-auto self-center text-[10.5px] text-faint" data-label="meta">{minsToHM(weekMinutes)} this week</span>
              </div>
            </div>
          </div>
        </Panel>

        <div className="space-y-3">
          <Panel className="p-3">
            <SectionHead title="Attach" subtitle="Sessions log against whatever is linked here" />
            <div className="space-y-2">
              <Field label="Task">
                <Select
                  value={f?.todoId ?? ''}
                  onChange={(v) => {
                    const t = db.todos.find((x) => x.id === v);
                    useFlow.getState().patchFocus({ todoId: v || undefined, subjectId: t?.subjectId, categoryId: t?.categoryId });
                    setAttachTask(v);
                  }}
                  options={[{ value: '', label: 'No task' }, ...queue.map((t) => ({ value: t.id, label: t.title }))]}
                />
              </Field>
              <Field label="Subject">
                <Select
                  value={f?.subjectId ?? ''}
                  onChange={(v) => patchFocus({ subjectId: v || undefined })}
                  options={[{ value: '', label: 'No subject' }, ...db.subjects.map((s) => ({ value: s.id, label: s.name, icon: s.icon }))]}
                />
              </Field>
              <Field label="Sound mix">
                <Select
                  value={f?.mixId ?? ''}
                  onChange={(v) => patchFocus({ mixId: v || undefined })}
                  options={[{ value: '', label: 'None' }, ...db.mixes.map((m) => ({ value: m.id, label: m.name }))]}
                />
              </Field>
              <div className="rounded-[12px] bg-s1 p-2.5">
                <Toggle
                  label="Strict mode"
                  description="Pause is disabled during focus"
                  checked={!!profile?.strict}
                  onChange={(v) => updateSettings((s) => ({
                    ...s,
                    timerProfiles: s.timerProfiles.map((p) => (p.id === profile?.id ? { ...p, strict: v } : p)),
                  }))}
                />
                <Toggle
                  label="Auto-start breaks"
                  checked={!!profile?.autoStartBreaks}
                  onChange={(v) => updateSettings((s) => ({
                    ...s,
                    timerProfiles: s.timerProfiles.map((p) => (p.id === profile?.id ? { ...p, autoStartBreaks: v } : p)),
                  }))}
                />
              </div>
            </div>
          </Panel>

          <div className="grid grid-cols-3 gap-2">
            <Stat label="Today" value={minsToHM(todayMinutes)} sub={`${todaySessions.length} sessions`} icon="Timer" />
            <Stat label="This week" value={minsToHM(weekMinutes)} icon="CalendarDays" />
            <Stat label="Streak" value={`${(f?.sessionsDone ?? 0)}`} sub="sessions in cycle" icon="Flame" tone="warning" />
          </div>

          <Panel className="p-3">
            <SectionHead title="Queue" subtitle="Next in line — click to attach" />
            <div className="space-y-1">
              {queue.map((t) => (
                <button key={t.id} onClick={() => { setAttachTask(t.id); patchFocus({ todoId: t.id, subjectId: t.subjectId, categoryId: t.categoryId }); }}
                  className="focusable flex w-full items-center gap-2 rounded-[10px] px-2 py-1.5 text-left text-[12px] hover:bg-s1">
                  <Icon name="CheckSquare" size={13} className="text-faint" />
                  <span className="flex-1 truncate">{t.title}</span>
                  {t.estimateMin ? <span className="num text-[10.5px] text-faint">{t.estimateMin}m</span> : null}
                </button>
              ))}
            </div>
          </Panel>
        </div>
      </div>

      <FocusTimers />

      <div className="grid gap-3 md:grid-cols-2">
        <Panel className="p-3">
          <SectionHead title="Today's sessions" subtitle="Logged automatically when a block completes" />
          <div className="space-y-1">
            {todaySessions.slice(-6).reverse().map((s) => {
              const subj = db.subjects.find((x) => x.id === s.subjectId);
              return (
                <div key={s.id} className="flex items-center gap-2 rounded-[10px] bg-s1 px-2 py-1.5 text-[12px]">
                  <Icon name={s.kind === 'focus' ? 'Timer' : 'Coffee'} size={12} className="text-muted" />
                  <span className="num text-[11px] text-faint">{format(new Date(s.startedAt), 'h:mm a')}</span>
                  <span className="flex-1 truncate">{subj?.name ?? s.label ?? 'Focus'}</span>
                  {s.rating && <span className="text-[10.5px] text-faint">{RATINGS[s.rating - 1]?.label}</span>}
                  <span className="num text-[11px]" style={{ color: subj?.color }}>{s.actualMin}m</span>
                </div>
              );
            })}
            {!todaySessions.length && (
              <>
                <div className="flex items-center justify-between gap-2 rounded-[10px] bg-s1 px-2.5 py-2">
                  <span className="flex items-center gap-1.5 text-[11.5px] text-muted" data-label="meta">
                    <Icon name="History" size={12} /> Nothing logged today
                  </span>
                  <Btn size="sm" variant="primary" icon="Play" onClick={() => startFocus({ todoId: attachTask || undefined, subjectId: subject?.id })}>
                    Start a block
                  </Btn>
                </div>
                {recent.length > 0 && (
                  <>
                    <div className="mt-2 px-0.5 text-[10px] uppercase tracking-[0.08em] text-faint" data-label="meta">Most recent</div>
                    {recent.map((s) => {
                      const sub = db.subjects.find((x) => x.id === s.subjectId);
                      return (
                        <div key={s.id} className="flex items-center gap-2 rounded-[10px] px-2 py-1.5 text-[12px] hover:bg-s1">
                          <Icon name="Timer" size={12} className="text-faint" />
                          <span className="text-[11px] text-faint">{format(new Date(s.startedAt), 'EEE h:mm a')}</span>
                          <span className="flex-1 truncate">{sub?.name ?? s.label ?? 'Focus'}</span>
                          <span className="num text-[11px]" style={{ color: sub?.color }}>{s.actualMin}m</span>
                        </div>
                      );
                    })}
                  </>
                )}
              </>
            )}
          </div>
        </Panel>

        <Panel className="p-3">
          <SectionHead title="Subject load" subtitle="Focus minutes by subject this month" />
          <div className="space-y-1.5">
            {db.subjects.map((s) => {
              const mins = db.focusSessions.filter((x) => x.subjectId === s.id).reduce((a, b) => a + b.actualMin, 0);
              const grade = computeSubjectGrade(s, db.marks);
              return (
                <div key={s.id} className="flex items-center gap-2">
                  <Icon name={s.icon} size={13} style={{ color: s.color }} />
                  <span className="w-32 truncate text-[12px]">{s.name}</span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-s2">
                    <div className="h-full rounded-full" style={{ width: `${Math.min(100, (mins / 600) * 100)}%`, background: s.color }} />
                  </div>
                  <span className="num w-12 text-right text-[10.5px] text-faint">{minsToHM(mins)}</span>
                  <span className="num w-10 text-right text-[10.5px]" style={{ color: s.color }}>{grade.pct?.toFixed(0) ?? '—'}%</span>
                </div>
              );
            })}
          </div>
        </Panel>
      </div>

      <Modal open={promptOpen} onClose={() => setPromptOpen(false)} title="How did that feel?"
        subtitle="Rate the block, note distractions, then log it to your study time"
        footer={<>
          <Btn variant="ghost" onClick={() => { setPromptOpen(false); finishPhase(); }}>Skip rating</Btn>
          <Btn variant="primary" icon="Check" onClick={() => { finishPhase({ rating, note }); setPromptOpen(false); setNote(''); setRating(undefined); }}>Log session</Btn>
        </>}>
        <div className="space-y-3">
          <div>
            <div className="label mb-1.5">Focus rating</div>
            <div className="flex gap-1.5">
              {RATINGS.map((r) => (
                <button key={r.value} onClick={() => setRating(r.value)}
                  className="focusable flex flex-1 flex-col items-center gap-1 rounded-[12px] py-2.5"
                  style={{ background: rating === r.value ? 'var(--accent-soft)' : 'var(--surface-2)', color: rating === r.value ? 'var(--accent)' : 'var(--text-muted)' }}>
                  <Icon name={r.icon} size={17} />
                  <span className="text-[10px]">{r.label}</span>
                </button>
              ))}
            </div>
          </div>
          <Field label={`Distractions — ${f?.distractions ?? 0}`}>
            <div className="flex gap-1.5">
              <Btn size="sm" variant="soft" icon="Minus" onClick={() => patchFocus({ distractions: Math.max(0, (f?.distractions ?? 0) - 1) })} />
              <Btn size="sm" variant="soft" icon="Plus" onClick={bumpDistraction} />
            </div>
          </Field>
          <Field label="Note">
            <TextArea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What worked, what pulled you away" />
          </Field>
        </div>
      </Modal>
    </div>
  );
}

/* Same names and minutes the old Timers tab shipped with, so a muscle memory
   for "tea means three minutes" survives the move. */
const QUICK_STARTS = [
  { label: 'Tea', min: 3, icon: 'Coffee' },
  { label: 'Laundry', min: 45, icon: 'Shirt' },
  { label: 'Stretch', min: 5, icon: 'Activity' },
  { label: 'Presentation', min: 10, icon: 'Presentation' },
  { label: 'Power nap', min: 20, icon: 'Moon' },
  { label: 'Oven', min: 25, icon: 'Flame' },
];

/**
 * Timers, in the Focus page.
 *
 * A countdown and a pomodoro are the same intention, so they share a page: the
 * sidebar row that used to separate them only asked the user to choose before
 * they knew the difference. Everything a name-and-minutes timer needs is here —
 * type the minutes, start it, see it tick, pause it, log it — and the
 * specialist views (routines, tracker, timesheet) stay one link away.
 */
function FocusTimers() {
  const db = useFlow((s) => s.db);
  const flow = useFlow.getState();
  const navigate = useNavigate();
  const now = useClock();
  const [mins, setMins] = useState('15');
  const [label, setLabel] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const open = db.timers.filter((t) => !t.finished);
  const runningCount = open.filter((t) => t.running).length;
  const recent = Array.from(new Map(db.timers.filter((t) => t.finished).map((t) => [t.label, t])).values()).slice(0, 6);

  const startCountdown = (m: number) => {
    const value = Math.max(1, Math.min(600, Math.round(m)));
    flow.startTimer({
      kind: 'countdown',
      label: label.trim() || `${value} minute timer`,
      plannedMin: value,
      endsAt: new Date(Date.now() + value * 60000).toISOString(),
    });
    setLabel('');
  };

  const startStopwatch = () => {
    flow.startTimer({ kind: 'stopwatch', label: label.trim() || 'Stopwatch', plannedMin: 0 });
    setLabel('');
  };

  const left = (t: (typeof open)[number]) => {
    if (t.kind === 'stopwatch') {
      return t.accumulatedMs + (t.running && t.startedAt ? now - new Date(t.startedAt).getTime() : 0);
    }
    const end = t.endsAt ? new Date(t.endsAt).getTime() : now;
    return Math.max(0, end - now);
  };

  return (
    <div className="grid gap-3 lg:grid-cols-[1fr_320px]">
      <Panel className="p-3.5">
        <SectionHead
          title="Timers"
          subtitle={runningCount ? `${runningCount} running` : 'A countdown, a stopwatch, or the pomodoro above'}
          right={<Btn size="sm" variant="ghost" iconRight="ArrowRight" onClick={() => navigate('/timers')}>Routines, tracker, timesheet</Btn>}
        />

        <div className="flex flex-wrap items-end gap-2">
          <Field label="Minutes" className="w-[92px]">
            <TextInput
              ref={inputRef}
              type="number"
              min={1}
              max={600}
              value={mins}
              onChange={(e) => setMins(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') startCountdown(Number(mins)); }}
            />
          </Field>
          <Field label="Label (optional)" className="min-w-[160px] flex-1">
            <TextInput value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Reading, tea, laundry" />
          </Field>
          <Btn variant="primary" icon="Play" onClick={() => startCountdown(Number(mins))}>Start countdown</Btn>
          <Btn variant="soft" icon="Watch" onClick={startStopwatch}>Stopwatch</Btn>
        </div>

        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {[5, 10, 15, 25, 45, 60].map((m) => (
            <button key={m} onClick={() => startCountdown(m)}
              className="focusable chip num hover:bg-s3"
              data-tip={`Start a ${m} minute timer`}>{m} min</button>
          ))}
        </div>

        <div className="mt-3 space-y-1.5">
          {open.map((t) => {
            const ms = left(t);
            const pct = t.kind === 'stopwatch'
              ? ((ms / 1000) % 60) / 60 * 100
              : Math.min(100, Math.max(0, (1 - ms / Math.max(1, t.plannedMin * 60000)) * 100));
            return (
              <div key={t.id} className="flex items-center gap-2.5 rounded-[12px] bg-s1 px-2.5 py-2">
                <ProgressRing value={pct} size={36} stroke={4} pace={t.running ? 1.05 : 0.35}
                  easing={t.running ? 'linear' : 'easeOut'}
                  color={t.kind === 'stopwatch' ? 'var(--success)' : 'var(--accent)'}>
                  <Icon name={t.running ? 'Activity' : 'Pause'} size={11} className={t.running ? 'text-accent' : 'text-muted'} />
                </ProgressRing>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[12.5px]">{t.label}</div>
                  <div className="num text-[10.5px] text-faint">
                    {t.kind === 'stopwatch' ? `${t.laps.length} laps` : `${t.plannedMin} min`}
                  </div>
                </div>
                <span className="num text-[15px] font-semibold tabular-nums" style={{ color: t.running ? 'var(--text)' : 'var(--text-muted)' }}>
                  {minsToClock(ms / 60000)}
                </span>
                {t.running
                  ? <Btn size="sm" variant="soft" icon="Pause" onClick={() => flow.pauseTimer(t.id)}>Pause</Btn>
                  : <Btn size="sm" variant="soft" icon="Play" onClick={() => flow.resumeTimer(t.id)}>Resume</Btn>}
                {t.kind === 'stopwatch' && <IconBtn icon="Flag" label="Lap" onClick={() => flow.addLap(t.id)} />}
                <Btn size="sm" variant="tonal" icon="Check" onClick={() => { flow.finishTimer(t.id); }}>Log</Btn>
                <IconBtn icon="Trash2" label="Remove timer" onClick={() => flow.removeTimer(t.id)} />
              </div>
            );
          })}
          {!open.length && (
            <button onClick={() => inputRef.current?.focus()}
              className="focusable flex w-full items-center gap-2 rounded-[12px] px-2.5 py-2 text-left text-[11.5px] text-faint hover:bg-s1">
              <Icon name="Hourglass" size={13} />
              Nothing running — type minutes and start one, or pick a preset above.
            </button>
          )}
        </div>
      </Panel>

      <Panel className="self-start p-3.5">
        <SectionHead
          title={recent.length ? 'Run it again' : 'Quick starts'}
          subtitle={recent.length ? 'The timers you finished most recently' : 'The usual suspects, one click each'}
        />
        <div className="space-y-1">
          {recent.map((t) => (
            <button key={t.id} onClick={() => startCountdown(t.plannedMin || 5)}
              className="focusable flex w-full items-center gap-2 rounded-[10px] px-2 py-1.5 text-left text-[12px] hover:bg-s1">
              <Icon name="RotateCcw" size={12} className="text-faint" />
              <span className="flex-1 truncate">{t.label}</span>
              <span className="num text-[10.5px] text-faint">{t.plannedMin}m</span>
            </button>
          ))}
          {!recent.length && QUICK_STARTS.map((q) => (
            <button key={q.label} onClick={() => startCountdown(q.min)}
              className="focusable flex w-full items-center gap-2 rounded-[10px] px-2 py-1.5 text-left text-[12px] hover:bg-s1">
              <Icon name={q.icon} size={12} className="text-faint" />
              <span className="flex-1 truncate">{q.label}</span>
              <span className="num text-[10.5px] text-faint">{q.min}m</span>
            </button>
          ))}
        </div>
      </Panel>
    </div>
  );
}
