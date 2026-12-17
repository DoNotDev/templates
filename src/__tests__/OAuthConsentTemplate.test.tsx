/**
 * @fileoverview OAuthConsentTemplate states
 * @description Auth missing; signed out (spinner, no request read); the request shown with the
 * app's and client's names, the signed-in account and the redirect host; Connect / Cancel answer
 * the request by its id; the
 * disconnect note only with an MCP server; the `namespace` prop; an unknown request or a missing
 * id is an error; an already allowed request (null) shows no buttons.
 */

import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  available: true,
  user: null as null | { uid: string; email: string },
  mcp: true,
  namespaces: [] as unknown[],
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

vi.mock('../ConnectedAgents', () => ({ hasAgentServer: () => state.mcp }));

vi.mock('@donotdev/ui', () => ({
  useSearchParams: () => state.query,
  AppIcon: () => 'LOGO',
}));

vi.mock('@donotdev/core', () => ({
  useAppConfig: () => 'Shop',
  useTranslation: (namespace: unknown) => {
    state.namespaces.push(namespace);
    return {
      t: (key: string, values?: Record<string, string>) =>
        values ? `${key}:${Object.values(values).join(',')}` : key,
    };
  },
}));

vi.mock('lucide-react', () => ({ ArrowLeftRight: () => null }));

vi.mock('@donotdev/components', () => ({
  Avatar: (p: { fallback: string }) => p.fallback,
  BUTTON_VARIANT: { OUTLINE: 'outline' },
  Card: (p: {
    title?: string;
    subtitle?: string;
    footer?: unknown;
    children?: unknown;
  }) =>
    createElement(
      'section',
      null,
      p.title,
      p.subtitle,
      p.children as never,
      p.footer as never
    ),
  Stack: (p: { children?: unknown }) =>
    createElement('div', null, p.children as never),
  Text: (p: { as?: string; children?: unknown }) =>
    createElement(p.as ?? 'p', null, p.children as never),
  Button: (p: {
    children?: unknown;
    onClick?: () => void;
    disabled?: boolean;
  }) =>
    createElement(
      'button',
      { onClick: p.onClick, disabled: p.disabled },
      p.children as never
    ),
  Alert: (p: { description?: string }) => `ALERT:${p.description}`,
  Spinner: (p: { message?: string }) => `SPINNER:${p.message}`,
}));

const { OAuthConsentTemplate } = await import('../OAuthConsentTemplate');

describe('OAuthConsentTemplate', () => {
  let container: HTMLElement;
  let root: ReturnType<typeof createRoot>;

  const mount = async (props = {}) => {
    root = createRoot(container);
    await act(async () =>
      root.render(createElement(OAuthConsentTemplate, props))
    );
  };

  beforeEach(() => {
    state.available = true;
    state.user = { uid: 'u1', email: 'marie@example.com' };
    state.mcp = true;
    state.namespaces = [];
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

  it('every state has one h1: the question when the request is shown, the generic heading otherwise', async () => {
    const h1 = () =>
      [...container.querySelectorAll('h1')].map((h) => h.textContent);
    await mount();
    expect(h1()).toEqual(['templates.oauthConsent.title:Claude Code,Shop']);
    await act(async () => root.unmount());
    state.get.mockReset().mockRejectedValue(new Error('unknown'));
    await mount();
    expect(h1()).toEqual(['templates.oauthConsent.heading']);
    await act(async () => root.unmount());
    state.user = null;
    await mount();
    expect(h1()).toEqual(['templates.oauthConsent.heading']);
  });

  it('signed out: a spinner, the request is not read', async () => {
    state.user = null;
    await mount();
    expect(container.textContent).toContain(
      'SPINNER:templates.oauthConsent.loading'
    );
    expect(state.get).not.toHaveBeenCalled();
  });

  const button = (label: string) =>
    [...container.querySelectorAll('button')].find(
      (b) => b.textContent === label
    )!;

  it("shows the app's and client's names, the account and the host the answer goes to", async () => {
    await mount();
    expect(state.get).toHaveBeenCalledWith('a1');
    expect(container.textContent).toContain(
      'templates.oauthConsent.title:Claude Code,Shop'
    );
    expect(container.textContent).toContain(
      'templates.oauthConsent.rights:Shop'
    );
    expect(container.textContent).toContain('marie@example.com');
    expect(container.textContent).toContain(
      'templates.oauthConsent.redirect:localhost:33418'
    );
  });

  it('the disconnect note shows only when the app has an MCP server', async () => {
    await mount();
    expect(container.textContent).toContain(
      'templates.oauthConsent.disconnectNote'
    );
    await act(async () => root.unmount());
    state.mcp = false;
    await mount();
    expect(container.textContent).not.toContain(
      'templates.oauthConsent.disconnectNote'
    );
  });

  it('reads the app namespace before the stock texts', async () => {
    await mount();
    expect(state.namespaces).not.toContainEqual(['consent', 'dndev']);
    await act(async () => root.unmount());
    state.namespaces = [];
    await mount({ namespace: 'consent' });
    expect(state.namespaces).toContainEqual(['consent', 'dndev']);
    expect(state.namespaces).not.toContain('dndev');
  });

  it('Connect and Cancel answer the request by its id', async () => {
    await mount({ authorizationId: 'a2' });
    await act(async () => button('templates.oauthConsent.approve').click());
    expect(state.approve).toHaveBeenCalledWith('a2');
    await act(async () => root.unmount());

    await mount();
    await act(async () => button('templates.oauthConsent.deny').click());
    expect(state.deny).toHaveBeenCalledWith('a1');
  });

  it('an unknown request or a missing id is an error', async () => {
    state.get.mockRejectedValue(new Error('not found'));
    await mount();
    expect(container.textContent).toContain(
      'ALERT:templates.oauthConsent.invalid'
    );
    await act(async () => root.unmount());

    state.query = new URLSearchParams('');
    await mount();
    expect(container.textContent).toContain(
      'ALERT:templates.oauthConsent.invalid'
    );
  });

  it('an already allowed request (null): no buttons, the browser is on its way back', async () => {
    state.get.mockResolvedValue(null);
    await mount();
    expect(container.querySelectorAll('button')).toHaveLength(0);
  });
});
