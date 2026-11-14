import { useEffect, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useFlow } from '../store';
import { useUI } from '../ui';
import { Icon, IconBtn, ProgressRing } from './ui';
import { minsToClock, cn } from '../lib/utils';
import { useClock } from '../hooks/useClock';
import { setMiniWindow, winAction } from '../lib/platform';

/**
 * Mini mode: the clock, and nothing else.
 *
 * It used to fill the window with a page about being small — a title, an
 * opacity slider, the studio button, a list of timers — which is exactly the
 * amount of interface the user entered mini mode to get away from. Now the
 * whole widget is one compact card: the digits, the ring around them, the
 * phase, the task it is running against, and four buttons. In the desktop build
 * the *window* shrinks to fit it (300x176, always on top, out of the taskbar),
 * so it can sit in a screen corner while the user works somewhere else.
 */
export function MiniMode() {
  const setMiniMode = useUI((s) => s.setMiniMode);
  const { focus, startFocus, pauseFocus, resumeFocus, finishPhase } = useFlow(useShallow((s) => ({
    focus: s.db.focus,
    startFocus: s.startFocus,
    pauseFocus: s.pauseFocus,
    resumeFocus: s.resumeFocus,
    finishPhase: s.finishPhase,
  })));
  const todos = useFlow(useShallow((s) => s.db.todos.filter((t) => t.status !== 'done')));
  const profiles = useFlow((s) => s.db.settings.timerProfiles);
  const pinnedSetting = useFlow((s) => s.db.settings.behavior.pinOnTop);
  const updateSettings = useFlow((s) => s.updateSettings);
  const [pinned, setPinned] = useState(pinnedSetting);
  const now = useClock();

  const profile = profiles.find((p) => p.id === focus?.profileId);
  const running = !!focus?.running;
  const remainingMs = focus?.running && focus.endsAt
    ? Math.max(0, new Date(focus.endsAt).getTime() - now)
    : focus?.remainingMs ?? (profile?.focus ?? 25) * 60000;
  const total = (focus?.phase === 'focus' ? profile?.focus ?? 25 : focus?.phase === 'short-break' ? profile?.shortBreak ?? 5 : profile?.longBreak ?? 15) ?? 25;
  const progress = Math.min(100, Math.max(0, 100 - (remainingMs / (total * 60000)) * 100));
  const currentTodo = todos.find((t) => t.id === focus?.todoId) ?? todos[0];
  const phase = focus?.phase?.replace('-', ' ') ?? 'ready';

  /* The window follows the mode, both ways: entering asks main to shrink, and
     leaving — by the button, the hotkey or the menu — has to put it back, which
     is why this cleanup runs on unmount rather than only in the handler. */
  useEffect(() => {
    setMiniWindow(true, pinned);
    return () => setMiniWindow(false, useFlow.getState().db.settings.behavior.pinOnTop);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const togglePin = () => {
    const next = !pinned;
    setPinned(next);
    updateSettings((s) => ({ ...s, behavior: { ...s.behavior, pinOnTop: next } }));
    winAction('pin', next);
    setMiniWindow(true, next);
  };

  return (
    <div className="flex h-full items-center justify-center" style={{ background: 'var(--surface)' }}>
      <div
        className="select-none rounded-[18px] px-4 py-3"
        style={{
          background: 'var(--surface-1)',
          boxShadow: '0 18px 40px -22px rgba(0,0,0,0.7), inset 0 0 0 1px color-mix(in srgb, var(--text) 6%, transparent)',
        }}
      >
        <div className="flex items-center gap-3">
          <ProgressRing value={progress} size={52} stroke={4.5} pace={running ? 1.05 : 0.3} easing={running ? 'linear' : 'easeOut'}>
            <Icon name={running ? 'Activity' : 'Timer'} size={14} className={running ? 'text-accent' : 'text-faint'} />
          </ProgressRing>
          <div className="min-w-0">
            <div className="num text-[27px] font-semibold leading-none tabular-nums" style={{ letterSpacing: '-0.02em' }}>
              {minsToClock(remainingMs / 60000)}
            </div>
            <div className="mt-1 flex items-center gap-1 text-[10.5px] capitalize" style={{ color: 'var(--text-faint)' }}>
              {running && <span className="live-dot text-accent" />}
              {phase}
              <span className="opacity-50">·</span>
              <span className="lowercase">{Math.round(progress)}%</span>
            </div>
          </div>
        </div>

        {currentTodo && (
          <div className="mt-2 max-w-[212px] truncate text-[11px]" style={{ color: 'var(--text-muted)' }} title={currentTodo.title}>
            {currentTodo.title}
          </div>
        )}

        <div className="mt-2.5 flex items-center gap-1">
          {running
            ? <IconBtn icon="Pause" label="Pause" active onClick={pauseFocus} />
            : <IconBtn icon="Play" label="Start" active onClick={() => (focus?.phase ? resumeFocus() : startFocus({ todoId: currentTodo?.id }))} />}
          <IconBtn icon="SkipForward" label="Finish phase" onClick={() => finishPhase()} />
          <IconBtn icon={pinned ? 'Pin' : 'PinOff'} label={pinned ? 'Always on top: on' : 'Always on top: off'} active={pinned} onClick={togglePin} />
          <div className="flex-1" />
          <IconBtn icon="Minimize2" label="Back to the window" onClick={() => setMiniMode(false)} />
        </div>
      </div>
    </div>
  );
}

/** Kept for the empty-state copy on the Focus page: mini mode is reachable from
 *  the title bar and from the hotkey, and the page says so once. */
export function miniModeHint() {
  return cn('inline-flex items-center gap-1 text-[11px]', 'text-faint');
}
