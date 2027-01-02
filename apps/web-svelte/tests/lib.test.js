import { readdirSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as domainMoney from '../../../packages/domain/src/money';
import * as domainPassword from '../../../packages/domain/src/password';
import { ALLOWANCE, TO_ADD, WEEK, summarize } from '../src/lib/front-door/sample-week.js';
import { formatPHP, isPesoAmount, parsePesoToCentavos } from '../src/lib/money.js';
import { MIN_PASSWORD_LENGTH, newPasswordProblem } from '../src/lib/password.js';
import { SPACES, parseFrontDoor, parseSpacePath, spacePath } from '../src/lib/spaces.js';
import { normalizeTheme } from '../src/lib/themes.js';
import { CLAY_ICONS, clayFill } from '../src/lib/ui/clay-icons.js';

it('has no TypeScript files', () => {
  const files = ['src', 'tests', 'public'].flatMap((dir) =>
    readdirSync(new URL(`../${dir}`, import.meta.url), { recursive: true })
  );
  expect(files.filter((file) => /\.[cm]?tsx?$/.test(file))).toEqual([]);
});

describe('money', () => {
  it('matches the domain package', () => {
    for (const text of ['500', '₱1,250.50', '0.1', '-3.05', '', 'abc', '1.999', '500.']) {
      expect(parsePesoToCentavos(text), text).toBe(domainMoney.parsePesoToCentavos(text));
    }
    for (const centavos of [0, 5, 150, 123_456_789, -250, Number.NaN]) {
      expect(formatPHP(centavos)).toBe(domainMoney.formatPHP(centavos));
    }
    expect(formatPHP(100, { discrete: true })).toBe(domainMoney.formatPHP(100, { discrete: true }));
  });

  it('refuses amounts that would be read as ₱0', () => {
    for (const good of ['', '500', '₱1,250.5', '1250.50']) expect(isPesoAmount(good)).toBe(true);
    for (const bad of ['500.', '.50', '-5', '1.999', 'five', ',']) {
      expect(isPesoAmount(bad), bad).toBe(false);
    }
  });
});

it('asks for the same password as the domain package', () => {
  expect(MIN_PASSWORD_LENGTH).toBe(domainPassword.MIN_PASSWORD_LENGTH);
  expect(newPasswordProblem('short1')).toMatch('12 characters');
  expect(newPasswordProblem('onlylettershere')).toMatch('a number');
  expect(newPasswordProblem('long enough 2027')).toBeNull();
});

describe('addresses', () => {
  it('reads back every space and tab', () => {
    for (const space of SPACES) {
      for (const tab of space.tabs.length ? space.tabs.map((t) => t.value) : [null]) {
        expect(parseSpacePath(spacePath(space, tab ?? undefined))).toEqual({ space, tab });
      }
    }
  });

  it('falls back to Overview or the first tab', () => {
    expect(parseSpacePath('/nope').space.id).toBe('overview');
    expect(parseSpacePath('/planner/nope').tab).toBe('today');
  });

  it('shows the landing page at /signup while new accounts are closed', () => {
    expect(parseFrontDoor('/login', false)).toBe('login');
    expect(parseFrontDoor('/signup', true)).toBe('signup');
    expect(parseFrontDoor('/signup', false)).toBe('landing');
  });
});

it('maps old and unknown theme names', () => {
  expect(normalizeTheme('sakura-blossom')).toBe('sakura-blossom');
  expect(normalizeTheme('Sage')).toBe('pistachio-cream');
  expect(normalizeTheme('sand-terracotta')).toBe('blush-espresso');
  expect(normalizeTheme(null)).toBe('blush-espresso');
});

it('sample week adds up', () => {
  const week = summarize([...WEEK, ...TO_ADD]);
  expect(week.spent + week.left).toBe(ALLOWANCE);
  expect(Number.isInteger(week.perDay)).toBe(true);
});

it('every clay icon uses known shapes and fills', () => {
  expect(Object.keys(CLAY_ICONS).length).toBeGreaterThan(30);
  for (const [name, parts] of Object.entries(CLAY_ICONS)) {
    for (const part of parts) {
      expect(['rect', 'circle', 'path', 'line'], name).toContain(part.t);
      expect(clayFill(part.f), name).toMatch(/^color-mix/);
    }
  }
});

describe('login storage', () => {
  const fakeStorage = () => {
    const map = new Map();
    return {
      getItem: (key) => map.get(key) ?? null,
      setItem: (key, value) => map.set(key, String(value)),
      removeItem: (key) => map.delete(key),
    };
  };

  beforeEach(() => {
    vi.resetModules();
    vi.stubGlobal('window', {
      location: { href: 'http://localhost/' },
      localStorage: fakeStorage(),
      sessionStorage: fakeStorage(),
    });
  });

  it('ends with the tab unless "Keep me signed in" is ticked', async () => {
    const { authStorage, setKeepSignedIn } = await import('../src/lib/supabase.js');
    authStorage.setItem('token', 'a');
    expect(window.localStorage.getItem('token')).toBeNull();
    expect(authStorage.getItem('token')).toBe('a');

    setKeepSignedIn(true);
    authStorage.setItem('token', 'b');
    expect(window.localStorage.getItem('token')).toBe('b');
    expect(window.sessionStorage.getItem('token')).toBeNull();

    authStorage.removeItem('token');
    expect(authStorage.getItem('token')).toBeNull();
  });

  it('reads what an emailed link is for', async () => {
    const { readAuthLink } = await import('../src/lib/supabase.js');
    expect(readAuthLink('http://x.test/#access_token=a&type=recovery')).toBe('recovery');
    expect(readAuthLink('http://x.test/#error=access_denied&error_code=otp_expired')).toBe(
      'expired'
    );
    expect(readAuthLink('http://x.test/')).toBeNull();
  });
});
