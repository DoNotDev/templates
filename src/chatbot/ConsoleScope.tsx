'use client';
// packages/templates/src/chatbot/ConsoleScope.tsx

/**
 * @fileoverview What a console section needs when it renders alone
 * @description Inside `ChatbotConsoleTemplate` a section uses the console's provider. Alone (an
 * app page rendering one section), it brings the console's state (the bot's settings row), the
 * draft bar (its own « Publish ») and the navigation to the other sections: the app's pages of
 * them (`paths`), so a KPI, a refusal or a capability's texts link to the page showing them.
 *
 * @version 0.2.0
 * @since 0.5.0
 * @author AMBROISE PARK Consulting
 */

import type { ReactNode } from 'react';

import { Stack } from '@donotdev/components';
import { useNavigate } from '@donotdev/ui';

import type { AIConsoleEntities } from './aiImports';
import { BotConsoleProvider, ConsoleNavProvider, consoleGo, useInsideBotConsole } from './BotConsole';
import type { ChatbotConsoleSection } from './consoleModel';
import { DraftBar } from './DraftBar';

/** Props of a console section exported alone. */
export interface ChatbotSectionProps {
  /** The bot (`AIDefinition.bot`), when the section renders alone: its `ai_*` rows. */
  bot?: string;
  /** The deployed `ai` function, when the section renders alone. Default: `AI_ROUTE.FUNCTION`. */
  functionName?: string;
  /** The `ai_*` entities, when the section renders alone in a tenant app (`tenantAIEntities`). */
  entities?: AIConsoleEntities;
  /**
   * Where the app shows each section, when the section renders alone: its page's path
   * (`{ inbox: '/clients/abc/inbox', texts: '/clients/abc/texts' }`). A link to another section
   * (a KPI, a refusal, a capability's texts) opens its page, with the section's URL parameters;
   * a section without a path gets no link.
   */
  paths?: Partial<Readonly<Record<ChatbotConsoleSection, string>>>;
}

/**
 * The section as it is inside the console, or with its own providers, draft bar and navigation.
 *
 * @param props - The bot (required alone), function name, entities, the sections' pages, the section
 * @returns The scoped section
 * @throws {Error} Alone without `bot`
 */
export function ConsoleScope({ bot, functionName, entities, paths, children }: ChatbotSectionProps & { children: ReactNode }) {
  const navigate = useNavigate();
  if (useInsideBotConsole()) return children;
  if (bot === undefined) throw new Error('[templates] A bot console section rendered alone needs its `bot`');
  const href = (section: ChatbotConsoleSection, params: Readonly<Record<string, string>> = {}) => {
    const path = paths?.[section];
    if (path === undefined) return undefined;
    const query = new URLSearchParams(params).toString();
    return query ? `${path}?${query}` : path;
  };
  return (
    <BotConsoleProvider bot={bot} functionName={functionName} entities={entities}>
      <ConsoleNavProvider value={consoleGo(href, navigate)}>
        <Stack gap="large">
          <DraftBar />
          {children}
        </Stack>
      </ConsoleNavProvider>
    </BotConsoleProvider>
  );
}
