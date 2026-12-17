// packages/templates/src/chatbot/index.ts

/**
 * @fileoverview Chatbot Templates Barrel Exports
 * @description The bot's admin console (`@donotdev/ai`, decision
 * `docs/decisions/2026-12-13-ai-admin-console.html`): `ChatbotConsoleTemplate` and each of its
 * sections alone (overview, inbox, script, texts, capabilities, test, history), one report alone
 * (`ChatbotReport`, for the app's own after-sales page), on the framework's data
 * layer: the `ai_*` entities' CRUD and the admin function `ai-admin` through `useQuery` / `useMutation`.
 *
 * @version 0.4.0
 * @since 0.3.6
 * @author AMBROISE PARK Consulting
 */

export { ChatbotConsoleTemplate } from './ChatbotConsoleTemplate';
export type { ChatbotConsoleTemplateProps } from './ChatbotConsoleTemplate';
export { ChatbotOverviewSection } from './ChatbotOverviewSection';
export { ChatbotInboxSection, ChatbotReport } from './ChatbotInboxSection';
export type { ChatbotReportProps } from './ChatbotInboxSection';
export { ChatbotScriptSection } from './ChatbotScriptSection';
export { ChatbotTextsSection } from './ChatbotTextsSection';
export { ChatbotCapabilitiesSection } from './ChatbotCapabilitiesSection';
export { ChatbotTestSection } from './ChatbotTestSection';
export { ChatbotHistorySection } from './ChatbotHistorySection';
export type { ChatbotSectionProps } from './ConsoleScope';
export { CHATBOT_CONSOLE_SECTIONS } from './consoleModel';
export type { ChatbotConsoleSection } from './consoleModel';
