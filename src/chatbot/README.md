# Chatbot Templates

Admin page templates of the chatbot (`@donotdev/ai`, guide: `packages/features/ai/guidelines/CHATBOT.md`). Every screen is generated from a capability's schemas by `CapabilityScreen` (`@donotdev/ui`): a read capability is a list (paged, « Load more ») or a detail, a write capability a form called with an idempotency key. Titles, descriptions and option labels are the capabilities' texts (`describe`). A screen shows only what `ai/list` returns for the caller (the server's `when`); every call goes through the `ai` function, never to a table.

| Template | Renders | Props |
|----------|---------|-------|
| `ChatbotAdminTemplate` | One Section, one tab per admin capability the caller may use (`CHATBOT_ADMIN_SCREENS`): `reports` (row: `reportReply`), `approvals` (row: `approve`, `refuse`), `conversations` (row: `conversation`), `stats`, `faqEntries` (`faqSync`, `faqEntrySave`; row: `faqEntrySave`, `faqEntryDelete`). Open tab in the URL (`?tab=<capability>`) | `screens?`, `functionName?` |
| `ChatbotEditorTemplate` | The bot settings (`botSettings`: draft and published), « Save draft » (`botSettingsSave`, prefilled from the draft) and « Publish » (`botSettingsPublish`) | `title?`, `functionName?` |

Without `@donotdev/ai` (aliased to an empty module, `@donotdev/ui` `ai/aiImports.ts`) each shows the framework's disabled-feature notice.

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

An app's own capability gets the same screen: `<CapabilityScreens><CapabilityScreen name="orders" /></CapabilityScreens>`.
