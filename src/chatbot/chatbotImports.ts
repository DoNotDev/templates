// packages/templates/src/chatbot/chatbotImports.ts

/**
 * @fileoverview Safe import hub for the @donotdev/ai chatbot admin in templates
 * @description Single module-level import using the proven `import * as` pattern (as
 * `billing/billingImports.ts`). When `@donotdev/ai` is not installed, the bundler aliases it to
 * an empty module: every extraction resolves to `undefined`. The decision is made once at
 * module load.
 *
 * The visual editor (`@donotdev/ai/chatbot/editor`) is not imported here: it carries React Flow
 * (an optional peer of `@donotdev/ai`) and its stylesheet, so `ChatbotEditorTemplate` loads it
 * lazily, only when an app renders that template.
 *
 * @see packages/templates/src/billing/billingImports.ts — same pattern
 * @version 0.1.0
 * @since 0.3.6
 * @author AMBROISE PARK Consulting
 */

import * as chatbotAdminModule from '@donotdev/ai/chatbot/admin';

/** true when @donotdev/ai resolved with real exports */
export const isChatbotModuleAvailable =
  typeof chatbotAdminModule?.ChatConversations === 'function';

// --- Components ---
export const ChatConversations = chatbotAdminModule?.ChatConversations;
export const ChatStats = chatbotAdminModule?.ChatStats;
export const ChatKnowledge = chatbotAdminModule?.ChatKnowledge;
export const ChatPeriodPicker = chatbotAdminModule?.ChatPeriodPicker;

// --- Constants ---
export const CHAT_ADMIN_PERIOD_DAYS = chatbotAdminModule?.CHAT_ADMIN_PERIOD_DAYS;
export const CHAT_CONVERSATION_QUERY = chatbotAdminModule?.CHAT_CONVERSATION_QUERY;
