'use client';
// packages/templates/src/chatbot/ChatbotConversationsTemplate.tsx

/**
 * @fileoverview Chatbot conversations page template
 * @description An admin page of the app's bot (`appConfig.ai.chatbot`): its recorded
 * conversations (`ChatConversations` of `@donotdev/ai/chatbot/admin`). Without `@donotdev/ai`
 * the framework's disabled-feature notice; without the config entry the component says so.
 *
 * @version 0.1.0
 * @since 0.3.6
 * @author AMBROISE PARK Consulting
 */

import { useTranslation } from '@donotdev/core';

import { ChatbotTemplateFrame } from './ChatbotTemplateFrame';
import { ChatbotUnavailable } from './ChatbotUnavailable';
import { ChatConversations, isChatbotModuleAvailable } from './chatbotImports';

/** Props of {@link ChatbotConversationsTemplate}. */
export interface ChatbotConversationsTemplateProps {
  /** Page title. Default: `ai:chatbotAdmin.pages.conversations`. */
  title?: string;
  /** Text under the title. */
  description?: string;
  /** Shown for a login (`userId`), e.g. its e-mail from the app's user list. Default: the start of the id. */
  userLabel?: (userId: string) => string;
}

/**
 * The bot's conversations, for an admin page (the page guards admins; the database's row-level
 * security limits the reads to admins anyway).
 *
 * @example
 * ```tsx
 * // src/pages/ChatbotConversationsPage.tsx
 * import type { PageMeta } from '@donotdev/core';
 * import { ChatbotConversationsTemplate } from '@donotdev/templates';
 *
 * export const meta: PageMeta = { auth: { required: true, role: 'admin' } };
 *
 * export default function ChatbotConversationsPage() {
 *   return <ChatbotConversationsTemplate />;
 * }
 * ```
 *
 * @param props - Title, description, login labels
 * @returns The page content
 */
export function ChatbotConversationsTemplate({
  title,
  description,
  userLabel,
}: ChatbotConversationsTemplateProps) {
  const { t } = useTranslation('ai');
  if (!isChatbotModuleAvailable || !ChatConversations) return <ChatbotUnavailable />;
  return (
    <ChatbotTemplateFrame
      title={title ?? t('chatbotAdmin.pages.conversations')}
      description={description}
    >
      <ChatConversations userLabel={userLabel} />
    </ChatbotTemplateFrame>
  );
}
