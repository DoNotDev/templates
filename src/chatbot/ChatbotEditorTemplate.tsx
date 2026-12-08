'use client';
// packages/templates/src/chatbot/ChatbotEditorTemplate.tsx

/**
 * @fileoverview Chatbot editor page template
 * @description An admin page of the app's bot (`appConfig.ai.chatbot`): the visual tree editor
 * (`ChatTreeEditor` of `@donotdev/ai/chatbot/editor`), loaded lazily (React Flow and its
 * stylesheet stay out of every other page). Without `@donotdev/ai` the framework's
 * disabled-feature notice; without the config entry the editor says so.
 *
 * @version 0.1.0
 * @since 0.3.6
 * @author AMBROISE PARK Consulting
 */

import { lazy, Suspense } from 'react';

import { Spinner } from '@donotdev/components';
import { useTranslation } from '@donotdev/core';
import type { ChatTreeEditorProps } from '@donotdev/ai/chatbot/editor';

import { ChatbotTemplateFrame } from './ChatbotTemplateFrame';
import { ChatbotUnavailable } from './ChatbotUnavailable';
import { isChatbotModuleAvailable } from './chatbotImports';

// The editor's chunk (React Flow): loaded only when this template renders.
const ChatTreeEditor = lazy(() =>
  import('@donotdev/ai/chatbot/editor').then((m) => ({
    default: m.ChatTreeEditor,
  }))
);

/** Props of {@link ChatbotEditorTemplate}: the editor's own props plus the page text. */
export interface ChatbotEditorTemplateProps extends ChatTreeEditorProps {
  /** Page title. Default: `ai:chatbotAdmin.pages.editor`. */
  title?: string;
  /** Text under the title. */
  description?: string;
}

/**
 * The bot's visual editor, for an admin page (the page guards admins; the database's row-level
 * security limits the writes to admins anyway). Needs `@xyflow/react` in the admin app.
 *
 * @example
 * ```tsx
 * // src/pages/ChatbotEditorPage.tsx
 * import type { PageMeta } from '@donotdev/core';
 * import { ChatbotEditorTemplate } from '@donotdev/templates';
 *
 * export const meta: PageMeta = { auth: { required: true, role: 'admin' } };
 *
 * export default function ChatbotEditorPage() {
 *   return <ChatbotEditorTemplate />;
 * }
 * ```
 *
 * @param props - Title, description, editor props (`languages`, `onChange`, `onPublish`,
 * `workshop`: workshop mode, off by default; `source`: host document source)
 * @returns The page content
 */
export function ChatbotEditorTemplate({
  title,
  description,
  ...editor
}: ChatbotEditorTemplateProps) {
  const { t } = useTranslation('ai');
  if (!isChatbotModuleAvailable) return <ChatbotUnavailable />;
  return (
    <ChatbotTemplateFrame
      title={title ?? t('chatbotAdmin.pages.editor')}
      description={description}
    >
      <Suspense fallback={<Spinner />}>
        <ChatTreeEditor {...editor} />
      </Suspense>
    </ChatbotTemplateFrame>
  );
}
