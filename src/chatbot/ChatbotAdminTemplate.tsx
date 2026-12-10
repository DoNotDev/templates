'use client';
// packages/templates/src/chatbot/ChatbotAdminTemplate.tsx

/**
 * @fileoverview Chatbot admin template
 * @description The admin page of the app's bot: one Section, one tab per admin capability the
 * caller may use now (`ai/list`; the server's `when` gates, an admin sees them all), each its
 * generated screen (`CapabilityScreen` of `@donotdev/ui`): the reports (a row opens, « Reply »),
 * the approvals waiting (approve, refuse), the conversations (a row opens its turns), the
 * statistics over the days asked, the FAQ entries (refresh, add, edit, delete). Tabs are titled
 * by the capabilities' texts. The open tab is in the URL (`?tab=<capability>`).
 *
 * @version 0.2.0
 * @since 0.3.7
 * @author AMBROISE PARK Consulting
 */

import { Section, Tabs, Text } from '@donotdev/components';
import { useTranslation } from '@donotdev/core';
import {
  CapabilityScreen,
  CapabilityScreens,
  useCapabilityScreens,
  useLocation,
  useNavigate,
  useSearchParams,
} from '@donotdev/ui';
import type { CapabilityScreenProps } from '@donotdev/ui';

/** URL query naming the open tab (a capability name). */
const TAB_QUERY = 'tab';

/** The admin capabilities' screens, one tab each, in this order. */
export const CHATBOT_ADMIN_SCREENS: readonly CapabilityScreenProps[] = [
  { name: 'reports', rowActions: [{ name: 'reportReply', fixed: ['reportId'] }] },
  {
    name: 'approvals',
    rowActions: [
      { name: 'approve', fixed: ['taskId'] },
      { name: 'refuse', fixed: ['taskId'] },
    ],
  },
  { name: 'conversations', rowActions: [{ name: 'conversation', fixed: ['contextId'] }] },
  { name: 'stats' },
  {
    name: 'faqEntries',
    actions: [{ name: 'faqSync' }, { name: 'faqEntrySave' }],
    rowActions: [
      {
        name: 'faqEntrySave',
        fixed: ['language', 'key'],
        prefill: ['question', 'answer', 'permission', 'actions'],
      },
      { name: 'faqEntryDelete', fixed: ['language', 'key'] },
    ],
  },
];

/** Props of {@link ChatbotAdminTemplate}. */
export interface ChatbotAdminTemplateProps {
  /** The screens, one tab each. Default: {@link CHATBOT_ADMIN_SCREENS}. */
  screens?: readonly CapabilityScreenProps[];
  /** The deployed `ai` function. Default: `AI_ROUTE.FUNCTION`. */
  functionName?: string;
}

/**
 * The bot's admin screens, for an admin page (the page guards admins; the server checks every
 * call anyway). Needs `@donotdev/ai`; without it the disabled-feature notice.
 *
 * @example
 * ```tsx
 * // src/pages/ChatbotPage.tsx
 * import type { PageMeta } from '@donotdev/core';
 * import { ChatbotAdminTemplate } from '@donotdev/templates';
 * import { PageContainer } from '@donotdev/ui';
 *
 * export const meta: PageMeta = { auth: { required: true, role: 'admin' } };
 *
 * export default function ChatbotPage() {
 *   return (
 *     <PageContainer variant="full">
 *       <ChatbotAdminTemplate />
 *     </PageContainer>
 *   );
 * }
 * ```
 *
 * @param props - Screens, function name
 * @returns The page's Section
 */
export function ChatbotAdminTemplate({
  screens = CHATBOT_ADMIN_SCREENS,
  functionName,
}: ChatbotAdminTemplateProps) {
  return (
    <CapabilityScreens functionName={functionName}>
      <ChatbotAdmin screens={screens} />
    </CapabilityScreens>
  );
}

function ChatbotAdmin({ screens }: { screens: readonly CapabilityScreenProps[] }) {
  const { t } = useTranslation('ai');
  const { card } = useCapabilityScreens();
  const query = useSearchParams();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const shown = screens.filter((screen) => card(screen.name));
  if (shown.length === 0) {
    return (
      <Section textAlign="start">
        <Text variant="muted">{t('chatbotAdmin.empty')}</Text>
      </Section>
    );
  }
  const asked = query.get(TAB_QUERY);
  const tab = shown.find((screen) => screen.name === asked)?.name ?? shown[0]!.name;

  const open = (value: string) => {
    const next = new URLSearchParams(query.toString());
    next.set(TAB_QUERY, value);
    navigate(`${pathname}?${next.toString()}`);
  };

  return (
    <Section textAlign="start">
      <Tabs
        variant="secondary"
        justify="start"
        value={tab}
        onValueChange={open}
        items={shown.map((screen) => ({
          value: screen.name,
          label: card(screen.name)!.title,
          content: <CapabilityScreen {...screen} heading={false} />,
        }))}
      />
    </Section>
  );
}
