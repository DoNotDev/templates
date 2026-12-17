// packages/templates/src/chatbot/aiTestImports.ts

/**
 * @fileoverview Safe import hub for @donotdev/ai in the console's test pane
 * @description Named imports only (stand-ins when `@donotdev/ai` is not installed:
 * `config/utils/optionalStandIns.js`), re-exported, nothing else (a hub with a local of its own
 * keeps every name in the first load under Turbopack). Imported by the test pane alone
 * (`ChatbotTestPane`, loaded when the Test section opens): the store factory, the transport and
 * the panel stay out of the console's first load. `aiImports.ts` is the other sections' hub.
 *
 * @see ./aiImports.ts — same pattern
 * @version 0.1.0
 * @since 0.5.0
 * @author AMBROISE PARK Consulting
 */

import { ChatbotRuntimeProvider } from '@donotdev/ai';
import { chatbotRuntimeOf, createCallableTransport, createChatbotStore } from '@donotdev/ai/chatbot';
import { InlineChatPanel } from '@donotdev/ai/chatbot/react';

export { ChatbotRuntimeProvider, chatbotRuntimeOf, createCallableTransport, createChatbotStore, InlineChatPanel };
