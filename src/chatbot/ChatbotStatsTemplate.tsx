'use client';
// packages/templates/src/chatbot/ChatbotStatsTemplate.tsx

/**
 * @fileoverview Chatbot statistics page template
 * @description An admin page of the app's bot (`appConfig.ai.chatbot`): its figures
 * (`ChatStats` of `@donotdev/ai/chatbot/admin`). Without `@donotdev/ai` the framework's
 * disabled-feature notice; without the config entry the component says so.
 *
 * @version 0.1.0
 * @since 0.3.6
 * @author AMBROISE PARK Consulting
 */

import { useTranslation } from '@donotdev/core';
import type { ChatTurnsSummaryOptions } from '@donotdev/ai/chatbot';
import type { ChatStatsProps } from '@donotdev/ai/chatbot/admin';

import { ChatbotTemplateFrame } from './ChatbotTemplateFrame';
import { ChatbotUnavailable } from './ChatbotUnavailable';
import { ChatStats, isChatbotModuleAvailable } from './chatbotImports';

/** Props of {@link ChatbotStatsTemplate}. */
export interface ChatbotStatsTemplateProps {
  /** Page title. Default: `ai:chatbotAdmin.pages.stats`. */
  title?: string;
  /** Text under the title. */
  description?: string;
  /**
   * Summary options. Default: the fallback node of the latest published tree and the contract's
   * actions flagged `handoff`.
   */
  summary?: ChatTurnsSummaryOptions;
  /**
   * Link of a conversation on the app's conversations page, for the poor-rating comments
   * (`ChatStatsProps.conversationHref`), e.g.
   * `(id, days) => \`/admin/chatbot/conversations?conversation=${id}&days=${days}\``.
   */
  conversationHref?: ChatStatsProps['conversationHref'];
}

/**
 * The bot's statistics, for an admin page (the page guards admins; the database's row-level
 * security limits the reads to admins anyway).
 *
 * @example
 * ```tsx
 * // src/pages/ChatbotStatsPage.tsx
 * import type { PageMeta } from '@donotdev/core';
 * import { ChatbotStatsTemplate } from '@donotdev/templates';
 *
 * export const meta: PageMeta = { auth: { required: true, role: 'admin' } };
 *
 * export default function ChatbotStatsPage() {
 *   return <ChatbotStatsTemplate />;
 * }
 * ```
 *
 * @param props - Title, description, summary options
 * @returns The page content
 */
export function ChatbotStatsTemplate({
  title,
  description,
  summary,
  conversationHref,
}: ChatbotStatsTemplateProps) {
  const { t } = useTranslation('ai');
  if (!isChatbotModuleAvailable || !ChatStats) return <ChatbotUnavailable />;
  return (
    <ChatbotTemplateFrame
      title={title ?? t('chatbotAdmin.pages.stats')}
      description={description}
    >
      <ChatStats summary={summary} conversationHref={conversationHref} />
    </ChatbotTemplateFrame>
  );
}
