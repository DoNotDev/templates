/**
 * @fileoverview Chatbot Templates Barrel Exports
 * @description The bot's admin (`@donotdev/ai`) on one page, `ChatbotConsoleTemplate`,
 * in two tabs: Review (what the bot did: figures, conversations, reports, approvals) and Edit (what
 * it says and what it can do), and one report alone (`ChatbotReport`, for the
 * app's own after-sales page), on the framework's data layer: the `ai_*` entities' CRUD and the
 * admin function `ai-admin` through `useQuery` / `useMutation`.
 *
 * @version 0.5.3
 * @since 0.3.6
 * @author AMBROISE PARK Consulting
 */

export { ChatbotConsoleTemplate } from './ChatbotConsoleTemplate';
export type { ChatbotConsoleTemplateProps } from './BotConsole';
export { ChatbotReport } from './Conversation';
export type { ChatbotReportProps } from './Conversation';
