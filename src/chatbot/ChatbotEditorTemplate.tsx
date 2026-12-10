'use client';
// packages/templates/src/chatbot/ChatbotEditorTemplate.tsx

/**
 * @fileoverview Chatbot editor page template
 * @description The bot's settings, for an admin page: the draft and the published settings
 * (`botSettings`), « Save draft » (`botSettingsSave`, its form prefilled from the draft) and
 * « Publish » (`botSettingsPublish`), each the generated screen of its capability
 * (`CapabilityScreen` of `@donotdev/ui`), titled by the capabilities' texts. Needs
 * `@donotdev/ai`; without it the disabled-feature notice.
 *
 * @version 0.2.0
 * @since 0.3.6
 * @author AMBROISE PARK Consulting
 */

import { Section } from '@donotdev/components';
import { useTranslation } from '@donotdev/core';
import { CapabilityScreen, CapabilityScreens } from '@donotdev/ui';
import type { CapabilityLink } from '@donotdev/ui';

/** The bot settings' fields the save form is prefilled with, from the draft. */
const SETTINGS_FIELDS = ['disabled', 'approval', 'texts', 'retentionDays'] as const;

/** The editor's actions on the settings: save the draft, publish it. */
const EDITOR_ACTIONS: readonly CapabilityLink[] = [
  { name: 'botSettingsSave', from: 'draft', prefill: SETTINGS_FIELDS },
  { name: 'botSettingsPublish' },
];

/** Props of {@link ChatbotEditorTemplate}. */
export interface ChatbotEditorTemplateProps {
  /** Page title. Default: `ai:chatbotAdmin.pages.editor`. */
  title?: string;
  /** The deployed `ai` function. Default: `AI_ROUTE.FUNCTION`. */
  functionName?: string;
}

/**
 * The bot's settings editor, for an admin page (the page guards admins; the server checks every
 * call anyway).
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
 * @param props - Title, function name
 * @returns The page's Section
 */
export function ChatbotEditorTemplate({ title, functionName }: ChatbotEditorTemplateProps) {
  const { t } = useTranslation('ai');
  return (
    <Section title={title ?? t('chatbotAdmin.pages.editor')} titleVariant="heading" textAlign="start">
      <CapabilityScreens functionName={functionName}>
        <CapabilityScreen name="botSettings" heading={false} actions={EDITOR_ACTIONS} />
      </CapabilityScreens>
    </Section>
  );
}
