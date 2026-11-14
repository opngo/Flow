import { Suspense, createElement, lazy, useEffect, useMemo, useRef, useState, type LazyExoticComponent } from 'react';
import { useFlow } from '../store';
import { getEffect, resolveParams, type EffectId, type EffectParams } from '../lib/effects';
import { cn } from '../lib/utils';
/** The vendored components are untyped JavaScript; they all take a bag of
 *  documented props, which is exactly how they are driven from here. */
type EffectComponent = (props: Record<string, unknown>) => JSX.Element;
type EffectModule = { default: EffectComponent };

/**
 * Each effect is fetched on demand.
 *
 * The three of them are ~60 kB of shader source and setup between them, and the
 * majority of installs never turn a backdrop on. Loading them with the entry
 * chunk would put that weight in front of the first paint for a feature that is
 * off by default, so they live in their own chunks and arrive when an effect is
 * actually selected.
 */
const COMPONENTS: Record<string, LazyExoticComponent<EffectComponent>> = {
  'crt-warp': lazy(() => import('../vendor/reactbits/CRTWarp.jsx') as unknown as Promise<EffectModule>),
  dither: lazy(() => import('../vendor/reactbits/Dither.jsx') as unknown as Promise<EffectModule>),
  'web-threads': lazy(() => import('../vendor/reactbits/WebThreads.jsx') as unknown as Promise<EffectModule>),
};

/**
 * The backdrop layer.
 *
 * The effects themselves are David Haz's React Bits components — WebGL2 shaders,
 * vendored verbatim in `src/vendor/reactbits` — so this file is a mount point,
 * not a renderer. It decides three things and nothing else: which component,
 * what props, and whether the frame is allowed to move.
 */

export type BackdropProps = {
  effect: EffectId;
  /** 0..1 — how present the layer is, on top of the effect's own brightness. */
  intensity: number;
  /** Per-effect prop values, already merged with the registry defaults. */
  params?: EffectParams;
  /** Freeze (reduced motion, backgrounded window, settings preview). */
  paused?: boolean;
  /** Settings preview: the user asked to see *this* effect, in a box, once.
   *  The frame-budget guard is skipped so a machine that cannot run the effect
   *  behind the whole app can still judge it here — and so the preview is never
   *  an empty box that reads as a broken feature. */
  preview?: boolean;
  className?: string;
};

/** The effect components take a `paused`/`disableAnimation` prop of their own;
 *  this maps our one flag onto each of them. */
function pauseProps(id: EffectId, paused: boolean): Record<string, unknown> {
  if (id === 'dither') return { disableAnimation: paused };
  return { paused };
}

export function Backdrop({ effect, intensity, params, paused = false, preview = false, className }: BackdropProps) {
  const meta = getEffect(effect);
  const reduceMotion = useFlow((s) => s.db.settings.behavior.reduceMotion);
  const quality = useFrameBudget(meta.id, meta.id !== 'none' && !preview);
  const frozen = paused || reduceMotion || quality === 'off';
  /* The probe lowers the resolution before it gives up, so the first thing a
     slow machine loses is sharpness, not responsiveness. */
  const merged = useMemo(() => {
    const base = resolveParams(meta.id, params as Record<string, unknown> | undefined);
    if (quality === 'reduced') base.dpr = 0.5;
    return base;
    /* Keyed on the values themselves: the app re-renders on every clock tick,
     * and a fresh object each time would restart the component's own idea of
     * "nothing has changed" once a second. */
  }, [meta.id, JSON.stringify(params ?? {}), quality]); // eslint-disable-line react-hooks/exhaustive-deps

  /* Mount only when the layer is actually on screen. Each component builds a
     WebGL2 context and compiles four programs on mount; doing that for a card
     that is scrolled out of view would cost more than the effect is worth. */
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const host = hostRef.current;
    if (!host || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver((entries) => setVisible(entries.some((e) => e.isIntersecting)), { rootMargin: '120px' });
    io.observe(host);
    return () => io.disconnect();
  }, []);

  if (meta.id === 'none') return null;

  /* The whole layer fades with `intensity`. The effects have their own
     brightness controls; this is the one dial that sits above all of them, so
     the interface stays readable whichever effect is chosen. */
  const style = {
    opacity: Math.max(0, Math.min(1, intensity)),
    transition: 'opacity 240ms cubic-bezier(0.22, 0.61, 0.36, 1)',
  };

  const Component = COMPONENTS[meta.id];
  const common = { style: { width: '100%', height: '100%' }, className: 'h-full w-full', ...pauseProps(meta.id, frozen) };

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      data-backdrop={meta.id}
      data-quality={quality}
      className={cn('pointer-events-none absolute inset-0 overflow-hidden', className)}
      style={style}
    >
      {visible && quality !== 'off' && Component && (
        <Suspense fallback={null}>{createElement(Component, { ...merged, ...common })}</Suspense>
      )}
    </div>
  );
}

/**
 * How much of the frame the effect is allowed to take.
 *
 * These are full-screen fragment shaders: on a GPU they cost a millisecond, and
 * on a software rasteriser (a VM, a machine with WebGL blacklisted, a browser
 * forcing SwiftShader) the same shader can cost three hundred. Rather than ship
 * a backdrop that quietly makes the whole app run at two frames a second, the
 * layer measures itself: under 24 fps it drops to half resolution, and if that
 * is still not enough it unmounts the canvas and leaves the flat surface. The
 * interface keeps its frame budget either way, and a machine that cannot draw
 * the atmosphere does not get it — which is a better outcome than an app that
 * responds in 300 ms.
 */
function useFrameBudget(id: EffectId, enabled: boolean): 'full' | 'reduced' | 'off' {
  const [state, setState] = useState<'full' | 'reduced' | 'off'>('full');
  useEffect(() => { setState(enabled && softwareGl() ? 'off' : 'full'); }, [id, enabled]);

  useEffect(() => {
    /* Once it is off it stays off: re-probing would put the app back into the
       state that made it unusable, over and over. Choosing a different effect
       re-arms it. */
    if (!enabled || state === 'off') return;
    let frames = 0;
    let raf = 0;
    let strikes = 0;
    const count = () => { frames += 1; raf = requestAnimationFrame(count); };

    /* The window is timed with a timeout, not with frames: on a machine that is
       already crawling there may be no frame to hang the measurement on, and a
       probe that waits for one never finishes. */
    const timer = window.setInterval(() => {
      const fps = (frames / 1200) * 1000;
      frames = 0;
      if (fps >= 50) { strikes = 0; setState('full'); return; }
      if (fps >= 24) { strikes = 0; return; }
      strikes += 1;
      /* Two bad windows in a row, not one: the first second after a page paints
         is busy for reasons that have nothing to do with the effect. */
      if (strikes < 2) return;
      strikes = 0;
      setState((prev) => (prev === 'full' ? 'reduced' : 'off'));
    }, 1200);

    raf = requestAnimationFrame(count);
    return () => {
      window.clearInterval(timer);
      cancelAnimationFrame(raf);
    };
  }, [id, state, enabled]);

  return state;
}

/** True when WebGL is being emulated on the CPU (SwiftShader, llvmpipe, a
 *  blacklisted driver). Those run a full-screen fragment shader at a few frames
 *  per second, and no amount of tuning fixes it — the honest answer is not to
 *  draw. Read once per effect, from a throwaway context. */
function softwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
    const software = /swiftshader|llvmpipe|software|basic render|microsoft basic/i.test(name);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return software;
  } catch {
    return false;
  }
}

/** The app-wide layer: reads settings, honours reduced motion. */
export function AppBackdrop({ inFullscreen = false }: { inFullscreen?: boolean }) {
  const backdrop = useFlow((s) => s.db.settings.backdrop);
  const effect = getEffect(backdrop.effect);
  if (effect.id === 'none') return null;
  if (inFullscreen && !backdrop.inFullscreen) return null;
  return (
    <Backdrop
      effect={effect.id}
      intensity={backdrop.intensity}
      params={backdrop.params[effect.id] as EffectParams | undefined}
    />
  );
}
