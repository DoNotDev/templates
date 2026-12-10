/**
 * @fileoverview OAuthConsentTemplate states
 * @description Auth missing; signed out (spinner, no request read); the request shown with the
 * client's name and its redirect host; Allow / Deny answer the request by its id; an unknown
 * request or a missing id is an error; an already allowed request (null) shows no buttons.
 */

import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  available: true,
  user: null as null | { uid: string },
  query: new URLSearchParams('authorization_id=a1'),
  get: vi.fn(),
  approve: vi.fn(),
  deny: vi.fn(),
}));

vi.mock('../authImports', () => ({
  get isAuthModuleAvailable() {
    return state.available;
  },
  useAuth: (key: string) =>
    ({
      user: state.user,
      getOAuthConsent: state.get,
      approveOAuthConsent: state.approve,
      denyOAuthConsent: state.deny,
    })[key],
}));

vi.mock('@donotdev/ui', () => ({
  useSearchParams: () => state.query,
}));

vi.mock('@donotdev/core', () => ({
  useTranslation: () => ({
    t: (key: string, values?: Record<string, string>) =>
      values ? `${key}:${Object.values(values).join(',')}` : key,
  }),
}));

vi.mock('@donotdev/components', () => ({
  Card: (p: { title?: string; subtitle?: string; footer?: unknown; children?: unknown }) =>
    createElement('section', null, p.title, p.subtitle, p.children as never, p.footer as never),
  Stack: (p: { children?: unknown }) => createElement('div', null, p.children as never),
  Text: (p: { children?: unknown }) => createElement('p', null, p.children as never),
  Button: (p: { children?: unknown; onClick?: () => void; disabled?: boolean }) =>
    createElement('button', { onClick: p.onClick, disabled: p.disabled }, p.children as never),
  Alert: (p: { description?: string }) => `ALERT:${p.description}`,
  Spinner: (p: { message?: string }) => `SPINNER:${p.message}`,
}));

const { OAuthConsentTemplate } = await import('../OAuthConsentTemplate');

describe('OAuthConsentTemplate', () => {
  let container: HTMLElement;
  let root: ReturnType<typeof createRoot>;

  const mount = async (props = {}) => {
    root = createRoot(container);
    await act(async () => root.render(createElement(OAuthConsentTemplate, props)));
  };

  beforeEach(() => {
    state.available = true;
    state.user = { uid: 'u1' };
    state.query = new URLSearchParams('authorization_id=a1');
    state.get.mockReset().mockResolvedValue({
      clientName: 'Claude Code',
      redirectUri: 'http://localhost:33418/callback',
    });
    state.approve.mockReset().mockResolvedValue(undefined);
    state.deny.mockReset().mockResolvedValue(undefined);
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(async () => {
    await act(async () => root?.unmount());
    container.remove();
  });

  it('explains when auth is not installed', () => {
    state.available = false;
    expect(renderToStaticMarkup(createElement(OAuthConsentTemplate))).toContain(
      'ALERT:templates.login.authNotAvailable'
    );
  });

  it('signed out: a spinner, the request is not read', async () => {
    state.user = null;
    await mount();
    expect(container.textContent).toContain('SPINNER:templates.oauthConsent.loading');
    expect(state.get).not.toHaveBeenCalled();
  });

  it("shows the client's name and the host its answer goes to", async () => {
    await mount();
    expect(state.get).toHaveBeenCalledWith('a1');
    expect(container.textContent).toContain('templates.oauthConsent.title:Claude Code');
    expect(container.textContent).toContain('templates.oauthConsent.redirect:localhost:33418');
  });

  it('Allow and Deny answer the request by its id', async () => {
    await mount({ authorizationId: 'a2' });
    const [allow] = container.querySelectorAll('button');
    await act(async () => allow!.click());
    expect(state.approve).toHaveBeenCalledWith('a2');
    await act(async () => root.unmount());

    await mount();
    const [, deny] = container.querySelectorAll('button');
    await act(async () => deny!.click());
    expect(state.deny).toHaveBeenCalledWith('a1');
  });

  it('an unknown request or a missing id is an error', async () => {
    state.get.mockRejectedValue(new Error('not found'));
    await mount();
    expect(container.textContent).toContain('ALERT:templates.oauthConsent.invalid');
    await act(async () => root.unmount());

    state.query = new URLSearchParams('');
    await mount();
    expect(container.textContent).toContain('ALERT:templates.oauthConsent.invalid');
  });

  it('an already allowed request (null): no buttons, the browser is on its way back', async () => {
    state.get.mockResolvedValue(null);
    await mount();
    expect(container.querySelectorAll('button')).toHaveLength(0);
  });
});
