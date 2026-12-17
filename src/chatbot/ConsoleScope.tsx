'use client';
// packages/templates/src/chatbot/ConsoleScope.tsx

/**
 * @fileoverview What a console section needs when it renders alone
 * @description Inside `ChatbotConsoleTemplate` a section uses the console's provider. Alone (an
 * app page rendering one section), it brings the console's state (the bot's settings row) and the
 * draft bar (its own « Publish »).
 *
 * @version 0.1.0
 * @since 0.5.0
 * @author AMBROISE PARK Consulting
 */

import type { ReactNode } from 'react';

import { Stack } from '@donotdev/components';

import { BotConsoleProvider, useInsideBotConsole } from './BotConsole';
import { DraftBar } from './DraftBar';

/** Props of a console section exported alone. */
export interface ChatbotSectionProps {
  /** The bot (`AIDefinition.bot`), when the section renders alone: its `ai_*` rows. */
  bot?: string;
  /** The deployed `ai` function, when the section renders alone. Default: `AI_ROUTE.FUNCTION`. */
  functionName?: string;
}

/**
 * The section as it is inside the console, or with its own providers and draft bar.
 *
 * @param props - The bot (required alone), function name, the section
 * @returns The scoped section
 * @throws {Error} Alone without `bot`
 */
export function ConsoleScope({ bot, functionName, children }: ChatbotSectionProps & { children: ReactNode }) {
  if (useInsideBotConsole()) return children;
  if (bot === undefined) throw new Error('[templates] A bot console section rendered alone needs its `bot`');
  return (
    <BotConsoleProvider bot={bot} functionName={functionName}>
      <Stack gap="large">
        <DraftBar />
        {children}
      </Stack>
    </BotConsoleProvider>
  );
}
