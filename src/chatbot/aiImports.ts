// packages/templates/src/chatbot/aiImports.ts

/**
 * @fileoverview Safe import hub for @donotdev/ai in the chatbot templates
 * @description Single NAMED import of `@donotdev/ai` (never a namespace: the bundler keeps only
 * what is used). When `@donotdev/ai` is not installed, the framework resolves it to a stand-in
 * exporting these names as `undefined` (Vite: `config/utils/optionalStandIns.js`; Next:
 * `empty.cjs`); the console needs it anyway (its screens reach the server through its transport).
 * `ChatTranscript` is lazy: the widget's views load when the inbox opens a conversation. The
 * `ai_*` entities and the conversations view's read schema (`@donotdev/ai/entities`) are what the
 * console reads and writes through the generated CRUD (the framework's own, unless the app gives
 * its tenants': `useConsoleTarget().entities`).
 *
 * @see ../crud/crudImports.ts — same pattern
 * @version 0.1.0
 * @since 0.5.0
 * @author AMBROISE PARK Consulting
 */

import { ChatTranscript } from '@donotdev/ai';
import { aiConsoleEntities, aiConversationView } from '@donotdev/ai/entities';
import type { AIConsoleEntities } from '@donotdev/ai/entities';

export { ChatTranscript };
export { aiConsoleEntities, aiConversationView };
export type { AIConsoleEntities };
