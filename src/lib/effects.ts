/**
 * Backdrop effects — the registry that drives both the renderer and the
 * settings panel.
 *
 * The three effects themselves are David Haz's React Bits components, vendored
 * unmodified in `src/vendor/reactbits` (MIT + Commons Clause, see the README
 * there). Nothing in this file draws anything: it describes each component's
 * documented props so the panel can build the controls and the renderer can
 * hand the merged values straight to the component. Adding a control here is
 * the whole job — there is no second list to keep in sync.
 */

export type EffectId = string;

/** One editable value. Every one of these is a documented prop of the effect. */
export type ControlValue = string | number | boolean | string[];

export type ControlGroup = 'Look' | 'Motion' | 'Interaction' | 'Quality';

type Base<K extends string> = {
  key: string;
  label: string;
  /** Shown under the control, in the component's own words. */
  hint: string;
  group: ControlGroup;
  /** `kind` is only used to pick the widget; the value is passed through. */
  kind: K;
};

export type SliderControl = Base<'slider'> & {
  default: number;
  min: number;
  max: number;
  step: number;
  /** Short suffix for the read-out, e.g. `×` or `°`. */
  unit?: string;
  /** Marks the one colour that usually follows the app accent. */
};

export type ToggleControl = Base<'toggle'> & { default: boolean };

export type ColorControl = Base<'color'> & {
  default: string;
  /** Offers `transparent` as a choice — the component lets the page show through. */
  transparent?: boolean;
  /** This is the effect's primary colour: the panel offers "use accent" for it. */
  primary?: boolean;
};

export type SelectControl = Base<'select'> & {
  default: string;
  options: Array<{ value: string; label: string }>;
};

export type ColorsControl = Base<'colors'> & {
  default: string[];
  max: number;
};

export type Control = SliderControl | ToggleControl | ColorControl | SelectControl | ColorsControl;

export type EffectMeta = {
  id: EffectId;
  name: string;
  /** One line, shown under the effect name. */
  blurb: string;
  icon: string;
  /** Engine, so the panel can be honest about what the frame costs. */
  engine: 'react-bits';
  cost: 'light' | 'medium' | 'heavy';
  controls: Control[];
};

const NOTHING: Control[] = [];

/** The phosphor masks the CRT component supports. */
const MASKS: SelectControl['options'] = [
  { value: 'aperture', label: 'Aperture grille' },
  { value: 'shadow', label: 'Shadow mask' },
  { value: 'slot', label: 'Slot mask' },
  { value: 'none', label: 'Mono tube' },
];

export const EFFECTS: EffectMeta[] = [
  {
    id: 'none',
    icon: 'Square',
    name: 'None',
    blurb: 'Flat surfaces, no motion behind the interface.',
    engine: 'react-bits',
    cost: 'light',
    controls: NOTHING,
  },

  /* ------------------------------------------------------------------ CRT */
  {
    id: 'crt-warp',
    icon: 'Tv',
    name: 'CRT warp',
    blurb: 'A curved tube showing a stepped plasma, with phosphor mask, scanlines and bloom.',
    engine: 'react-bits',
    cost: 'heavy',
    controls: [
      { key: 'color', label: 'Phosphor', kind: 'color', default: '#c755f7', primary: true, group: 'Look', hint: 'Colour of the picture on the tube.' },
      { key: 'backgroundColor', label: 'Tube', kind: 'color', default: '#120f17', transparent: true, group: 'Look', hint: 'The dark glass behind the picture. Transparent lets the page show through.' },
      { key: 'lightMode', label: 'Light mode', kind: 'toggle', default: false, group: 'Look', hint: 'Prints the picture as ink on a light background instead of glowing phosphor.' },
      { key: 'mask', label: 'Mask', kind: 'select', default: 'aperture', options: MASKS, group: 'Look', hint: 'The phosphor pattern of the tube.' },
      { key: 'maskStrength', label: 'Mask strength', kind: 'slider', default: 0.3, min: 0, max: 1, step: 0.01, group: 'Look', hint: 'Visibility of the phosphor mask.' },
      { key: 'scanlineStrength', label: 'Scanlines', kind: 'slider', default: 0.6, min: 0, max: 1, step: 0.01, group: 'Look', hint: 'Depth of the dark gaps between scanlines.' },
      { key: 'scanlineFrequency', label: 'Scanline count', kind: 'slider', default: 200, min: 20, max: 600, step: 10, group: 'Look', hint: 'How many scanlines fit from top to bottom.' },
      { key: 'brightness', label: 'Brightness', kind: 'slider', default: 1, min: 0, max: 3, step: 0.05, group: 'Look', hint: 'Overall brightness, or ink strength in light mode.' },
      { key: 'levels', label: 'Brightness steps', kind: 'slider', default: 3, min: 2, max: 12, step: 1, group: 'Look', hint: 'How many steps the picture is quantised into.' },
      { key: 'bloom', label: 'Bloom', kind: 'slider', default: 1.5, min: 0, max: 4, step: 0.05, group: 'Look', hint: 'Glow that spills from bright areas.' },
      { key: 'bloomRadius', label: 'Bloom spread', kind: 'slider', default: 1, min: 0.05, max: 3, step: 0.05, group: 'Look', hint: 'How far the glow reaches.' },
      { key: 'rgbShift', label: 'RGB shift', kind: 'slider', default: 0.003, min: 0, max: 0.02, step: 0.0005, group: 'Look', hint: 'Misalignment of the beams, which fringes edges with colour.' },
      { key: 'vignette', label: 'Vignette', kind: 'slider', default: 0.3, min: 0, max: 1, step: 0.01, group: 'Look', hint: 'Darkening toward the edges of the tube.' },
      { key: 'noise', label: 'Noise', kind: 'slider', default: 0.1, min: 0, max: 1, step: 0.01, group: 'Look', hint: 'Grain in the lit picture.' },

      { key: 'speed', label: 'Speed', kind: 'slider', default: 0.5, min: 0, max: 3, step: 0.05, group: 'Motion', hint: 'How fast the plasma flows.' },
      { key: 'variation', label: 'Pattern', kind: 'slider', default: 0, min: 0, max: 12, step: 1, group: 'Motion', hint: 'Picks a different plasma pattern. Each whole number is a new one.' },
      { key: 'waveAmplitude', label: 'Wave amount', kind: 'slider', default: 0.3, min: 0, max: 1, step: 0.01, group: 'Motion', hint: 'How tightly the plasma folds into bands.' },
      { key: 'waveFrequency', label: 'Wave density', kind: 'slider', default: 2.5, min: 0.5, max: 8, step: 0.1, group: 'Motion', hint: 'How many blobs fit on screen.' },
      { key: 'columns', label: 'Resolution', kind: 'slider', default: 80, min: 20, max: 240, step: 4, group: 'Motion', hint: 'Width of the low-resolution picture in blocks. Fewer columns make chunkier blocks.' },
      { key: 'persistence', label: 'Phosphor trail', kind: 'slider', default: 0.4, min: 0, max: 0.98, step: 0.01, group: 'Motion', hint: 'How long the phosphor keeps glowing after the picture moves on.' },
      { key: 'flicker', label: 'Flicker', kind: 'slider', default: 0.15, min: 0, max: 1, step: 0.01, group: 'Motion', hint: 'Brightness flicker of the tube.' },
      { key: 'interference', label: 'Interference', kind: 'slider', default: 0.2, min: 0, max: 1, step: 0.01, group: 'Motion', hint: 'A slow hum bar rolling down the screen, plus jitter along the lines.' },
      { key: 'curvature', label: 'Curvature', kind: 'slider', default: 0.25, min: 0, max: 1, step: 0.01, group: 'Motion', hint: 'Bulge of the curved glass.' },
      { key: 'corners', label: 'Corners', kind: 'slider', default: 0, min: 0, max: 1, step: 0.01, group: 'Motion', hint: 'Rounds the corners of the tube and shows its edge. 0 keeps it edge to edge.' },
      { key: 'intro', label: 'Warm-up', kind: 'toggle', default: true, group: 'Motion', hint: 'The tube warms up when it first appears: the plasma grows out of the dark.' },

      { key: 'mouseReact', label: 'Follow the cursor', kind: 'toggle', default: true, group: 'Interaction', hint: 'The cursor acts like a magnet held to the glass.' },
      { key: 'mouseStrength', label: 'Magnet strength', kind: 'slider', default: 0.5, min: 0, max: 2, step: 0.05, group: 'Interaction', hint: 'How hard the cursor twists the picture.' },
      { key: 'changeOnClick', label: 'Change on click', kind: 'toggle', default: true, group: 'Interaction', hint: 'Clicking rolls through static and comes back with a new pattern.' },

      { key: 'dpr', label: 'Pixel ratio', kind: 'slider', default: 1.5, min: 0.5, max: 2, step: 0.1, unit: '×', group: 'Quality', hint: 'Maximum device pixel ratio of the canvas. Lower is cheaper.' },
      { key: 'fps', label: 'Frame cap', kind: 'slider', default: 60, min: 20, max: 144, step: 1, unit: ' fps', group: 'Quality', hint: 'Maximum frame rate of the effect.' },
    ],
  },

  /* --------------------------------------------------------------- Dither */
  {
    id: 'dither',
    icon: 'Grid2x2',
    name: 'Dither',
    blurb: 'Layered waves quantised into a two-to-eight colour palette with a dither pattern.',
    engine: 'react-bits',
    cost: 'medium',
    controls: [
      { key: 'waveColor', label: 'Wave colour', kind: 'color', default: '#c9cede', primary: true, group: 'Look', hint: 'Colour of the waves.' },
      /* Transparent by default: the waves are meant to read as texture *on* the
         surface. A solid black plate behind them would also black out the panel
         scrim that keeps text readable over the layer. */
      { key: 'backgroundColor', label: 'Behind', kind: 'color', default: 'transparent', transparent: true, group: 'Look', hint: 'Colour behind the waves. Transparent dithers over your own background.' },
      { key: 'ditherMode', label: 'Pattern', kind: 'select', default: 'bayer', options: [
        { value: 'bayer', label: 'Bayer' },
        { value: 'bayer4', label: 'Bayer 4x4' },
        { value: 'bayer2', label: 'Bayer 2x2' },
        { value: 'halftone', label: 'Halftone' },
        { value: 'lines', label: 'Lines' },
        { value: 'crosshatch', label: 'Crosshatch' },
        { value: 'noise', label: 'Noise' },
        { value: 'none', label: 'None' },
      ], group: 'Look', hint: 'The pattern used to dither the shades.' },
      { key: 'palette', label: 'Palette', kind: 'colors', default: [], max: 8, group: 'Look', hint: 'Two to eight colours, dark to light. Replaces the wave and background colours.' },
      { key: 'colorNum', label: 'Shades', kind: 'slider', default: 5, min: 2, max: 8, step: 1, group: 'Look', hint: 'Number of shades per colour channel.' },
      { key: 'pixelSize', label: 'Pixel size', kind: 'slider', default: 3, min: 1, max: 8, step: 1, unit: 'px', group: 'Look', hint: 'Size of each dither pixel.' },
      { key: 'scale', label: 'Pattern scale', kind: 'slider', default: 1.3, min: 0.2, max: 4, step: 0.05, group: 'Look', hint: 'Size of the wave pattern.' },
      { key: 'contrast', label: 'Contrast', kind: 'slider', default: 1.5, min: 0, max: 3, step: 0.05, group: 'Look', hint: 'Contrast of the waves before dithering.' },
      { key: 'brightness', label: 'Brightness', kind: 'slider', default: 0.28, min: -1, max: 1, step: 0.02, group: 'Look', hint: 'Brightens or darkens the waves.' },

      { key: 'waveSpeed', label: 'Speed', kind: 'slider', default: 0.08, min: 0, max: 0.5, step: 0.005, group: 'Motion', hint: 'Speed of the wave animation.' },
      { key: 'waveFrequency', label: 'Detail', kind: 'slider', default: 3, min: 1, max: 10, step: 0.1, group: 'Motion', hint: 'How much finer each layer of detail gets.' },
      { key: 'waveAmplitude', label: 'Detail amount', kind: 'slider', default: 0.3, min: 0, max: 1, step: 0.01, group: 'Motion', hint: 'How strongly the finer layers show.' },
      { key: 'disableAnimation', label: 'Freeze', kind: 'toggle', default: false, group: 'Motion', hint: 'Holds the waves still.' },
      { key: 'intro', label: 'Resolve in', kind: 'toggle', default: true, group: 'Motion', hint: 'Resolves from chunky pixels to full detail when it first appears.' },

      { key: 'enableMouseInteraction', label: 'Follow the cursor', kind: 'toggle', default: true, group: 'Interaction', hint: 'Lets the cursor interact with the waves.' },
      { key: 'mouseEffect', label: 'Cursor effect', kind: 'select', default: 'erase', options: [
        { value: 'erase', label: 'Erase' },
        { value: 'reveal', label: 'Reveal' },
        { value: 'ripple', label: 'Ripple' },
      ], group: 'Interaction', hint: 'Erase darkens the waves under the cursor, reveal lights them up, ripple bends them.' },
      { key: 'mouseRadius', label: 'Radius', kind: 'slider', default: 1, min: 0.2, max: 4, step: 0.05, group: 'Interaction', hint: 'Radius of the cursor effect.' },
      { key: 'mouseStrength', label: 'Strength', kind: 'slider', default: 1, min: 0, max: 3, step: 0.05, group: 'Interaction', hint: 'Strength of the cursor effect.' },
      { key: 'trail', label: 'Trail', kind: 'slider', default: 0.5, min: 0, max: 1, step: 0.01, group: 'Interaction', hint: 'How long the cursor leaves a fading trail.' },
      { key: 'clickRipple', label: 'Ripple on click', kind: 'toggle', default: true, group: 'Interaction', hint: 'Clicking sends a ring through the waves.' },

      { key: 'dpr', label: 'Pixel ratio', kind: 'slider', default: 1.5, min: 0.5, max: 2, step: 0.1, unit: '×', group: 'Quality', hint: 'Maximum device pixel ratio, capped at 2. Lower is cheaper.' },
    ],
  },

  /* ----------------------------------------------------------- Web threads */
  {
    id: 'web-threads',
    icon: 'Workflow',
    name: 'Web threads',
    blurb: 'Strands of light woven through a pinch point, with glow, pulses and a depth twist.',
    engine: 'react-bits',
    cost: 'medium',
    controls: [
      { key: 'colors', label: 'Thread colours', kind: 'colors', default: ['#5227FF', '#FF9FFC'], max: 6, group: 'Look', hint: 'Gradient across the threads, from the first to the last.' },
      { key: 'coreColor', label: 'Core', kind: 'color', default: '#FFFFFF', primary: true, group: 'Look', hint: 'Hot colour where threads overlap and converge.' },
      { key: 'backgroundColor', label: 'Behind', kind: 'color', default: 'transparent', transparent: true, group: 'Look', hint: 'Fills the canvas behind the threads. Transparent lets the page show through.' },
      { key: 'lightMode', label: 'Light mode', kind: 'toggle', default: false, group: 'Look', hint: 'Draws crisp ink strokes for light backgrounds instead of glowing light.' },
      { key: 'threadCount', label: 'Threads', kind: 'slider', default: 6, min: 1, max: 24, step: 1, group: 'Look', hint: 'How many strands are woven.' },
      { key: 'thickness', label: 'Thickness', kind: 'slider', default: 1.1, min: 0.2, max: 4, step: 0.05, group: 'Look', hint: 'Width of the threads.' },
      { key: 'brightness', label: 'Brightness', kind: 'slider', default: 0.6, min: 0, max: 2, step: 0.02, group: 'Look', hint: 'Overall brightness.' },
      { key: 'opacity', label: 'Opacity', kind: 'slider', default: 1, min: 0, max: 1, step: 0.01, group: 'Look', hint: 'Opacity of the whole effect.' },
      { key: 'glow', label: 'Glow', kind: 'slider', default: 0.02, min: 0, max: 0.5, step: 0.005, group: 'Look', hint: 'Strength of the light around each thread.' },
      { key: 'falloff', label: 'Glow falloff', kind: 'slider', default: 0.6, min: 0.1, max: 2, step: 0.05, group: 'Look', hint: 'How quickly the glow fades. Higher is tighter.' },
      { key: 'grain', label: 'Grain', kind: 'slider', default: 0.05, min: 0, max: 0.5, step: 0.01, group: 'Look', hint: 'Film grain in the light. 0 turns it off.' },
      { key: 'fade', label: 'Fade at the ends', kind: 'slider', default: 0, min: 0, max: 1, step: 0.01, group: 'Look', hint: 'Fades the threads out toward both ends so they melt into the page.' },

      { key: 'speed', label: 'Speed', kind: 'slider', default: 0.2, min: 0, max: 2, step: 0.02, group: 'Motion', hint: 'How fast the threads weave.' },
      { key: 'frequency', label: 'Waves', kind: 'slider', default: 5, min: 1, max: 20, step: 0.5, group: 'Motion', hint: 'How many waves fit across the width.' },
      { key: 'spread', label: 'Spread', kind: 'slider', default: 0.18, min: 0, max: 0.6, step: 0.01, group: 'Motion', hint: 'How far the threads fan away from the pinch.' },
      { key: 'taper', label: 'Taper', kind: 'slider', default: 1, min: 0, max: 3, step: 0.05, group: 'Motion', hint: 'How much wider each next thread swings.' },
      { key: 'position', label: 'Height', kind: 'slider', default: 0.5, min: 0, max: 1, step: 0.01, group: 'Motion', hint: 'Height of the weave, from bottom 0 to top 1.' },
      { key: 'pinch', label: 'Pinch', kind: 'slider', default: 0.5, min: 0, max: 1, step: 0.01, group: 'Motion', hint: 'Where the threads converge across the width.' },
      { key: 'nodes', label: 'Pinch points', kind: 'slider', default: 1, min: 1, max: 6, step: 1, group: 'Motion', hint: 'More than one braids the threads through each of them.' },
      { key: 'angle', label: 'Angle', kind: 'slider', default: 0, min: -180, max: 180, step: 1, unit: '°', group: 'Motion', hint: 'Rotation of the whole weave.' },
      { key: 'depth', label: 'Depth', kind: 'slider', default: 0, min: 0, max: 1, step: 0.01, group: 'Motion', hint: 'Twists the threads in 3D, so strands behind the bundle turn thinner and dimmer.' },
      { key: 'pulses', label: 'Pulses', kind: 'slider', default: 0, min: 0, max: 1, step: 0.01, group: 'Motion', hint: 'Strength of light pulses travelling along the threads.' },
      { key: 'mirror', label: 'Mirror', kind: 'toggle', default: true, group: 'Motion', hint: 'Weaves each side of the pinch as a mirror.' },
      { key: 'shimmer', label: 'Shimmer', kind: 'toggle', default: false, group: 'Motion', hint: 'Adds a gentle, uneven sway to each thread.' },
      { key: 'intro', label: 'Draw in', kind: 'toggle', default: true, group: 'Motion', hint: 'Draws the threads in one after another the first time they appear.' },

      { key: 'mouseInteraction', label: 'Follow the cursor', kind: 'toggle', default: true, group: 'Interaction', hint: 'The strand nearest the cursor lights up while the others recede.' },
      { key: 'mouseStrength', label: 'Focus strength', kind: 'slider', default: 0.5, min: 0, max: 2, step: 0.05, group: 'Interaction', hint: 'How strongly the focused strand stands out.' },
      { key: 'pulseOnClick', label: 'Pulse on click', kind: 'toggle', default: true, group: 'Interaction', hint: 'Clicking sends light along every thread, gathering in the pinch.' },

      { key: 'dpr', label: 'Pixel ratio', kind: 'slider', default: 1.5, min: 0.5, max: 2, step: 0.1, unit: '×', group: 'Quality', hint: 'Maximum device pixel ratio of the canvas. Lower is cheaper.' },
    ],
  },
];

export const EFFECT_IDS: EffectId[] = EFFECTS.map((e) => e.id);

/** Every effect that actually renders something. */
export const LIVE_EFFECTS = EFFECTS.filter((e) => e.id !== 'none');

/** Unknown ids (older files, hand-edited settings) fall back to `none`. */
export function getEffect(id: string | undefined): EffectMeta {
  return EFFECTS.find((e) => e.id === id) ?? EFFECTS[0];
}

export type EffectParams = Record<string, ControlValue>;

/** The defaults a fresh install gets, straight from the registry. */
export function defaultParams(id: EffectId): EffectParams {
  const out: EffectParams = {};
  for (const control of getEffect(id).controls) out[control.key] = control.default;
  return out;
}

/**
 * Merge what is stored with what the component expects.
 *
 * A stored value is only used when it has the right type and sits inside the
 * control's range; anything else falls back to the registry default. That is
 * what keeps a hand-edited, half-migrated or future-version database from
 * throwing a NaN into a shader — a single bad uniform blanks the whole canvas,
 * and the failure looks like "the effect is broken" rather than "one number is
 * wrong".
 */
export function resolveParams(id: EffectId, stored: Record<string, unknown> | undefined): EffectParams {
  const out: EffectParams = {};
  for (const control of getEffect(id).controls) {
    const raw = stored?.[control.key];
    out[control.key] = coerce(control, raw);
  }
  return out;
}

function coerce(control: Control, raw: unknown): ControlValue {
  const fallback = control.default;
  if (raw === undefined || raw === null) return fallback;
  switch (control.kind) {
    case 'slider': {
      const n = typeof raw === 'number' ? raw : Number(raw);
      if (!Number.isFinite(n)) return fallback;
      return Math.min(control.max, Math.max(control.min, n));
    }
    case 'toggle':
      return typeof raw === 'boolean' ? raw : fallback;
    case 'select':
      return typeof raw === 'string' && control.options.some((o) => o.value === raw) ? raw : fallback;
    case 'color':
      return typeof raw === 'string' && (raw === 'transparent' || /^#[0-9a-f]{3,8}$/i.test(raw)) ? raw : fallback;
    case 'colors': {
      if (!Array.isArray(raw)) return fallback;
      const list = raw.filter((c): c is string => typeof c === 'string' && /^#[0-9a-f]{3,8}$/i.test(c)).slice(0, control.max);
      return list.length >= 2 ? list : fallback;
    }
    default:
      return fallback;
  }
}

/** The controls of one effect, in the order the panel renders them. */
export function controlsByGroup(id: EffectId): Array<{ group: ControlGroup; controls: Control[] }> {
  const meta = getEffect(id);
  const order: ControlGroup[] = ['Look', 'Motion', 'Interaction', 'Quality'];
  return order
    .map((group) => ({ group, controls: meta.controls.filter((c) => c.group === group) }))
    .filter((g) => g.controls.length > 0);
}
