'use client';
// packages/templates/src/chatbot/ChatbotAdminTemplate.tsx

/**
 * @fileoverview Chatbot admin template (conversations, statistics, knowledge)
 * @description The admin page of the app's bot (`appConfig.ai.chatbot`): one Section, the period
 * (7, 30 or 90 days) at the end of its title row, three tabs: the conversations
 * (`ChatConversations`, one opens in a side sheet), the statistics (`ChatStats`; a poor rating's
 * row opens its conversation in the first tab) and the knowledge base (`ChatKnowledge`: « Refresh
 * knowledge » and its entries). The tab, the period and the open conversation are in the URL
 * (`CHAT_CONVERSATION_QUERY`: `?tab=stats|knowledge`, `?days=7|30|90`, `?conversation=<id>`), so a link
 * opens the page on any of them.
 *
 * @version 0.1.0
 * @since 0.3.7
 * @author AMBROISE PARK Consulting
 */

import { Section, Tabs } from '@donotdev/components';
import { useTranslation } from '@donotdev/core';
import type { ChatTurnsSummaryOptions } from '@donotdev/ai/chatbot';
import type { ChatAdminPeriodDays } from '@donotdev/ai/chatbot/admin';
import { useLocation, useNavigate, useSearchParams } from '@donotdev/ui';

import { ChatbotUnavailable } from './ChatbotUnavailable';
import {
  CHAT_ADMIN_PERIOD_DAYS,
  CHAT_CONVERSATION_QUERY,
  ChatConversations,
  ChatKnowledge,
  ChatPeriodPicker,
  ChatStats,
  isChatbotModuleAvailable,
} from './chatbotImports';

/** Period shown when the URL names none, in days. */
const DEFAULT_DAYS: ChatAdminPeriodDays = 30;

/** `?tab=` values of the statistics and knowledge tabs (the conversations tab has no `tab` query). */
const STATS_TAB = 'stats';
const KNOWLEDGE_TAB = 'knowledge';
const CONVERSATIONS_TAB = 'conversations';

/** Props of {@link ChatbotAdminTemplate}. */
export interface ChatbotAdminTemplateProps {
  /** Shown for a login (`userId`), e.g. its e-mail from the app's user list. Default: the start of the id. */
  userLabel?: (userId: string) => string;
  /**
   * Summary options of the statistics. Default: the contract's actions flagged `handoff`.
   */
  summary?: ChatTurnsSummaryOptions;
}

/**
 * The bot's conversations and statistics, for an admin page (the page guards admins; the
 * database's row-level security limits the reads to admins anyway).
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
 * @param props - Login labels, summary options
 * @returns The page's Section
 */
export function ChatbotAdminTemplate(props: ChatbotAdminTemplateProps) {
  if (
    !isChatbotModuleAvailable ||
    !ChatConversations ||
    !ChatStats ||
    !ChatPeriodPicker ||
    !ChatKnowledge
  ) {
    return <ChatbotUnavailable />;
  }
  return <ChatbotAdmin {...props} />;
}

function ChatbotAdmin({ userLabel, summary }: ChatbotAdminTemplateProps) {
  const { t } = useTranslation('ai');
  const query = useSearchParams();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const keys = CHAT_CONVERSATION_QUERY;
  const askedTab = query.get(keys.tab);
  const tab = askedTab === STATS_TAB || askedTab === KNOWLEDGE_TAB ? askedTab : CONVERSATIONS_TAB;
  const asked = Number(query.get(keys.days));
  const days = CHAT_ADMIN_PERIOD_DAYS.find((d) => d === asked) ?? DEFAULT_DAYS;
  const conversationId = query.get(keys.conversation);

  /** Sets (string) or removes (null) URL query values, in one navigation. */
  const go = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(query.toString());
    for (const [key, value] of Object.entries(patch)) {
      if (value === null) next.delete(key);
      else next.set(key, value);
    }
    const search = next.toString();
    navigate(search ? `${pathname}?${search}` : pathname);
  };

  return (
    <Section
      textAlign="start"
      actions={
        <ChatPeriodPicker
          days={days}
          onChange={(next) => go({ [keys.days]: String(next), [keys.conversation]: null })}
        />
      }
    >
      <Tabs
        variant="secondary"
        justify="start"
        value={tab}
        onValueChange={(value) => go({ [keys.tab]: value === CONVERSATIONS_TAB ? null : value })}
        items={[
          {
            value: CONVERSATIONS_TAB,
            label: t('chatbotAdmin.tabs.conversations'),
            content: (
              <ChatConversations
                days={days}
                conversationId={conversationId}
                onConversationChange={(id) => go({ [keys.conversation]: id })}
                userLabel={userLabel}
              />
            ),
          },
          {
            value: STATS_TAB,
            label: t('chatbotAdmin.tabs.stats'),
            content: (
              <ChatStats
                days={days}
                summary={summary}
                onOpenConversation={(id) => go({ [keys.tab]: null, [keys.conversation]: id })}
              />
            ),
          },
          {
            value: KNOWLEDGE_TAB,
            label: t('chatbotAdmin.tabs.knowledge'),
            content: <ChatKnowledge />,
          },
        ]}
      />
    </Section>
  );
}
