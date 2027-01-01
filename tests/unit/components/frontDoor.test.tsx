// @vitest-environment jsdom
import * as React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { WeekPreview } from '@/components/frontdoor/WeekPreview';
import { isFrontDoorPath, parseFrontDoorPath } from '@/hooks/useFrontDoor';

describe('Signed-out addresses (ADR-082)', () => {
  it('reads /login and /signup, and falls back to the landing page', () => {
    expect(parseFrontDoorPath('/login')).toBe('login');
    expect(parseFrontDoorPath('/login/')).toBe('login');
    expect(parseFrontDoorPath('/finances/budget')).toBe('landing');
    expect(parseFrontDoorPath('/')).toBe('landing');
  });

  it('opens /signup only while new accounts are allowed', () => {
    expect(parseFrontDoorPath('/signup', true)).toBe('signup');
    expect(parseFrontDoorPath('/signup', false)).toBe('landing');
  });

  it('knows which paths belong to the signed-out pages', () => {
    expect(isFrontDoorPath('/login')).toBe(true);
    expect(isFrontDoorPath('/login/extra')).toBe(false);
  });
});

describe('Sample week on the landing page (ADR-082)', () => {
  let host: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    act(() => root.render(<WeekPreview footer={null} />));
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
  });

  it('adds up: spent and left come from the expenses on show', () => {
    // 620 + 52 + 180 + 150 = 1,002 of 5,000
    expect(host.textContent).toContain('3,998');
    expect(host.textContent).toContain('1,002');
  });

  it('moves the amount left when a visitor adds an expense', () => {
    const add = [...host.querySelectorAll('button')].find((b) =>
      /Milk tea/.test(b.textContent ?? '')
    );
    expect(add).toBeDefined();
    act(() => add?.click());
    expect(host.textContent).toContain('3,878');
  });
});
