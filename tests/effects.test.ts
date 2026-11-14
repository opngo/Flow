import { describe, expect, it } from 'vitest';
import { EFFECTS, EFFECT_IDS, LIVE_EFFECTS, controlsByGroup, defaultParams, getEffect, resolveParams } from '../src/lib/effects';
import { DBSchema, SCHEMA_VERSION } from '../src/lib/types';
import { migrate } from '../src/lib/repo';

describe('backdrop registry', () => {
  it('has unique ids and a usable entry for every id', () => {
    expect(new Set(EFFECT_IDS).size).toBe(EFFECT_IDS.length);
    for (const id of EFFECT_IDS) {
      const meta = getEffect(id);
      expect(meta.id).toBe(id);
      expect(meta.name.length).toBeGreaterThan(0);
      expect(meta.blurb.length).toBeGreaterThan(0);
    }
  });

  it('ships with no effect enabled, and every other effect is a React Bits component', () => {
    expect(getEffect('none').id).toBe('none');
    expect(LIVE_EFFECTS.map((e) => e.id)).toEqual(['crt-warp', 'dither', 'web-threads']);
    for (const e of LIVE_EFFECTS) {
      expect(e.engine).toBe('react-bits');
      expect(e.controls.length).toBeGreaterThan(10);
    }
  });

  it('falls back to none for unknown, empty or missing ids', () => {
    expect(getEffect('nieR').id).toBe('none');
    expect(getEffect('').id).toBe('none');
    expect(getEffect(undefined).id).toBe('none');
    // the effects this version removed must not resurrect themselves
    expect(getEffect('hyperspeed').id).toBe('none');
    expect(getEffect('grain').id).toBe('none');
  });

  it('gives every control a unique key, a default of the right type and a range that contains it', () => {
    for (const e of LIVE_EFFECTS) {
      const keys = e.controls.map((c) => c.key);
      expect(new Set(keys).size).toBe(keys.length);
      for (const c of e.controls) {
        expect(c.hint.length).toBeGreaterThan(0);
        if (c.kind === 'slider') {
          expect(Number.isFinite(c.default)).toBe(true);
          expect(c.default).toBeGreaterThanOrEqual(c.min);
          expect(c.default).toBeLessThanOrEqual(c.max);
          expect(c.step).toBeGreaterThan(0);
        }
        if (c.kind === 'toggle') expect(typeof c.default).toBe('boolean');
        if (c.kind === 'color') expect(c.default).toMatch(/^(#[0-9a-f]{3,8}|transparent)$/i);
        if (c.kind === 'select') expect(c.options.some((o) => o.value === c.default)).toBe(true);
        if (c.kind === 'colors') expect(c.default.length).toBeLessThanOrEqual(c.max);
      }
      // every group that appears in the registry is reachable from the panel
      const grouped = controlsByGroup(e.id).flatMap((g) => g.controls);
      expect(grouped).toHaveLength(e.controls.length);
    }
  });
});

describe('backdrop parameters', () => {
  it('returns the published defaults for a fresh database', () => {
    for (const e of LIVE_EFFECTS) {
      const params = defaultParams(e.id);
      expect(Object.keys(params)).toHaveLength(e.controls.length);
      expect(resolveParams(e.id, undefined)).toEqual(params);
    }
  });

  it('keeps stored values that are valid', () => {
    const params = resolveParams('crt-warp', { speed: 1.2, mask: 'slot', mouseReact: false, color: '#00ff88' });
    expect(params.speed).toBe(1.2);
    expect(params.mask).toBe('slot');
    expect(params.mouseReact).toBe(false);
    expect(params.color).toBe('#00ff88');
  });

  it('replaces junk instead of passing it to a shader', () => {
    const params = resolveParams('dither', {
      waveSpeed: Number.NaN,
      pixelSize: 999,
      colorNum: 'lots',
      ditherMode: 'not-a-mode',
      waveColor: 'javascript:alert(1)',
      clickRipple: 'yes',
    });
    expect(params.waveSpeed).toBe(0.08);
    expect(params.pixelSize).toBe(8);
    expect(params.colorNum).toBe(5);
    expect(params.ditherMode).toBe('bayer');
    expect(params.waveColor).toBe('#c9cede');
    expect(params.clickRipple).toBe(true);
  });

  it('clamps out-of-range numbers rather than dropping the user back to the default', () => {
    expect(resolveParams('web-threads', { threadCount: 99 }).threadCount).toBe(24);
    expect(resolveParams('web-threads', { threadCount: -3 }).threadCount).toBe(1);
  });

  it('refuses a one-colour palette but accepts a trimmed, capped multi-colour one', () => {
    expect(resolveParams('dither', { palette: ['#fff'] }).palette).toEqual([]);
    const many = resolveParams('dither', { palette: Array.from({ length: 20 }, (_, i) => `#00000${i % 10}`) }).palette as string[];
    expect(many).toHaveLength(8);
  });
});

describe('settings migration to backdrop', () => {
  it('defaults the backdrop block and bumps the schema version', () => {
    expect(SCHEMA_VERSION).toBe(9);
    const db = migrate({ version: 3, todos: [], decks: [], activity: [] });
    expect(db.settings.backdrop).toEqual({
      effect: 'none',
      intensity: 0.55,
      params: {},
      inFullscreen: true,
    });
    expect(db.version).toBe(SCHEMA_VERSION);
  });

  it('keeps a user-chosen effect through migration', () => {
    const db = migrate({ version: 3, settings: { backdrop: { effect: 'dither', intensity: 0.8, speed: 1.4, pixel: 6, inFullscreen: false } } });
    expect(db.settings.backdrop.effect).toBe('dither');
    expect(db.settings.backdrop.intensity).toBe(0.8);
    expect(db.settings.backdrop.inFullscreen).toBe(false);
  });

  it('maps the replaced effects onto their React Bits successors', () => {
    const fromCrt = migrate({ version: 8, settings: { backdrop: { effect: 'crt', intensity: 0.6 } } });
    expect(fromCrt.settings.backdrop.effect).toBe('crt-warp');
    const fromDither = migrate({ version: 8, settings: { backdrop: { effect: 'dither' } } });
    expect(fromDither.settings.backdrop.effect).toBe('dither');
  });

  it('turns the effects this version removed off rather than pretending', () => {
    for (const gone of ['grid', 'aurora', 'hyperspeed', 'silk', 'grain']) {
      expect(migrate({ version: 8, settings: { backdrop: { effect: gone } } }).settings.backdrop.effect).toBe('none');
    }
  });

  it('drops the old global speed and pixel, which now live per effect', () => {
    const db = migrate({ version: 8, settings: { backdrop: { effect: 'dither', speed: 2, pixel: 7 } } });
    expect('speed' in db.settings.backdrop).toBe(false);
    expect('pixel' in db.settings.backdrop).toBe(false);
    expect(db.settings.backdrop.params).toEqual({});
  });

  it('accepts a partial backdrop block and fills the gaps', () => {
    const parsed = DBSchema.parse({ settings: { backdrop: { effect: 'crt-warp' } } });
    expect(parsed.settings.backdrop.effect).toBe('crt-warp');
    expect(parsed.settings.backdrop.intensity).toBe(0.55);
    expect(parsed.settings.backdrop.params).toEqual({});
  });
});

describe('settings migration to label density and immersive clock', () => {
  it('defaults the new blocks for a version 4 database', () => {
    const db = migrate({ version: 4, todos: [], decks: [], activity: [] });
    expect(db.settings.ui.labels).toBe('full');
    expect(db.settings.immersive).toEqual({ endColor: '#ef4444', endAt: 25, arc: true });
    expect(db.version).toBe(SCHEMA_VERSION);
  });

  it('keeps a chosen density and end colour through migration', () => {
    const db = migrate({
      version: 4,
      settings: { ui: { labels: 'none' }, immersive: { endColor: '#57c9a0', endAt: 40, arc: false } },
    });
    expect(db.settings.ui.labels).toBe('none');
    expect(db.settings.immersive.endColor).toBe('#57c9a0');
    expect(db.settings.immersive.arc).toBe(false);
  });

  it('rejects a density outside the enum instead of leaking it to the DOM', () => {
    expect(() => DBSchema.parse({ settings: { ui: { labels: 'icon' } } })).toThrow();
  });
});
