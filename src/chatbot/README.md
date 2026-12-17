# Chatbot Templates

The bot's admin console (`@donotdev/ai`, guide: `packages/features/ai/guidelines/CHATBOT.md`; decisions `docs/decisions/2026-12-13-ai-admin-console.html`, `docs/decisions/2026-12-14-ai-console-overview.html`). An admin app on the framework's data layer, never a client of its own (`BotConsole.tsx`):

- **Rows**: the `ai_*` entities' generated CRUD (`@donotdev/ai/entities`): `useCrudList` / `useCrudDoc` / `useCrud` and the `@donotdev/ui` renderers (`EntityList`, `EntityFormRenderer`), with their loading, errors (`CrudLoadError`), paging, cache and refresh. The bot's settings are its `ai_bots` row, read once for every section: an edit is merged into the whole draft (`applyDraftEdits`) and saved as a CRUD update with the row's `updatedAt` (the CRUD's stale-write check: an admin saving over another's newer draft is refused and sees the current one); the CRUD checks it whole (`BotSettingsSchema`). The conversations are the `ai_conversations` view (`useReport`, `aiConversationView`).
- **Operations**: the admin function `ai-admin` (`POST ai-admin/<operation>`, the app's callable provider): `useAIAdmin` (`useQuery`, key `['ai-admin', operation, args, language]`) for `stats`, `botTexts`, `botScript`, `botCapabilities`; `useAIAdminWrite` (`useMutation`, `retry: false`, one idempotency key per press) for `botSettingsPublish`, `botSettingsRestore`, `approve`, `refuse`, `reportReply`, `unansweredHandled`, which then reads the admin function's answers and the CRUD collections it changed again.
- **Loading**: `<Spinner overlay />` until the page's (a section's) first data, then the whole frame; a filter or period change keeps the current rows while the new ones load (the Inbox's conversations: paged as EntityList, skeleton rows while a page loads). No fetch in an effect.

The page guards admins; the admin function and the entities' access check every read and write. Every section shows, but Test, shown only to a tester (`botCapabilities`' `canTest`).

| Export | Renders | Reads / writes | Props |
|--------|---------|----------------|-------|
| `ChatbotConsoleTemplate` | The draft bar (what the draft changes, « Publish » with its required note « What changed? », the refusals), then the sections on a side list (a select on a phone) with the open one beside it. Open section in the URL (`?section=`). The app's navigation names the page: no title | `ai_bots` CRUD; `botCapabilities`; `botSettingsPublish` | `bot`, `sections?` (`CHATBOT_CONSOLE_SECTIONS`), `functionName?` |
| `ChatbotOverviewSection` | KPIs over 7, 30 or 90 days with their change from the previous period, each tile a link to what it counts (`kpiTarget`); the unanswered questions, one line each (the text opens its conversation in a sheet, `ConversationSheet`; count, last asked; short buttons, their full wording in the tooltip: « Hide » (eye-off, first: `unansweredHandled`, the row leaves the list until a visitor asks it again), « + Lesson » (an `ai_faq_entries` row prefilled with the question and its language; once saved, the question is hidden too), « Replies » (Texts), « Buttons » (Script)); the most called actions with their errors | `stats`, `unansweredHandled`; `ai_faq_entries` CRUD create | `bot?`, `functionName?` |
| `ChatbotInboxSection` | The requests waiting for approval (approve, refuse inline). The conversations with their filters in one toolbar row (search, days, rating, action, router outcome, has a report; in the URL: `from`, `until`, `rating`, `outcome`, `reported`, `capability`), each a where clause of the one view read, paged as EntityList (`useReport`'s default `'auto'`, the DataTable pager; the search: `texts` `contains`, shown only when the CRUD adapter runs it: `getCrudService().supportsContains()`). A row opens its conversation in a sheet (`ConversationSheet`, `?conversation=`): the transcript as the visitor saw it (`ChatTranscript`), « Improve answer » under a 👎 answer (an `ai_faq_entries` row prefilled with the visitor's text), its reports with « Reply », its requests waiting | `ai_conversations` view; `ai_turns`, `ai_reports`, `ai_tasks` CRUD; `approve`, `refuse`, `reportReply` | `bot?`, `functionName?` |
| `ChatbotReport` | One report outside the console, on the app's own page (an after-sales claim): what was sent, its photos, the reply | `ai_reports` CRUD; `reportReply` | `reportId` |
| `ChatbotScriptSection` | The outline (`TreeView`) of welcome variants, scope, guided entries and their buttons; the checks linking to their step (outline, checks and the guided entries' list keep only the entries in languages the app shows: `scriptInLanguages`); the selected step beside it: its text in every language the app shows (`TextEditor`), its buttons (`ScriptButtons`: a welcome variant's or the scope's in the draft, « Use the code's buttons »; an editor entry's saved at once, only its `actions`, with the row's stale-write check). The guided entries' list (FAQ and lessons) below | `botScript`; `ai_bots`, `ai_faq_entries` CRUD (`EntityList`) | `bot?`, `functionName?` |
| `ChatbotTextsSection` | A translation grid in one language: key, used by, reference, default, draft override (edited in place), published override. Search, filters (overridden, missing, capability; `?capability=` and `?q=` preset them), pages. A row opens the key in every language (`TextEditor`). Only the languages the app shows are offered (`getLanguageRouting().languages`: `i18n.only`); one language: no picker; the bot's other languages stay stored, untouched | `botTexts`; `ai_bots` CRUD | `bot?`, `functionName?` |
| `ChatbotCapabilitiesSection` | Over 7, 30 or 90 days, three short lists: Tables (a matrix, one line per table with who it is for (personas as badges, then the conditions in words) and its calls, one column per verb browse / search / get / update; in each verb the table offers a green check or red cross button that flips it in the draft (key `<verb>.<table>`, tooltip: who that verb is for) beside an eye opening its detail, « — » where it does not offer the verb; no search), Actions (the app's own) and Conversation (the framework's), one line each: title, where it is offered (« Chat button », « Chat », « API »), who, calls (bare number, errors in red below), the check / cross and an eye; the published state shows while it differs. « Load more ». The eye opens a side panel: who it is for, where it is set (the app's AI definition, in code: changing it is a code change), the approval mode and where it comes from (« Use the code's mode ») only where there is an approval step, folded « Technical details » (`POST ai/<verb>` with `{ "table": ... }` for a table verb, kind read / write / destructive, « API only », schemas), « Edit its texts » | `botCapabilities`; `ai_bots` CRUD | `bot?`, `functionName?` |
| `ChatbotTestSection` | Try the bot before publishing (D7, D19): the widget's own panel on a store of its own, as yourself or a persona, on the draft or the published settings, beside each turn's debug. Its own chunk | the `ai` function in test mode | `bot?`, `functionName?` |
| `ChatbotHistorySection` | The versions: date and note (no author name). A row opens its version: what it changes from the settings published now, part by part (computed in the console from the version's row and the bot's row), and « Restore into the draft » (approval modes kept unless the box is ticked) | `ai_bot_versions` CRUD; `botSettingsRestore` | `bot?`, `functionName?` |

A section alone (not in the console) needs `bot` and brings its own state and draft bar (`ConsoleScope`). Nothing applies before « Publish ».

Without `@donotdev/ai` (aliased to an empty module) the console shows the framework's disabled-feature notice.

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

One section alone: `<ChatbotTextsSection bot="shop" />`. An app's own capability gets a generated screen: `<CapabilityScreens><CapabilityScreen name="orders" /></CapabilityScreens>` (`@donotdev/ui`).

Files: `consoleModel.ts` (the console's view types and pure rules: sections, settings changes and draft diff, the draft merge, KPIs and trends, inbox filters and their queries, a conversation's transcript cards, text edits, script outline, checks, version changes; the wire contract is `@donotdev/core` `types/src/ai/admin.ts`, imported, never copied), `BotConsole.tsx` (the settings row, the admin function's reads and writes, the capability list), `DraftBar.tsx`, `ConsoleScope.tsx`, `TextEditor.tsx`, `ScriptButtons.tsx`, `aiImports.ts` (`ChatTranscript`, the `ai_*` entities and the conversations view's schema), `aiTestImports.ts`, `testModel.ts`, one file per section.
