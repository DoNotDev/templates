# Chatbot Templates

Admin page templates of the decision-tree bot (`@donotdev/ai`, guide: `packages/features/ai/guidelines/CHATBOT.md` section 11). The bot is the app's `appConfig.ai.chatbot`; each template renders an `@donotdev/ai` admin component under a translated title.

| Template | Renders | Props |
|----------|---------|-------|
| `ChatbotEditorTemplate` | `ChatTreeEditor` (`@donotdev/ai/chatbot/editor`, loaded lazily: React Flow stays out of other pages; needs `@xyflow/react`) | `title?`, `description?`, `languages?`, `onChange?`, `onPublish?` |
| `ChatbotConversationsTemplate` | `ChatConversations` | `title?`, `description?`, `userLabel?` |
| `ChatbotStatsTemplate` | `ChatStats` | `title?`, `description?`, `summary?`, `conversationHref?` (links the poor-rating comments to `ChatbotConversationsTemplate`, which opens the conversation named in its URL: `?conversation=<id>&days=7, 30 or 90`) |

Without `@donotdev/ai` (aliased to an empty module, `chatbotImports.ts`) each shows the framework's disabled-feature notice; without `ai.chatbot` the component says so.

## Usage

```tsx
// src/pages/ChatbotStatsPage.tsx
import type { PageMeta } from '@donotdev/core';
import { ChatbotStatsTemplate } from '@donotdev/templates';

export const meta: PageMeta = { auth: { required: true, role: 'admin' } };

export default function ChatbotStatsPage() {
  return <ChatbotStatsTemplate />;
}
```
