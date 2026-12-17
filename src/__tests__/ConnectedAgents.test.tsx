/**
 * @fileoverview ConnectedAgents (decision 2026-12-14-agent-access, D3)
 * @description Nothing without an MCP server or without auth; the user's grants listed with
 * the client's site and date; [Disconnect] revokes by client id and drops the row; a failed
 * list or revoke says so (never an empty list); the card variant has its h2 title.
 */

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  available: true,
  mcp: '/mcp' as string | undefined,
  user: { id: 'u1' } as null | { id: string },
  list: vi.fn(),
  revoke: vi.fn(),
}));

vi.mock('../authImports', () => ({
  get isAuthModuleAvailable() {
    return state.available;
  },
  useAuth: (key: string) =>
    ({ user: state.user, listOAuthGrants: state.list, revokeOAuthGrant: state.revoke })[key],
}));

vi.mock('@donotdev/core', async (orig) => ({
  ...(await orig<object>()),
  getPlatformEnvVar: (name: string) => (name === 'DNDEV_MCP_PATH' ? state.mcp : undefined),
  formatDate: (date: string) => `DATE(${date.slice(0, 10)})`,
  useTranslation: () => ({
    language: 'fr',
    t: (key: string, values?: Record<string, string>) =>
      values ? `${key}:${Object.values(values).join(',')}` : key,
  }),
}));

const { ConnectedAgents, ConnectedAgentsCard } = await import('../ConnectedAgents');

const GRANTS = [
  { clientId: 'c2', clientName: 'Gemini', clientUri: 'https://gemini.example/app', grantedAt: '2026-12-10T10:00:00Z' },
  { clientId: 'c1', clientName: 'Claude Code', clientUri: null, grantedAt: '2026-12-01T10:00:00Z' },
];

beforeEach(() => {
  state.available = true;
  state.mcp = '/mcp';
  state.user = { id: 'u1' };
  state.list.mockReset().mockResolvedValue(GRANTS);
  state.revoke.mockReset().mockResolvedValue(undefined);
});
afterEach(cleanup);

const renderList = async (node = <ConnectedAgents />) => {
  await act(async () => {
    render(node);
  });
};

describe('ConnectedAgents', () => {
  it('renders nothing without an MCP server or without auth', async () => {
    state.mcp = undefined;
    const { container } = render(<ConnectedAgents />);
    expect(container.innerHTML).toBe('');
    state.mcp = '/mcp';
    state.available = false;
    expect(render(<ConnectedAgentsCard />).container.innerHTML).toBe('');
    expect(state.list).not.toHaveBeenCalled();
  });

  it('lists each agent with its site and the date it was allowed', async () => {
    await renderList();
    expect(screen.getByText('Gemini', { selector: 'div' })).toBeTruthy();
    expect(screen.getByText('gemini.example · templates.connectedAgents.grantedAt:DATE(2026-12-10)')).toBeTruthy();
    expect(screen.getByText('templates.connectedAgents.grantedAt:DATE(2026-12-01)')).toBeTruthy();
  });

  it('disconnects one agent by its client id and drops it from the list', async () => {
    await renderList();
    const button = screen.getByRole('button', { name: /templates.connectedAgents.disconnect\s+Claude Code/ });
    await act(async () => {
      fireEvent.click(button);
    });
    expect(state.revoke).toHaveBeenCalledWith('c1');
    expect(screen.queryByText('Claude Code')).toBeNull();
    expect(screen.getByText('templates.connectedAgents.disconnected:Claude Code')).toBeTruthy();
  });

  it('says so when a disconnect fails, and keeps the agent', async () => {
    state.revoke.mockRejectedValue(new Error('grant not found'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await renderList();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Gemini/ }));
    });
    expect(screen.getByText('Gemini', { selector: 'div' })).toBeTruthy();
    expect(screen.getByText('templates.connectedAgents.disconnectFailed:Gemini')).toBeTruthy();
  });

  it('an empty list says no agent is connected; a failed list is an error, never empty', async () => {
    state.list.mockResolvedValue([]);
    await renderList();
    expect(screen.getByText('templates.connectedAgents.empty')).toBeTruthy();
    cleanup();
    state.list.mockRejectedValue(new Error('oauth server disabled'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await renderList();
    expect(screen.getByText('templates.connectedAgents.loadFailed')).toBeTruthy();
    expect(screen.queryByText('templates.connectedAgents.empty')).toBeNull();
  });

  it('the card variant titles the list with an h2', async () => {
    await renderList(<ConnectedAgentsCard />);
    expect(screen.getByRole('heading', { level: 2, name: /templates.connectedAgents.title/ })).toBeTruthy();
    expect(screen.getByText('Gemini', { selector: 'div' })).toBeTruthy();
  });
});
