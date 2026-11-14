import { useEffect, useMemo, useRef, useState } from 'react';
import { useFlow } from '../store';
import { Backdrop } from './Backdrop';
import { ColorPicker, Icon, Panel, SectionHead, Select, Slider, TextInput, Toggle } from './ui';
import {
  EFFECTS, LIVE_EFFECTS, controlsByGroup, defaultParams, getEffect, resolveParams,
  type Control, type ControlValue, type EffectId, type EffectParams,
} from '../lib/effects';
import { cn } from '../lib/utils';

/**
 * Settings → Appearance → Backdrop.
 *
 * The preview runs the real component against the same values that get saved,
 * so what you see here is what the app will paint. Every control below comes
 * from the registry in `lib/effects` — the effect components' own documented
 * props, one control each — which means the panel can never drift from what the
 * shader actually accepts.
 */
export function BackdropPanel() {
  const backdrop = useFlow((s) => s.db.settings.backdrop);
  const reduceMotion = useFlow((s) => s.db.settings.behavior.reduceMotion);
  const updateSettings = useFlow((s) => s.updateSettings);
  const active = getEffect(backdrop.effect);

  /* Drag a slider and this fires on every frame; the database is written 140 ms
     after the hand stops. The local copy is what the preview renders, so the
     effect still tracks the thumb while the write is pending. */
  const stored = useMemo(
    () => resolveParams(active.id, backdrop.params[active.id] as Record<string, unknown> | undefined),
    [active.id, backdrop.params],
  );
  const [draft, setDraft] = useState<EffectParams>(stored);
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => { setDraft(stored); }, [stored]);
  useEffect(() => () => { if (pending.current) clearTimeout(pending.current); }, []);

  const commit = (next: EffectParams) => {
    setDraft(next);
    if (pending.current) clearTimeout(pending.current);
    pending.current = setTimeout(() => {
      updateSettings((s) => ({
        ...s,
        backdrop: { ...s.backdrop, params: { ...s.backdrop.params, [active.id]: next as Record<string, unknown> } },
      }));
    }, 140);
  };

  const setValue = (key: string, value: ControlValue) => commit({ ...draft, [key]: value });

  const patch = (next: Partial<typeof backdrop>) =>
    updateSettings((s) => ({ ...s, backdrop: { ...s.backdrop, ...next } }));

  const accent = useMemo(() => {
    if (typeof window === 'undefined') return '#7c8cff';
    return getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#7c8cff';
  }, [backdrop.effect]);

  const groups = controlsByGroup(active.id);
  const groupsInUse = groups.length;

  return (
    <Panel className="p-4">
      <SectionHead
        title="Backdrop"
        subtitle="Atmosphere behind the interface. Off until you pick one."
        right={
          <span className="chip flex items-center gap-1">
            <Icon name="Sparkles" size={10} />
            React Bits · {active.cost}
          </span>
        }
      />

      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
        {/* ---------------------------------------------------- preview */}
        <div className="lg:sticky lg:top-2">
          <div
            className="relative h-[240px] overflow-clip rounded-[12px]"
            style={{ background: 'var(--surface-2)', boxShadow: 'inset 0 0 0 1px color-mix(in srgb, var(--text-faint) 10%, transparent)' }}
          >
            {active.id !== 'none' ? (
              <Backdrop effect={active.id} intensity={backdrop.intensity} params={draft} preview />
            ) : (
              <div className="absolute inset-0 flex items-center justify-center text-[12px] text-faint">
                Nothing behind the glass
              </div>
            )}
            <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-[color-mix(in_srgb,var(--surface)_78%,transparent)] px-3 py-1.5 text-[11px] text-muted backdrop-blur">
              <span>{active.name}</span>
              <span className="num">{groupsInUse ? `${active.controls.length} settings` : 'no settings'}</span>
            </div>
          </div>

          <div className="mt-2 space-y-2.5">
            <div>
              <span className="mb-1 flex items-baseline justify-between text-[11.5px] text-muted">
                Layer strength <span className="num text-faint">{Math.round(backdrop.intensity * 100)}%</span>
              </span>
              <Slider value={backdrop.intensity} min={0} max={1} step={0.01} label="Backdrop intensity"
                onChange={(v) => patch({ intensity: v })} />
              <p className="mt-1 text-[11px] text-faint">
                Fades the whole layer and lets more of it through the panels. Each effect also has its own brightness.
              </p>
            </div>
            <div className="rounded-[10px] bg-s1 px-2.5 py-1.5">
              <Toggle label="Also in the immersive timer" checked={backdrop.inFullscreen}
                onChange={(v) => patch({ inFullscreen: v })} />
              <p className="pt-1 text-[11px] text-faint">
                These are full-screen shaders. If the machine cannot hold 24 fps the layer drops to half resolution, and then
                turns itself off rather than slowing the app down.
              </p>
              {reduceMotion && (
                <p className="pt-1 text-[11px] text-warning">
                  Reduced motion is on in Behavior, so the effect renders a still frame.
                </p>
              )}
            </div>
          </div>
        </div>

        {/* ---------------------------------------------------- controls */}
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-1.5">
            {EFFECTS.map((e) => (
              <button
                key={e.id}
                onClick={() => patch({ effect: e.id })}
                data-tip={e.id === 'none' ? e.blurb : `${e.name} — React Bits · ${e.blurb}`}
                className={cn(
                  'focusable flex flex-col items-start gap-0.5 rounded-[10px] px-2.5 py-2 text-left text-[11.5px]',
                  backdrop.effect === e.id ? 'text-ink' : 'text-muted hover:text-ink',
                )}
                style={{ background: backdrop.effect === e.id ? 'var(--accent-soft)' : 'var(--surface-2)' }}
              >
                <span className="flex w-full items-center gap-1">
                  <Icon name={e.icon} size={12} className="shrink-0" />
                  <span data-label="minor">{e.name}</span>
                  {backdrop.effect === e.id && <Icon name="Check" size={10} className="ml-auto text-accent" />}
                </span>
                <span className="text-[10px] text-faint">
                  {e.id === 'none' ? 'off' : `${e.controls.length} settings`}
                </span>
              </button>
            ))}
          </div>

          <p className="min-h-[16px] text-[11.5px] text-faint">{active.blurb}</p>

          {active.id !== 'none' && (
            <>
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-faint">
                  Effects by <a className="text-muted underline decoration-dotted" href="https://reactbits.dev" target="_blank" rel="noreferrer">React Bits</a>, used unmodified.
                </span>
                <button
                  onClick={() => { commit(defaultParams(active.id)); }}
                  className="focusable ml-auto flex items-center gap-1 rounded-[8px] bg-s2 px-2 py-1 text-[11px] text-muted hover:bg-s3 hover:text-ink"
                  data-tip={`Restore ${active.name} to its published defaults`}
                >
                  <Icon name="RotateCcw" size={11} /> Reset
                </button>
              </div>

              <div className="space-y-1.5">
                {groups.map(({ group, controls }) => (
                  <ControlGroup
                    key={group}
                    group={group}
                    controls={controls}
                    params={draft}
                    onChange={setValue}
                    accent={accent}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </Panel>
  );
}

/* ------------------------------------------------------------------ */

function ControlGroup({ group, controls, params, onChange, accent }: {
  group: string;
  controls: Control[];
  params: EffectParams;
  onChange: (key: string, value: ControlValue) => void;
  accent: string;
}) {
  const [open, setOpen] = useState(group === 'Look');
  return (
    <div className="overflow-hidden rounded-[11px]" style={{ background: 'var(--surface-2)' }}>
      <button
        onClick={() => setOpen((v) => !v)}
        className="focusable flex w-full items-center gap-2 px-3 py-2 text-left text-[12px] text-muted hover:text-ink"
      >
        <Icon name={open ? 'ChevronDown' : 'ChevronRight'} size={12} className="shrink-0 text-faint" />
        <span className="flex-1" data-label="minor">{group}</span>
        <span className="num text-[10.5px] text-faint">{controls.length}</span>
      </button>
      {open && (
        <div className="space-y-2 px-3 pb-2.5">
          {controls.map((control) => (
            <ControlRow key={control.key} control={control} value={params[control.key]} onChange={(v) => onChange(control.key, v)} accent={accent} />
          ))}
        </div>
      )}
    </div>
  );
}

function ControlRow({ control, value, onChange, accent }: {
  control: Control;
  value: ControlValue;
  onChange: (v: ControlValue) => void;
  accent: string;
}) {
  const [openPicker, setOpenPicker] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);

  if (control.kind === 'slider') {
    const n = typeof value === 'number' ? value : control.default;
    const shown = Number.isInteger(control.step) ? String(Math.round(n)) : n.toFixed(control.step < 0.01 ? 4 : 2);
    return (
      <div>
        <span className="mb-0.5 flex items-baseline justify-between gap-2 text-[11.5px] text-muted">
          <span data-label="minor">{control.label}</span>
          <span className="num shrink-0 text-faint">{shown}{control.unit ?? ''}</span>
        </span>
        <Slider value={n} min={control.min} max={control.max} step={control.step} label={control.label} onChange={onChange} />
        <p className="mt-1 text-[10.5px] leading-snug text-faint">{control.hint}</p>
      </div>
    );
  }

  if (control.kind === 'toggle') {
    return <Toggle label={control.label} description={control.hint} checked={value === true} onChange={onChange} />;
  }

  if (control.kind === 'select') {
    return (
      <div>
        <span className="mb-1 block text-[11.5px] text-muted" data-label="minor">{control.label}</span>
        <Select
          value={typeof value === 'string' ? value : control.default}
          onChange={onChange}
          options={control.options}
        />
        <p className="mt-1 text-[10.5px] leading-snug text-faint">{control.hint}</p>
      </div>
    );
  }

  if (control.kind === 'color') {
    const current = typeof value === 'string' ? value : control.default;
    const transparent = current === 'transparent';
    return (
      <div>
        <span className="mb-1 flex items-center gap-2 text-[11.5px] text-muted">
          <span className="flex-1" data-label="minor">{control.label}</span>
          {control.primary && (
            <button
              onClick={() => onChange(accent)}
              className="focusable flex items-center gap-1 rounded-[7px] px-1.5 py-0.5 text-[10px] text-faint hover:text-ink"
              data-tip="Copy the app accent colour"
            >
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: accent }} /> accent
            </button>
          )}
          <button
            onClick={() => setOpenPicker((v) => !v)}
            data-tip={`${control.label} — ${current}`}
            className="focusable h-5 w-9 shrink-0 rounded-[6px]"
            style={{
              background: transparent ? 'repeating-conic-gradient(var(--surface-3) 0% 25%, var(--surface-1) 0% 50%) 0 0 / 8px 8px' : current,
              boxShadow: 'inset 0 0 0 1px color-mix(in srgb, var(--text-faint) 22%, transparent)',
            }}
          />
          {control.transparent && (
            <button
              onClick={() => onChange(transparent ? control.default : 'transparent')}
              className={cn('focusable rounded-[7px] px-1.5 py-0.5 text-[10px]', transparent ? 'text-accent' : 'text-faint hover:text-ink')}
              data-tip="Let the page show through instead of painting a colour"
            >
              none
            </button>
          )}
        </span>
        {openPicker && !transparent && (
          <div className="mb-1.5 rounded-[10px] bg-s1 p-2">
            <ColorPicker value={current} onChange={onChange} label={control.label} />
          </div>
        )}
        <p className="text-[10.5px] leading-snug text-faint">{control.hint}</p>
      </div>
    );
  }

  /* colors */
  const list = Array.isArray(value) ? value : control.default;
  const setAt = (i: number, v: string) => onChange(list.map((c, j) => (j === i ? v : c)));
  const remove = (i: number) => { setEditing(null); onChange(list.filter((_, j) => j !== i)); };
  return (
    <div>
      <span className="mb-1 flex items-center gap-1.5 text-[11.5px] text-muted">
        <span className="flex-1" data-label="minor">{control.label}</span>
        <span className="num text-[10.5px] text-faint">{list.length}/{control.max}</span>
        {list.length < control.max && (
          <button
            onClick={() => { onChange([...list, control.default[list.length % control.default.length] ?? accent]); setEditing(list.length); }}
            className="focusable flex h-5 items-center gap-0.5 rounded-[6px] bg-s2 px-1.5 text-[10.5px] text-muted hover:bg-s3 hover:text-ink"
            data-tip="Add a colour"
          >
            <Icon name="Plus" size={10} />
          </button>
        )}
      </span>

      <div className="flex flex-wrap items-center gap-1.5">
        {list.map((c, i) => (
          <span key={`${control.key}-${i}`} className="flex items-center gap-1 rounded-[8px] bg-s2 py-0.5 pl-0.5 pr-1">
            <button
              onClick={() => setEditing(editing === i ? null : i)}
              data-tip={`Edit colour ${i + 1} — ${c}`}
              className="focusable block h-5 w-6 rounded-[6px]"
              style={{
                background: c,
                boxShadow: editing === i
                  ? `0 0 0 1.5px var(--surface), 0 0 0 2.5px ${c}`
                  : 'inset 0 0 0 1px color-mix(in srgb, var(--text-faint) 22%, transparent)',
              }}
            />
            <TextInput
              value={c}
              spellCheck={false}
              onChange={(e) => setAt(i, e.target.value)}
              className="num h-5 w-[62px] px-1 text-[10px] uppercase"
              aria-label={`${control.label} ${i + 1} hex`}
            />
            {list.length > 2 && (
              <button onClick={() => remove(i)} className="focusable text-faint hover:text-danger" data-tip="Remove">
                <Icon name="X" size={9} />
              </button>
            )}
          </span>
        ))}
      </div>

      {editing != null && list[editing] && (
        <div className="mt-1.5 rounded-[10px] bg-s1 p-2">
          <ColorPicker value={list[editing]} onChange={(v) => setAt(editing, v)} label={`${control.label} ${editing + 1}`} />
        </div>
      )}

      <p className="mt-1 text-[10.5px] leading-snug text-faint">{control.hint}</p>
    </div>
  );
}
