// @vitest-environment happy-dom
/**
 * @fileoverview Chatbot admin templates
 * @description With @donotdev/ai the templates render its admin components with their props
 * (the admin page: period picker and three tabs; the editor under a translated title); without it
 * (the bundler's empty module) the disabled-feature notice.
 */

import { render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@donotdev/core', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock('@donotdev/components', () => {
  const Section = (p: { title?: string; actions?: unknown; children?: unknown }) =>
    createElement('section', null, createElement('h2', null, p.title), p.actions as never, p.children as never);
  const pass = (p: { children?: unknown }) => createElement('div', null, p.children as never);
  const Tabs = (p: { value: string; items: { value: string; label: string; content: unknown }[] }) =>
    createElement('div', null, ...p.items.map((item) =>
      createElement('div', { key: item.value }, item.label, item.value === p.value ? (item.content as never) : null)));
  return { Section, Stack: pass, Tabs, Text: pass, Spinner: () => null };
});
vi.mock('@donotdev/ui', () => ({
  FeatureDisabled: (p: { featureName: string }) =>
    createElement('p', null, `disabled:${p.featureName}`),
  useLocation: () => ({ pathname: '/conversations' }),
  useNavigate: () => () => {},
  useSearchParams: () => new URLSearchParams('days=7&conversation=c1'),
}));

describe('chatbot templates', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.doUnmock('@donotdev/ai/chatbot/admin');
    vi.doUnmock('@donotdev/ai/chatbot/editor');
  });

  it('render the admin components with their props', async () => {
    vi.doMock('@donotdev/ai/chatbot/admin', () => ({
      CHAT_ADMIN_PERIOD_DAYS: [7, 30, 90],
      CHAT_CONVERSATION_QUERY: { tab: 'tab', conversation: 'conversation', days: 'days' },
      ChatConversations: (p: { days: number; conversationId: string | null; userLabel?: (id: string) => string }) =>
        createElement('p', null, `conversations:${p.days}:${p.conversationId}:${p.userLabel?.('u1') ?? ''}`),
      ChatStats: (p: { summary?: { fallbackNodeId?: string } }) =>
        createElement('p', null, `stats:${p.summary?.fallbackNodeId ?? ''}`),
      ChatPeriodPicker: (p: { days: number }) => createElement('p', null, `period:${p.days}`),
      ChatKnowledge: () => createElement('p', null, 'knowledge'),
    }));
    vi.doMock('@donotdev/ai/chatbot/editor', () => ({
      ChatTreeEditor: (p: { languages?: string[] }) =>
        createElement('p', null, `editor:${p.languages?.join(',') ?? ''}`),
    }));
    const { ChatbotAdminTemplate, ChatbotEditorTemplate } = await import('../chatbot');
    render(
      createElement('div', null,
        createElement(ChatbotAdminTemplate, {
          userLabel: (id: string) => `mail-${id}`,
          summary: { fallbackNodeId: 'sorry' },
        }),
        createElement(ChatbotEditorTemplate, { languages: ['fr', 'en'] })
      )
    );
    // The URL names the period and the conversation; no `tab`: the conversations tab.
    expect(screen.getByText('period:7')).toBeTruthy();
    expect(screen.getByText('conversations:7:c1:mail-u1')).toBeTruthy();
    expect(screen.getByText('chatbotAdmin.tabs.stats')).toBeTruthy();
    expect(screen.getByText('chatbotAdmin.tabs.knowledge')).toBeTruthy();
    expect(screen.queryByText('stats:sorry')).toBeNull();
    expect(await screen.findByText('editor:fr,en')).toBeTruthy();
  });

  it('without @donotdev/ai: the disabled-feature notice', async () => {
    vi.doMock('@donotdev/ai/chatbot/admin', () => ({
      ChatConversations: undefined,
      ChatStats: undefined,
      ChatPeriodPicker: undefined,
      ChatKnowledge: undefined,
      CHAT_ADMIN_PERIOD_DAYS: undefined,
      CHAT_CONVERSATION_QUERY: undefined,
    }));
    const { ChatbotAdminTemplate, ChatbotEditorTemplate } = await import('../chatbot');
    render(
      createElement('div', null,
        createElement(ChatbotAdminTemplate),
        createElement(ChatbotEditorTemplate)
      )
    );
    expect(screen.getAllByText('disabled:chatbotAdmin.unavailable.feature')).toHaveLength(2);
  });
});
