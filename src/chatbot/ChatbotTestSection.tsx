'use client';
// packages/templates/src/chatbot/ChatbotTestSection.tsx

/**
 * @fileoverview The console's Test section: the real widget, as a persona, beside its debug
 * @description Try the bot before publishing (decision
 * `docs/decisions/2026-12-13-ai-admin-console.html` D7, D19): the widget's own panel runs on a
 * store of its own, as a chosen persona, on the draft or the published settings, beside a debug
 * panel per turn. The admin's own live chat is untouched. The pane (`ChatbotTestPane`: the
 * widget's panel, its store and the debug panel) is its own chunk, loaded when the section opens.
 *
 * @version 0.1.0
 * @since 0.5.0
 * @author AMBROISE PARK Consulting
 */

import { lazy, Suspense } from 'react';

import { Spinner, Stack } from '@donotdev/components';
import { useTranslation } from '@donotdev/core';

import { ConsoleHeading, useTestPersonas } from './BotConsole';
import { ConsoleScope } from './ConsoleScope';
import type { ChatbotSectionProps } from './ConsoleScope';

/** The test pane, loaded when the section first renders (nothing warms it ahead: no preload). */
const ChatbotTestPane = lazy(() => import('./ChatbotTestPane'));

/**
 * The bot's test: the real widget as a persona, on the draft or the published settings, beside
 * the debug of each turn. In `ChatbotConsoleTemplate`, or alone on an admin page. Renders only
 * for a tester (`botCapabilities`' `canTest`; nothing otherwise, and until known).
 *
 * @param props - The bot and the `ai` function when alone
 * @returns The section
 */
export function ChatbotTestSection({ bot, functionName }: ChatbotSectionProps) {
  return (
    <ConsoleScope bot={bot} functionName={functionName}>
      <Test />
    </ConsoleScope>
  );
}

function Test() {
  const { t } = useTranslation('ai');
  const personas = useTestPersonas();
  // shown only to a tester (`canTest`): the server refuses the test mode to anyone else
  if (personas === null) return null;
  return (
    <Stack gap="large">
      <ConsoleHeading
        title={t('chatbotAdmin.console.sections.test')}
        description={t('chatbotAdmin.console.descriptions.test')}
      />
      <Suspense fallback={<Spinner overlay />}>
        <ChatbotTestPane personas={personas} />
      </Suspense>
    </Stack>
  );
}
