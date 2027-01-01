# Chatbot Templates

The bot's admin page (`@donotdev/ai`, guide: `packages/features/ai/guidelines/CHATBOT.md`): `ChatbotConsoleTemplate`, two tabs. The app's admins have all of it. **With one bot per tenant, the tenant changes what its bot says, the app's super role what it can do.**

| Tab | For | Shows |
|-----|-----|-------|
| **Review**: what did the bot do? | admin, or any member of the bot's tenant (role `user`: this alone, without tabs) | Tiles, each the count of the conversations it filters the list on: all, off topic, 👎, with a report. The requests waiting for approval, when there are any. The buttons used most over 30 days. The conversations, account last; those where nothing was typed are hidden unless a filter asks for them. A row opens the conversation in a sheet: the transcript as the visitor saw it, « Fix » (the answer's form prefilled with their words) and « Done » under an answer that was wrong or missing, its reports with « Reply », its requests with approve / refuse |
| **Edit**: change what the bot says | admin, or an `admin` of the bot's tenant | The answers (`ai_faq_entries`, live once saved, « Refresh from the site » when the app gives `faqSync`), the buttons' labels, every text with « back to default »; the draft bar with « Publish » and its note (a tenant's `admin` publishes the texts alone) |
| | who sets the bot up (admin; on a tenant's bot, super) | Also where buttons lead (welcome, scope, an answer's), Actions (each capability on or off and its approval mode), the history and « Restore into the draft », the test chat beside the tabs when `botCapabilities` says `canTest` |

| Other export | For | Shows |
|--------|-----|-------|
| `ChatbotReport` | admin | One report outside these pages, on the app's own (an after-sales claim): what was sent, its photos, the reply (`reportId`) |

Props (`ChatbotConsoleTemplateProps`): `bot`, `functionName?`, `entities?` (an app with one bot per tenant: `tenantAIEntities`; the page then calls `ai/<bot>` and `ai-admin/<bot>`). What a caller may do is read on the entities with `callerMay` and `isFieldEditable`, and enforced by the server from the same rule, `AI_TENANT_ACCESS`.

The page guards its role; the admin function and the entities' access check every read and write. What the page hides from a caller is refused by the server too.

## How it reads and writes

- **Rows**: the `ai_*` entities' generated CRUD (`useCrudListSafe` / `useCrudDocSafe` / `useCrudSafe`, `EntityList`, `EntityFormRenderer`). The bot is its `ai_bots` row, read once: an edit is merged into its `draft` and saved whole, as an update with the row's `updatedAt`; one over a newer row is refused and the current row shown. A tenant's `admin` cannot write that row: their texts go through `botTextsSave` and `botTextsPublish`.
- **Conversations**: the `ai_conversations` view (`useReport`, `aiConversationView`). Tiles and list are where clauses on it.
- **Operations**: the admin function `ai-admin` (`useAIAdmin` on `useQuery`, `useAIAdminWrite` on `useMutation`, never retried, one idempotency key per press).
- **State**: what is open or filtered is in the URL (`useQueryParams`): `view` (`review`, the default, or `edit`); Review `conversation, fix, capability, rating, outcome, reported, clicks, from, until, search, page`; Edit `tab` and the open item of each. A page can link to one: `/assistant?conversation=<id>`.
- **Loading**: `<Spinner overlay />` until the first data. Without `@donotdev/ai`: the framework's disabled-feature notice. Without `@donotdev/crud` (or its storage refused by the visitor): nothing.

The account's e-mail needs the app's `list-auth-users` function (`useAuthSafe('users')`); « signed in » shows when it is not known (a tenant's members may not list the accounts), nothing for a guest.

## Usage

```tsx
// src/pages/AssistantPage.tsx
import type { PageMeta } from '@donotdev/core';
import { ChatbotConsoleTemplate } from '@donotdev/templates';
import { PageContainer } from '@donotdev/ui';

export const meta: PageMeta = { auth: { required: true, role: 'admin' } };

export default function AssistantPage() {
  return (
    <PageContainer variant="full">
      <ChatbotConsoleTemplate bot="shop" />
    </PageContainer>
  );
}
```

Files: `consoleModel.ts` (view types and pure rules; the wire contract is `@donotdev/core` `types/src/ai/admin.ts`, imported, never copied), `BotConsole.tsx` (the bot's row, the admin function's reads and writes), `ReviewView.tsx` with `Conversation.tsx`, `EditView.tsx` with one file per tab, `DraftBar.tsx`, `VersionHistory.tsx`, `TextEditor.tsx`, `ScriptButtons.tsx`, `ChatbotTestPane.tsx` (its own chunk; `testModel.ts`, `aiTestImports.ts`), `aiImports.ts`.
