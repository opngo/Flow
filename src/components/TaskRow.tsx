import { useEffect, useRef, useState } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { useNavigate } from 'react-router-dom';
import { CSS } from '@dnd-kit/utilities';
import { useFlow } from '../store';
import { Chip, Icon, IconBtn, MenuBtn } from './ui';
import { RichTip } from './Tooltip';
import { openContextMenu } from './ContextMenu';
import { format } from 'date-fns';
import { PriorityFlag } from './TodoDialog';
import { dueState, dueTint, fmtTime, minsToHM, relDay, cn } from '../lib/utils';
import type { Todo } from '../lib/types';

export function TaskCheckbox({ done, priority, onClick, pop }: { done: boolean; priority: number; onClick: () => void; pop?: boolean }) {
  return (
    <button
      onClick={onClick}
      aria-label={done ? 'Mark incomplete' : 'Complete task'}
      className={cn('focusable mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[6px] transition-colors duration-200', pop && 'check-pop')}
      style={{
        // No drawn border: an unticked box is a soft tint that carries the
        // priority colour, a ticked one is a solid fill — green when the tick
        // is the reward for finishing something just now, accent otherwise.
        background: done
          ? (pop ? 'var(--success)' : 'var(--accent)')
          : `color-mix(in srgb, ${priority >= 3 ? 'var(--danger)' : priority === 2 ? 'var(--warning)' : 'var(--text-faint)'} ${priority > 0 ? 20 : 12}%, transparent)`,
      }}
    >
      {done && <Icon name="Check" size={11} className={cn('text-white', pop && 'tick-in')} strokeWidth={3} />}
    </button>
  );
}

export function TaskRow({ todo, onEdit, selected, onSelect, compact, showMeta = true, draggable }: {
  todo: Todo; onEdit: (t: Todo) => void; selected?: boolean; onSelect?: () => void; compact?: boolean; showMeta?: boolean; draggable?: boolean;
}) {
  const db = useFlow((s) => s.db);
  const toggleTodo = useFlow((s) => s.toggleTodo);
  const snoozeTodo = useFlow((s) => s.snoozeTodo);
  const duplicateTodo = useFlow((s) => s.duplicateTodo);
  const updateTodo = useFlow((s) => s.updateTodo);
  const deleteTodo = useFlow((s) => s.deleteTodo);
  const startFocus = useFlow((s) => s.startFocus);
  const navigate = useNavigate();

  const cat = db.categories.find((c) => c.id === todo.categoryId);
  const subject = db.subjects.find((s) => s.id === todo.subjectId);
  const project = db.projects.find((p) => p.id === todo.projectId);
  const done = todo.status === 'done';
  /* Finishing a task is a moment, not a state flip: the row turns green, a line
     draws through the title, and then the row itself leaves. The store is only
     written at the end of that, so the list cannot pull the row out from under
     the animation. */
  const [finishing, setFinishing] = useState(false);
  const finishTimer = useRef<number | null>(null);
  useEffect(() => () => { if (finishTimer.current) window.clearTimeout(finishTimer.current); }, []);

  const complete = () => {
    if (done) { toggleTodo(todo.id); return; }
    if (finishing) return;
    /* With motion turned down there is nothing to watch, so there is nothing to
       wait for: the delay would only put a pause between the click and the
       result. */
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { toggleTodo(todo.id); return; }
    setFinishing(true);
    finishTimer.current = window.setTimeout(() => {
      toggleTodo(todo.id);
      setFinishing(false);
    }, 760);
  };
  const state = done ? 'none' : dueState(todo.dueAt);
  const st = sortable(todo.id, draggable);

  const body = (
    <div
      data-task-id={todo.id}
      data-done={done || finishing ? 'true' : 'false'}
      className={cn(
        'group flex items-start gap-2.5 rounded-[12px] px-2.5 transition-colors',
        compact ? 'py-1.5' : 'py-2',
        selected ? 'bg-accentsoft' : 'row-hover',
        finishing && 'task-finishing',
      )}
      onClick={(e) => { if (e.metaKey || e.ctrlKey) { onSelect?.(); } }}
      onContextMenu={(e) => openContextMenu(e, [
        { label: done ? 'Mark as open' : 'Mark as done', icon: done ? 'RotateCcw' : 'Check', onClick: () => toggleTodo(todo.id) },
        { label: 'Open details', icon: 'PenLine', onClick: () => onEdit(todo) },
        { label: todo.startAt ? 'Clear start time' : 'Start now', icon: 'Play', onClick: () => updateTodo(todo.id, { startAt: todo.startAt ? undefined : new Date().toISOString() }) },
        { label: 'Focus on this', icon: 'Timer', onClick: () => { startFocus({ todoId: todo.id }); navigate('/focus'); } },
        { label: 'Snooze to tomorrow', icon: 'AlarmClock', onClick: () => snoozeTodo(todo.id, 1440) },
        { label: 'Duplicate', icon: 'Copy', onClick: () => duplicateTodo(todo.id) },
        { label: 'Delete', icon: 'Trash2', danger: true, separator: true, onClick: () => deleteTodo(todo.id) },
      ], todo.title)}
    >
      <TaskCheckbox done={done || finishing} priority={todo.priority} onClick={complete} pop={finishing} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => onEdit(todo)}
            className={cn(
              'focusable relative truncate text-left text-[13.5px] transition-colors duration-300',
              done ? 'text-faint' : 'text-ink',
              (done || finishing) && 'task-titledone',
            )}
          >
            {todo.title}
            {/* The strike is its own element so it can be drawn across instead
                of switching on: a `line-through` survives the fade and cannot
                be timed. */}
            {(done || finishing) && (
              <span
                aria-hidden
                className={cn('task-strike', !finishing && 'is-static', finishing && 'is-drawing')}
              />
            )}
          </button>
          {todo.rrule && <Icon name="Repeat" size={11} className="shrink-0 text-faint" />}
          {todo.checklist.length > 0 && (
            <span className="num shrink-0 text-[11px] text-faint">{todo.checklist.filter((c) => c.done).length}/{todo.checklist.length}</span>
          )}
        </div>
        {showMeta && (cat || subject || project || todo.status === 'blocked' || todo.status === 'doing' || todo.loggedMin > 0 || todo.estimateMin) && (
          <div className="mt-1 flex flex-wrap items-center gap-1.5" data-label="meta">
            {cat && <Chip icon={cat.icon} color={cat.color}>{cat.name}</Chip>}
            {subject && <Chip icon={subject.icon} color={subject.color}>{subject.name}</Chip>}
            {project && <Chip icon={project.icon} color={project.color}>{project.name}</Chip>}
            {todo.status === 'blocked' && <Chip icon="Hourglass" color="var(--warning)">Blocked</Chip>}
            {todo.status === 'doing' && <Chip icon="Play" color="var(--accent)">Doing</Chip>}
            {todo.loggedMin > 0 && <Chip icon="Clock">{minsToHM(todo.loggedMin)}</Chip>}
            {todo.estimateMin && todo.loggedMin === 0 ? <Chip icon="Hourglass">{todo.estimateMin}m</Chip> : null}
          </div>
        )}
        {showMeta && todo.tags.length > 0 && (
          <div className="mt-1 flex flex-wrap items-center gap-1" data-label="meta">
            {todo.tags.map((t) => (
              <span key={t} className="rounded-[6px] px-1.5 py-0.5 text-[10.5px] text-faint"
                style={{ background: 'color-mix(in srgb, var(--surface-3) 60%, transparent)' }}>#{t}</span>
            ))}
          </div>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        {todo.dueAt && (
          <span className={cn('num whitespace-nowrap text-[11.5px]', dueTint[state])}>
            {relDay(todo.dueAt)} {fmtTime(todo.dueAt)}
          </span>
        )}
        {todo.priority > 0 && <PriorityFlag priority={todo.priority} />}
        <div className="opacity-0 transition-opacity group-hover:opacity-100">
          <MenuBtn
            trigger={<IconBtn icon="MoreHorizontal" label="Task actions" />}
            items={[
              { label: 'Edit task', icon: 'Edit3', onClick: () => onEdit(todo) },
              { label: 'Start focus on this', icon: 'Timer', onClick: () => { startFocus({ todoId: todo.id, subjectId: todo.subjectId, categoryId: todo.categoryId }); navigate('/focus'); } },
              { label: 'Snooze 1 hour', icon: 'AlarmClock', onClick: () => snoozeTodo(todo.id, 60) },
              { label: 'Snooze to tomorrow', icon: 'CalendarDays', onClick: () => snoozeTodo(todo.id, 1440) },
              { label: 'Mark as doing', icon: 'Play', onClick: () => updateTodo(todo.id, { status: 'doing' }) },
              { label: 'Blocked / waiting', icon: 'Hourglass', onClick: () => updateTodo(todo.id, { status: 'blocked' }) },
              { label: 'Duplicate', icon: 'Copy', onClick: () => duplicateTodo(todo.id) },
              { label: 'Archive', icon: 'Archive', onClick: () => updateTodo(todo.id, { status: 'archived' }), separator: true },
              { label: 'Delete', icon: 'Trash2', onClick: () => deleteTodo(todo.id), danger: true },
            ]}
          />
        </div>
      </div>
    </div>
  );

  const card = (
    <TodoHoverCard
      todo={todo}
      category={cat?.name}
      categoryColor={cat?.color}
      subject={subject?.name}
      subjectColor={subject?.color}
      project={project?.name}
    />
  );

  const wrapped = <RichTip content={card}>{body}</RichTip>;

  if (draggable) {
    return (
      <div ref={st.setNodeRef} style={st.style} {...st.attributes} {...st.listeners} className="touch-none">
        {wrapped}
      </div>
    );
  }
  return wrapped;
}

/** Everything the row cannot show at rest: dates, links, estimates, notes. */
function TodoHoverCard({
  todo, category, categoryColor, subject, subjectColor, project,
}: {
  todo: Todo; category?: string; categoryColor?: string; subject?: string; subjectColor?: string; project?: string;
}) {
  const line = (label: string, value: React.ReactNode, color?: string) => (
    <div className="flex items-baseline justify-between gap-3 py-[5px]">
      <span className="shrink-0 text-[10.5px] uppercase tracking-[0.06em] text-faint">{label}</span>
      <span className="min-w-0 truncate text-right" style={color ? { color } : undefined}>{value}</span>
    </div>
  );
  const done = todo.checklist.filter((c) => c.done).length;
  const rows = [
    category && line('Category', category, categoryColor),
    subject && line('Subject', subject, subjectColor),
    project && line('Project', project),
    line('Created', format(new Date(todo.createdAt), 'd MMM yyyy')),
    todo.dueAt && line('Due', format(new Date(todo.dueAt), 'EEE d MMM, HH:mm')),
    todo.startAt && line('Starts', format(new Date(todo.startAt), 'EEE d MMM')),
    todo.estimateMin ? line('Estimate', `${todo.estimateMin} min`) : null,
    todo.loggedMin ? line('Logged', minsToHM(todo.loggedMin)) : null,
    todo.checklist.length ? line('Checklist', `${done} of ${todo.checklist.length}`) : null,
  ].filter(Boolean) as React.ReactNode[];

  return (
    <div className="px-0.5">
      <div className="text-[12.5px] font-medium leading-snug text-ink">{todo.title}</div>
      <div className="mt-2 flex flex-wrap gap-1">
        <Chip icon={todo.status === 'done' ? 'Check' : todo.status === 'doing' ? 'Play' : 'Circle'}>{todo.status}</Chip>
        {todo.priority > 0 && <Chip icon="Flag" color="var(--warning)">P{todo.priority}</Chip>}
        {todo.rrule && <Chip icon="Repeat">repeats</Chip>}
      </div>
      <div className="mt-2">
        {rows.map((row, i) => (
          <div key={i}>
            {/* Hairlines are shorter than the card and barely there: they hint at
                the split without drawing a box around the text. */}
            {i > 0 && (
              <div className="mx-auto h-px w-[92%]"
                style={{ background: 'color-mix(in srgb, var(--text-faint) 8%, transparent)' }} />
            )}
            {row}
          </div>
        ))}
      </div>
      {todo.tags.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1">
          {todo.tags.map((t) => (
            <span key={t} className="rounded-[6px] px-1.5 py-0.5 text-[10.5px] text-faint"
              style={{ background: 'color-mix(in srgb, var(--surface-3) 70%, transparent)' }}>#{t}</span>
          ))}
        </div>
      )}
      {todo.notes && (
        <p className="mt-2.5 line-clamp-3 text-[11px] leading-relaxed text-muted">{todo.notes}</p>
      )}
      <div className="mt-3 text-[10px] uppercase tracking-[0.08em] text-faint">
        {done ? 'Done' : 'Right-click the row for actions'}
      </div>
    </div>
  );
}

function sortable(id: string, enabled?: boolean) {
  // dnd-kit hooks must be called unconditionally, so always initialise
  const s = useSortable({ id, disabled: !enabled });
  return {
    setNodeRef: s.setNodeRef,
    attributes: s.attributes,
    listeners: s.listeners,
    style: { transform: CSS.Transform.toString(s.transform), transition: s.transition, opacity: s.isDragging ? 0.6 : 1 },
  };
}
