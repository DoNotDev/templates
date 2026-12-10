// @vitest-environment happy-dom
/**
 * @fileoverview Chatbot admin templates
 * @description The templates compose the capability screens: the admin page one tab per admin
 * capability the caller may use (listed), titled by its card, the URL's tab open, with the
 * screens' links; the editor the bot settings with save and publish.
 */

import { render, screen } from '@testing-library/react';
import { createElement } from 'react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

const listed = new Set(['reports', 'conversations', 'faqEntries']);

vi.mock('@donotdev/core', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock('@donotdev/components', () => {
  const Section = (p: { title?: string; children?: ReactNode }) =>
    createElement('section', null, p.title ? createElement('h2', null, p.title) : null, p.children);
  const Tabs = (p: { value: string; items: { value: string; label: string; content: ReactNode }[] }) =>
    createElement('div', null, ...p.items.map((item) =>
      createElement('div', { key: item.value }, `tab:${item.label}`, item.value === p.value ? item.content : null)));
  const Text = (p: { children?: ReactNode }) => createElement('p', null, p.children);
  return { Section, Tabs, Text };
});
vi.mock('@donotdev/ui', () => ({
  CapabilityScreens: (p: { children?: ReactNode }) => createElement('div', null, p.children),
  useCapabilityScreens: () => ({
    card: (name: string) => (listed.has(name) ? { name, title: `${name} title` } : undefined),
  }),
  CapabilityScreen: (p: { name: string; actions?: { name: string }[]; rowActions?: { name: string }[] }) =>
    createElement('p', null, `screen:${p.name}:${(p.actions ?? []).map((a) => a.name).join(',')}:${(p.rowActions ?? []).map((a) => a.name).join(',')}`),
  useLocation: () => ({ pathname: '/chatbot' }),
  useNavigate: () => () => {},
  useSearchParams: () => new URLSearchParams('tab=faqEntries'),
}));

describe('chatbot templates', () => {
  it('admin: one tab per listed admin capability, titled by its card; the URL tab open', async () => {
    const { ChatbotAdminTemplate } = await import('../chatbot');
    render(createElement(ChatbotAdminTemplate));
    expect(screen.getByText('tab:reports title')).toBeTruthy();
    expect(screen.getByText('tab:conversations title')).toBeTruthy();
    // not listed for this caller: no tab
    expect(screen.queryByText('tab:approvals title')).toBeNull();
    expect(screen.queryByText('tab:stats title')).toBeNull();
    expect(screen.getByText('screen:faqEntries:faqSync,faqEntrySave:faqEntrySave,faqEntryDelete')).toBeTruthy();
    expect(screen.queryByText(/^screen:reports/)).toBeNull();
  });

  it('editor: the bot settings with save and publish, under the page title', async () => {
    const { ChatbotEditorTemplate } = await import('../chatbot');
    render(createElement(ChatbotEditorTemplate));
    expect(screen.getByText('chatbotAdmin.pages.editor')).toBeTruthy();
    expect(screen.getByText('screen:botSettings:botSettingsSave,botSettingsPublish:')).toBeTruthy();
  });
});
