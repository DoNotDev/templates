# Chatbot Templates

Admin page templates of the decision-tree bot (`@donotdev/ai`, guide: `packages/features/ai/guidelines/CHATBOT.md` section 11). The bot is the app's `appConfig.ai.chatbot`.

| Template | Renders | Props |
|----------|---------|-------|
| `ChatbotEditorTemplate` | `ChatTreeEditor` (`@donotdev/ai/chatbot/editor`, loaded lazily: React Flow stays out of other pages; needs `@xyflow/react`) | `title?`, `description?`, `languages?`, `onChange?`, `onPublish?`, `workshop?` (workshop mode, off by default), `source?` (host document source; default: the bot's rows). A new tree starts with one scope line (`scope.1`: what the bot does, required once the tree takes typed text); the tree panel edits the scope lines and the reply overrides (CHATBOT.md section 2) |
| `ChatbotAdminTemplate` | One Section: the period (`ChatPeriodPicker`) in its title row, tabs `ChatConversations` (a conversation opens in a side sheet, each turn's message verbatim as the visitor saw it, whatever the tree became; turns stored before 2026-12-08 read "no longer available") and `ChatStats` (a poor rating opens its conversation). Tab, period and open conversation in the URL (`CHAT_CONVERSATION_QUERY`: `?tab=stats`, `?days=7, 30 or 90`, `?conversation=<id>`) | `userLabel?`, `summary?` |

Without `@donotdev/ai` (aliased to an empty module, `chatbotImports.ts`) each shows the framework's disabled-feature notice; without `ai.chatbot` the component says so.

## Usage

```tsx
// src/pages/ChatbotPage.tsx
import type { PageMeta } from '@donotdev/core';
import { ChatbotAdminTemplate } from '@donotdev/templates';
import { PageContainer } from '@donotdev/ui';

export const meta: PageMeta = { auth: { required: true, role: 'admin' } };

export default function ChatbotPage() {
  return (
    <PageContainer variant="full">
      <ChatbotAdminTemplate />
    </PageContainer>
  );
}
```
