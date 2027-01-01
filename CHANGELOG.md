# @donotdev/templates

## 0.5.3

### Breaking Changes

- **`AdminLandingTemplate`: the user callback gets `AuthUser | null`, no longer `any`.** Migration: `user?.role`.

- **`ChatbotConsoleTemplate` is one page with two tabs, Review (what the bot did) and Edit (what it says and what it can do), in place of seven sections.** An app with one bot: its admins have all of it. One bot per tenant: a `user` of the tenant has Review alone, its `admin` also the answers, the buttons' labels and the texts, the app's `super` role everything. Removed: `ChatbotOverviewSection`, `ChatbotInboxSection`, `ChatbotScriptSection`, `ChatbotTextsSection`, `ChatbotCapabilitiesSection`, `ChatbotTestSection`, `ChatbotHistorySection`, `CHATBOT_CONSOLE_SECTIONS`, `paths`. Migration: an app that rendered the sections on their own pages renders `<ChatbotConsoleTemplate bot="…" />` on one; a link `?section=inbox&conversation=<id>` is `?conversation=<id>`; same version as `ai-admin`.

## 0.5.2

### Minor Changes

- **Chatbot console, Inbox: who a conversation is with.** The account's e-mail shows in an « Account » column and at the top of an open conversation, read with `useAuth('users')` (`list-auth-users`, admins only). It only said « signed in », which it still does when the e-mail is not known (a tenant's members).

- **Chatbot console without `@donotdev/crud`** (or with its storage refused by the visitor): renders nothing, as the crud templates; it crashed when crud was not installed.

- **`ChatbotConsoleTemplate` and its sections take `entities`:** a tenant app's (`tenantAIEntities`). The console then calls that tenant's functions. Nothing changes without it.

## 0.5.1

### Breaking Changes

- **Chatbot console, Actions:** « Started by » lists what starts a capability (typed text, button, call), in the list and in its panel, from the row's `startedBy`; the button pickers propose only what a button starts. `capabilityChannels` and `CapabilityChannel` are removed. Migration: the console and the `ai-admin` function on the same version.

## 0.5.0

### Patch Changes

- **`CarCardListTemplate` and `ProductCardListTemplate` draw each item as one `Card`**: the photo is its `cover`, the favourite button and the badge its corners. Titles and subtitles keep their look. The photo of a product now reaches the card's edges, and both show photos on Supabase too (its list rows carry the pictures, not a URL). Migration: none.

- **`ChatbotReport`**: one problem report (`reportId`) with its photos and reply, on the app's own page (an after-sales claim). Migration: none.

- **Chatbot console, Inbox:** a problem report shows its purchase by its title and the items it is about. Migration: none.

- **Chatbot console, Script: card buttons.** A « Card buttons » root, when the app has some, lists each table's card with its buttons and the row fields they take, read-only (they are code); a broken one is flagged like any button and its warning leads to it. Migration: none.

- **Chatbot console, Inbox: a report's reason and photos** (the `problem` built-in's): the reason as the app titles it (its own reasons included), and each photo as a link signed on click (the crud display of a private `files` field). The Test section's transport passes uploads through. Migration: none.

- **Chatbot console, UAT round 2 (owner 2026-12-15).** History and Inbox: a click anywhere on a row opens it beside the list, no ↗ icon (`DataTable`). Script: no warning for an entry no button reaches (typed questions reach every entry); a broken button or an unknown welcome entry are the only problems. Its list of entries is headed « N réponses guidées », not « N aifaqentry » (`@donotdev/core`'s `entity-aifaqentry`). Texts: one « Text » column, your override or the default greyed (Default, Draft and Published columns gone; « Not published » beside the key while they differ); a cell starts from the text shown, so a default is edited, not retyped; edits still wait for « Save to draft », as in every `EntityList` grid. Migration: none.

- **Chatbot console, fixes from the owner's UAT run (2026-12-15).** Capabilities: an action's or a conversation capability's title is the link that opens its side panel (the eye column is gone); the Tables matrix centres each cell's switch and eye. Script: the step beside the outline stays in view while the outline scrolls (sticky, at most the screen's height, its own scroll past it). Texts: the table's own search box is off (the section's server search is the one), which removes the stray magnifier beside the filters. History: beside the list, the newest version is open until another is picked (below laptop width nothing opens by itself). Migration: none.

### Breaking Changes

- **`ProfileTemplate`** reads editability for the session's `Caller` (`useCaller()` from `@donotdev/ui`) on the shown row (owner rules), not the role alone.

- **Router outcome `clarify` is gone** (`@donotdev/core` `AI_ROUTER_OUTCOMES`): the inbox outcome filter offers `offtopic` and `gibberish` (labels `capability.conversations.input.outcome.options.*`). A saved inbox URL with `outcome=clarify` reads as no outcome filter.

- **The bot console reads and writes through the framework's data layer** (owner 2026-12-14: the admin console manages the bot's capabilities and reviews its use through the `ai_*` entities' CRUD and the admin function, never through capabilities; guide `src/chatbot/README.md`). `ChatbotConsoleTemplate` takes a required `bot` (the `AIDefinition.bot` whose `ai_*` rows it reads); a section rendered alone takes `bot` too. Rows through the generated CRUD (`useCrudList`, `useCrudDoc`, `useCrud`, `useReport` on the `ai_conversations` view, `EntityList`, `EntityFormRenderer`, `CrudLoadError`); the bot's settings are its `ai_bots` row, an edit merged into the whole draft (`applyDraftEdits`) and saved with the CRUD's stale-write check (`expectedUpdatedAt`: a stale draft is refused and the current one shown). Operations through the `ai-admin` function with the app's callable provider, on `useQuery` / `useMutation` (`useAIAdmin`, `useAIAdminWrite`: writes never retried, then the admin function's reads and the CRUD collections they changed are invalidated). No fetch in an effect, no revision counter: first load is one `<Spinner overlay />`, then the whole frame; a filter change keeps the current rows while the new ones load. The console no longer wraps `CapabilityScreens` and no section is gated by `ai/list` (the page guards admins; Test still needs `canTest`). Overview (U7): the unanswered row's ✓ is an eye-off « Hide » button, first in the row; « + FAQ » is « + Lesson ». History shows date and note, no author. Texts pages with « Previous » / « Next » (one admin-function read per page). Migration: `<ChatbotConsoleTemplate bot={MY_BOT} />`; deploy the `ai-admin` function and apply the `@donotdev/ai` entities' SQL (`@donotdev/functions` CHANGELOG).

- **`ChatbotConsoleTemplate` replaces `ChatbotAdminTemplate` and `ChatbotEditorTemplate`** (owner decision 2026-12-13, `docs/decisions/2026-12-13-ai-admin-console.html` D1 to D6, D8; guide `src/chatbot/README.md`). One console: the draft bar (what the draft changes from the published settings, « Publish » asking for the version's note « What changed? », the publish refusals as a list linking to their section), then the sections the caller may use on a side list (a select on a phone), the open one in the URL (`?section=`): Overview (`stats` over 7, 30 or 90 days: KPIs with their change from the previous period, the unanswered questions with their fixes, the most called actions), Inbox (the requests waiting for approval, approve and refuse inline; the conversations with filters: days, rating, action, outcome, has a report, search; a conversation opens beside the list, `?conversation=`, drawn as the visitor saw it by `ChatTranscript` of `@donotdev/ai` with the conversation's own capabilities, « Improve answer » under a 👎 answer, its reports with « Reply » inline, its requests waiting by `contextId`), Script (`botScript` as a `TreeView` outline with its checks; a step opens beside it: its texts in every language, the buttons of a welcome variant or the scope (in the draft) or of an editor entry (saved at once, `faqEntrySave`) reordered, added from capabilities and guided entries, removed; the `faqEntries` screen below), Texts (`botTexts` as a translation grid: reference, default, draft override edited in place, published override; search, filters overridden / missing in a language / capability; « Load more »), Capabilities (`botCapabilities`: audiences by persona label, read / write / destructive, calls and errors, on switch, the effective approval mode auto / manual and whether it comes from the code or the editor, « Use the code's mode », where the capability has an approval step, published state while it differs, input and output schemas), History (`botVersions`: note, author's name (`authorLabel`), date; a version's changes from the published settings, « Restore into the draft » with approval modes kept unless ticked). Every draft write sends only its changes to `botSettingsSave` (`textEdits`, `welcomeEdit`, `capabilityEdits`, `scope`, `retentionDays`), merged by the server: two admins saving at once lose nothing. Each section is also exported alone (`ChatbotOverviewSection`, `ChatbotInboxSection`, `ChatbotScriptSection`, `ChatbotTextsSection`, `ChatbotCapabilitiesSection`, `ChatbotHistorySection`; prop `functionName?`), with its own draft bar. Removed: `ChatbotAdminTemplate`, `ChatbotAdminTemplateProps`, `CHATBOT_ADMIN_SCREENS`, `ChatbotEditorTemplate`, `ChatbotEditorTemplateProps`. New: `ChatbotConsoleTemplateProps` (`sections?`, `functionName?`), `CHATBOT_CONSOLE_SECTIONS`, `ChatbotConsoleSection`, `ChatbotSectionProps`. Migration: one admin page `<PageContainer variant="full"><ChatbotConsoleTemplate /></PageContainer>` replaces both pages; the faq entries moved from the admin tabs to the Script section; the console needs the `ai` function's D2, D3 and D8 capabilities (`stats` with `previous` and the unanswered texts' `language`, `conversations` filters, `conversation` `message` and `capabilities`, `approvals` `contextId`, `botTexts` and `faqEntries` `key`, `botCapabilities` `personas`, approval sources and schemas, `botScript` `feeder`, `botVersions` `authorLabel`, `botVersion`, `botSettingsRestore`, `botSettingsSave` edits, `botSettingsPublish` with `note`).

### Minor Changes

- **Chatbot console, Capabilities rebuilt as three short lists** (owner 2026-12-14, `docs/plans/2026-12-14-capability-verbs.html`): Tables (a matrix: one line per table, one column per verb browse / search / get / update, a switch in each cell the table allows, saved as `<verb>.<table>` in the draft's `disabled`), Actions (the app's, `origin: 'app'`) and Conversation (the framework's), one line each (title, who, calls and errors, switch, approval only where there is a step). The one long table, its kind and description columns are gone (kind and description are in the side panel, which shows `POST ai/<verb>` with `{ "table": ... }` for a verb). New `capabilityGroups`, `audienceSummary`, `CAPABILITY_VERBS`. `dndev` keys (`ai_*`, 13 languages): `capabilities.groups.*`, `capabilities.verbs.*`, `capabilities.columns.table`; `capabilities.columns.kind` kept for the panel. Needs `botCapabilities` rows with `verb`, `table`, `tableTitle`, `origin`. Migration: none.

- **`OAuthConsentTemplate` redesigned** (owner 2026-12-14, mockup `docs/decisions/2026-12-14-oauth-consent-mockups.html`): one card with the app's logo and the client's initials, « {client} wants to connect to {app} », what it will be able to do, the signed-in account, [Connect] / [Cancel], the disconnect note (only when the app has an MCP server) and the redirect host. New prop `namespace`: the app's `templates.oauthConsent.*` keys replace the stock ones. `dndev` keys, 13 languages: new `signedInAs`, `disconnectNote`; reworded `title` (`{{app}}`), `rights` (`{{app}}`), `approve`, `deny`, `redirect`; removed `description`. Migration: none required.

- Chatbot console, Inbox: the conversations are paged as EntityList's rows through `useReport` (`'auto'`, the default: up to `AUTO_CLIENT_LIMIT` rows paged by the DataTable, server pages beyond; the page size kept per view by `useCrudPageSize`, the DataTable's default); the hand-written « Load more », the rows kept during a load and `INBOX_PAGE` are gone (`conversationsQuery(bot, filters)`, no limit).

- Chatbot console, Inbox: the text search is one where clause of the one `ai_conversations` read (`texts` `contains`: what the visitor typed and the bot's text replies, any case, over every conversation); the scan of the 1000 newest turns and the client intersection are gone (`inboxTurnsQuery`, `INBOX_MATCHES_MAX`, `contextsSaying`, `contextCounts` removed; `conversationsQuery(bot, filters, limit)`). The search field shows only when the CRUD adapter runs `contains` (`getCrudService().supportsContains()`). Migration: apply the `@donotdev/ai` entities' SQL (the view's `texts` column).

- Chatbot console: languages are those the app shows (`getLanguageRouting().languages`, i.e. `i18n.only`; `shownLanguages`). Texts: the language picker lists only them and is gone with one language, the reference column only when the fallback is one of them; the key editor (`TextEditor`) lists only them; Script: the outline, the checks and the guided entries' list keep only the entries in them (`scriptInLanguages`; an entry in none of them is neither shown nor flagged). The bot's other languages stay stored, never edited.

- Chatbot console, Script section: the checks are one collapsed line (« N points to fix », `chatbotAdmin.console.script.checks.count`, in the 13 `ai_*` locales; `checks.title` removed) that opens the list, an orphan entry listed once with its languages (`groupOrphans`), and the outline shows a warning icon (`TriangleAlert`) on every step to fix and on each branch holding one (`scriptNodeNeedsFix`), replacing the « orphan » badge.

- Chatbot console: the Test section (owner decisions D7 A, D19 C, `docs/decisions/2026-12-13-ai-admin-console.html`; guide `src/chatbot/README.md`). New `ChatbotTestSection` (prop `functionName?`) and `test` in `CHATBOT_CONSOLE_SECTIONS` (between Capabilities and History, shown only to a tester: `botCapabilities` listed and its `canTest`; `shownSections` takes `canTest`): the widget's own panel (`InlineChatPanel`) on a store of its own (`createChatbotStore` through `ChatbotRuntimeProvider`; the admin's live chat untouched), « View as » yourself or a persona, the draft or the published settings, « New conversation », and a debug panel per turn from the server's `_meta.debug` (router candidates and pick, welcome, rules and gates, text keys, input and output, blocked writes highlighted); a browser button pressed only shows in the debug. Its pane is its own chunk, loaded when the section opens. `BotConsoleProvider` takes `functionName?` (the console's and a section's alone), read by the test pane's transport.

- Chatbot console (owner decision D18 A, `docs/decisions/2026-12-13-ai-admin-console.html`): `ChatbotCapabilitiesSection` badges an API-only capability (`api`) « API only »; the script's « Add a button » (`ScriptButtons`) never offers one, and a button naming one shows as broken (`api`).

- **`ConnectedAgents`** (decision `2026-12-14-agent-access` D3): the account page's « Connected agents », where a user lists the agents they allowed and disconnects one. `ProfileTemplate` shows it when the app serves an MCP server (`NEXT_PUBLIC_DNDEV_MCP_PATH`).

### Patch Changes

- Chatbot console, Overview: ✓ on an unanswered question, first of its buttons (« Mark as handled » as tooltip and accessible name), marks it handled (`unansweredHandled`): the period is read again, the overview kept on screen, and the row leaves the list until a visitor asks it again; saving an FAQ entry from the row marks it too (owner decision U3b, `docs/decisions/2026-12-14-ai-console-overview.html`). Shown when the caller is listed `unansweredHandled`. New `ai` key `chatbotAdmin.console.overview.markHandled` (13 languages).

- Chatbot console, the Overview and the Inbox open what they count (owner decisions U1 A, U2, U5, `docs/decisions/2026-12-14-ai-console-overview.html`; guide `src/chatbot/README.md`): an unanswered question is one line of three short buttons, « FAQ », « Replies » and « Buttons » (full wording as tooltip and accessible name), its text opening the conversation; the KPI tiles are links with the period (conversations and 👎 rate → Inbox `from`, `until`, `rating`; open reports → Inbox with a report; calls and errors → Capabilities); the Inbox reads its filters from the URL (`INBOX_QUERY` `from`, `until`, `rating`, `outcome`) and writes them back; a conversation opens everywhere in a sheet on the end side (`ConversationSheet`, `?conversation=`), replacing the side-by-side layout at 1440px. New `ai` keys `chatbotAdmin.console.overview.faqShort`, `repliesShort`, `buttonsShort`; removed `overview.moreFixes`, `overview.openReports`, `inbox.close` (13 languages). `ConsoleGo` (`useConsoleNav`) gains `href`.

- `@donotdev/ai`: the chat's reply buttons row takes the panel's full width (was 85 %, like a bubble; owner decision U4).

- Chatbot console, denser (decision D12, `docs/decisions/2026-12-13-ai-admin-console.html`: content, not buttons): the Inbox has one search (the server-side filter; the conversations table's own search is off) and its filters in one toolbar row that wraps; the list takes the full width and the open conversation sits beside it only on a desktop (1440px and wider), in a sheet below (the list was clipped beside the « pick a conversation » placeholder, now gone with its `ai` key `chatbotAdmin.console.inbox.pick`); an unanswered question in the Overview is one line: « Add to the FAQ » and a menu with the other fixes (new `ai` key `chatbotAdmin.console.overview.moreFixes`, 13 languages); the Test debug shows a turn's text keys as a count, the list on demand (new `ai` key `chatbotAdmin.console.test.textsShow`, 13 languages).

- The bot console's data types are the admin wire contract of `@donotdev/core` (`BotSettings`, `BotStats`, `BotScript`, `ConversationPage`, `CapabilityIssue`, ...): `chatbot/consoleModel.ts` keeps only the console's own view types (`DraftDiff`, `SettingsChange`, `TextFilters`, `ScriptNode`, `Trend`, `Kpi`, `OverviewKpi`, `InboxFilters`, `YesNoAny`, `ChatbotConsoleSection`) and its pure helpers; the router outcomes and approval modes lists are core's `AI_ROUTER_OUTCOMES` and `AI_APPROVAL_MODES`. No change to the public API (none of these types was exported).

- The console saves a guided entry's buttons with `faqEntrySave { language, key, actions }` only and no longer reads the entry first: an answer another admin edits meanwhile is not overwritten by the buttons save. Needs the `ai` function's partial `faqEntrySave`.

- `authImports` and `billingImports` read `@donotdev/auth` and `@donotdev/billing` by name, not as a namespace: a namespace import kept the whole package (auth's `react-hook-form`) in every first load.

- `crud/crudImports.ts` reads `@donotdev/crud` by name, as `@donotdev/ui` does: the namespace import kept the whole crud barrel (field editors, `@dnd-kit`, `react-easy-crop`) in every first load of an app using a template.

- **OAuthConsentTemplate: one `<h1>` in every state** (owner 2026-12-13, accessibility). The question ("Allow {client}?") is the page's `<h1>` at the h2 size, no longer the Card title; loading, an invalid request and a missing auth module show "Authorize an app" (`templates.oauthConsent.heading`, 13 languages) as their `<h1>`. The request's description moves into the Card body. Migration: none; a page that adds its own `<h1>` around the template drops it.

- Chatbot console, capabilities: the tables matrix reads at a glance. A check or a cross flips a capability, an eye opens its detail, « — » marks a verb a table does not offer, « Where » says where an action is offered, and the detail says who it is for and where it is set (no truncated verb links, blank cells or « Calls: 0 » on every line).

## 0.2.0 – 0.4.2

Shipped across 0.2.0 to 0.4.2; not split by release at the time.

### Breaking Changes

- **`MarkdownViewer` renders through `renderSafeHtml`; raw HTML loses `style` attributes** (owner decision 2026-12-07, `docs/decisions/2026-12-07-html-sanitizer.html`). marked's HTML is sanitized on its tree against GitHub's schema and rendered as React elements by `renderSafeHtml` (`@donotdev/components`); `html-react-parser` is gone (dependency removed). Unchanged: code blocks → framework `Code` (language from `language-x`), links → framework `Link`, hash-only links native `<a>`, images lazy and fitted to the column, GFM task lists and footnotes (footnote ids are prefixed `user-content-`, their links follow). Changed: raw HTML in markdown keeps no inline `style` (DOMPurify kept `<span style="color:red">`) and no `data:` URLs; a link whose URL was removed renders as a native `<a>` without `href` (was a framework `Link` to `''`). Migration: express inline-styled raw HTML in markdown with markdown formatting instead (classes are dropped too, except GitHub's: `language-*` on `code`, task-list and footnote classes).

- **`ChatbotAdminTemplate` replaces `ChatbotConversationsTemplate` and `ChatbotStatsTemplate`** (owner decisions 2026-12-02). One page: a Section (direct child of the page's `PageContainer`) with the period in its title row and two tabs, conversations and statistics; tab, period and open conversation in the URL (`?tab=stats`, `?days=`, `?conversation=`). Props `userLabel?`, `summary?`; no `title` / `description` (the app's navigation names the page). Migration: one page `<PageContainer variant="full"><ChatbotAdminTemplate userLabel={...} /></PageContainer>`, delete the statistics page.

### Minor Changes

- **`ChatbotAdminTemplate`: a third tab, the knowledge base** (`ChatKnowledge`, `?tab=knowledge`; owner 2026-12-08).

- **Account page redesign** (owner 2026-12-01, mockup `docs/decisions/2026-12-01-account-page-mockup.html`). `ProfileTemplate` sections are settings rows on the page grid (three equal columns from laptop width, the status tiles one each): heading, icon and a help line (`description`) in the first column, the card(s) across the other two, the card's edge under the second tile (heading above below laptop); no rule between sections (owner 2026-12-01: the cards aligned with nothing above, and card borders + row hairlines + section rules were too many lines); values as label / value rows (`DescriptionList orientation="rows"`); one quiet "Modifier" link per card. New: `status` (a strip of `ProfileTile`s: latest order, cart), `ProfileCard` and `ProfileEntityCard` (several cards in one section, `ProfileSection` `group`, e.g. billing and delivery addresses), `ProfileSection` `description` / `label` / `tone`, `ProfileEntitySection` `description`. The sign-in section has a password row: "Changer" sends the provider's reset link to the login e-mail, confirmed inline (`dndev` keys `templates.profile.identity.description` / `password` / `passwordHint` / `changePassword` / `passwordSent` / `passwordFailed`, 13 languages). Danger zone: destructive heading and outline, text beside its button. Sign-out: the page's last line (none in the title row: the app header has one, owner 2026-12-01, D5). Migration: none required; add `description`s and group related sections to match the design.

### Patch Changes

- `ProfileCard` without a `label` (a one-card section, `ProfileEntitySection`): no header row; "Modifier" sits at the end of the summary's first line. The header row held only "Modifier", a blank band above the first value (owner 2026-12-01, /compte browser check). Cards with a label keep their header row.

- `ProfileSection` headings (still `h2` elements) at the h4 size, semibold, one step under the page title: at the h3 size (`renderCardHeader`) they were larger than the title at the h2 size (owner 2026-12-01, /compte browser check). The danger zone's heading: same size, destructive colour.

- `ProfileEntityCard` / `ProfileEntitySection`: an empty value the viewer may edit (the field's `editableFor` the viewer's role, as the form decides) shows an "Ajouter" link that opens the card's editor; it showed "—", which said nothing could be done (owner 2026-12-01, /compte: an empty VAT number). An empty read-only value keeps "—". New `dndev` key `templates.profile.add` (13 locales).

- `ProfileEntitySection`: no `label` prop (removed from `ProfileEntitySectionProps`): a section of one card shows one heading, its title; a card label repeated it ("Entreprise" over "Identité de l'entreprise", owner 2026-12-01, /compte). "Modifier" is named by the section title. Migration: drop `label` from `ProfileEntitySection` (a type error until then); `ProfileEntityCard` in a `group` section keeps its `label`.

- `ProfileTemplate`: account cards (`ProfileCard`, `ProfileEntityCard`, the danger zone) and status tiles (`ProfileTile`) are flat: the theme's `--card` and the surface's hairline border, without the surface glow (a grey top-left → bottom-right gradient) and the medium drop shadow, which looked dated and muddy (owner 2026-12-01, /compte).

- `ProfileTemplate`: the section cards (built-in and app sections) sit two per row from laptop width, one per row below (framework `Grid`, `[1, 1, 2, 2]`); the danger zone spans the row after them. Full-width cards left their content in the first 200 px of a 1384 px card (S29c D4).

- `ProfileTemplate`: sign-out is a ghost button, the page's last line, the least prominent action of the page; it was a large outlined button alone under the title (S29c D3). Not in the title row: it repeated the app header's sign-out (owner 2026-12-01, D5).

- `ProfileTemplate` header: the framework `PageTitle` (the page's h1, in its own Section, as app pages open; at the h2 size, `PageTitle` `level="h2"`: the theme's h1 is hero-sized, owner 2026-12-01, D4), with the status badge and subtitle under the title; the avatar shows only for a user with a photo (no initials bubble) (S29c D1).

- `ProfileTemplate`: its content sits in a `Section` inside the `PageContainer`, as app pages lay theirs out: it now starts on the pages' content edge (theme gutters; it started at the container edge) and keeps the section's bottom spacing before the footer (the danger zone touched it) (S29c F2, D2).

- **`ProfileTemplate`: account page with sections edited in place** (owner 2026-12-01, S29c; guideline `guidelines/PROFILE.md`). New optional props `pageVariant` (`PageContainer` variant, default `docs`), `title`, `subtitle`, `badge` (header status), `alert` (status message under the header), `identity` / `security` / `subscription` (`false` turns a built-in section off), `deleteDescription` (danger-zone text). Sign-out is the header action and lands on the home page (it was a full-width button above the danger zone); a deleted account lands on the home page. Every section is a card with an `h2`; the danger zone is a neutral card, last, with an outline delete button (it was a red card with a solid red button). New exports: `ProfileSection` (heading, summary, "Modifier" action editing the section in place: accessible name with the section title, inline confirmation, focus back on the action), `ProfileEntitySection` (summary of some fields of one entity record + `EntityFormRenderer` with `fields`, buttons in place), `ProfileIdentitySection` (identity section to place yourself). New `dndev` keys `templates.profile.edit`, `save`, `saved` (13 locales). Demo profile page: same sections, sign-out moved to the header.

- New chatbot admin templates (`src/chatbot`): `ChatbotEditorTemplate` (the `@donotdev/ai` tree editor, loaded lazily), `ChatbotConversationsTemplate`, `ChatbotStatsTemplate`; an admin page is a page file rendering one. `@donotdev/ai` is a new optional peer (`chatbotImports.ts`, same pattern as billing): without it each template shows the disabled-feature notice.

- `LegalNoticeTemplate`: new optional `privacyPath` prop (default `/privacy`) for the privacy-policy links in the personal data and cookies sections. Both links were hardcoded to `/privacy`, which returned 404 for apps whose privacy page lives elsewhere (e.g. `/legal/privacy`), and apps had no way to change them, unlike the footer's `legalLinks`.

- `PrivacyPolicyTemplate`, `LegalNoticeTemplate` and `TermsOfServiceTemplate` render with framework components (`Text`, `Stack`, `List`, `Card`, `Link`) instead of native HTML and inline styles, so legal pages match the rest of the app: one start-aligned `h1` (the title, without the emoji) with the "last updated" line as muted `Text`, section headings as `h2` and sub-headings as `h3`, the contact block in a `Card`, the footer line as small muted `Text`. Public config, translation keys, conditional sections, `extraSections` and `tone` are unchanged.

- `PrivacyPolicyTemplate`: the introduction's agreement sentence is the single key `sections.introduction.agreement` with `{{companyName}}` interpolated (`t(key, { companyName })`). `@donotdev/core` 0.3.5 already ships the reworded `privacy_*` locales, so with templates 0.3.2 the live page printed a literal `{{companyName}}`: release templates together with core.

- Blog `parseFrontmatter` (and the blog loader's post metadata) removes a value's surrounding quotes (`title: "Hello, world"` → `Hello, world`), the rules of `parseBlogFrontmatter` (`@donotdev/core`) that the build's rss.xml, llms.txt and prerendered pages use: the page title showed the quotes.

- `PrivacyPolicyTemplate`: when the app sets only strictly necessary cookies (see `isCookieNoticeRequired` in `@donotdev/core`), the cookies section says so and lists the cookies the framework sets (preferences, sign-in session when auth is on, payment when billing is on) instead of the analytics / functional / marketing list. New keys `sections.cookies.necessaryOnlyIntro` and `sections.cookies.necessary.*` in all `privacy_*` locales.

- `CarDetailTemplate`: the "no images" placeholder uses `--radius-surface` (like the ImageGallery it replaces); it used the undefined `--radius-lg` and drew square.

## 0.1.45

### Patch Changes

- `LoginTemplate` renders a working sign-in: the app's enabled auth providers (`MultipleAuthProviders`), navigation to `redirectTo` once signed in, optional `footer` (e.g. sign-up link). Shows a spinner while auth initializes (it used to show the "authentication not available" error during load) and the error only when auth is disabled or `@donotdev/auth` is missing. Placeholder text removed.
- `CheckoutPageTemplate`: 0.1.x callers passing only `priceId` get the checkout button again. The config key is `configKey`, else `billingOptions.metadata.billingConfigKey` (same resolution as `useStripeBilling`); `priceId` is forwarded to `StripeCheckoutButton`.

## 0.1.43

### Patch Changes

- a4c57d7: bugfixes and performance upgrades
- Updated dependencies [20f9a0e]
- Updated dependencies [064cfbb]
- Updated dependencies [98d641c]
- Updated dependencies [a4c57d7]
- Updated dependencies [2b8210a]
  - @donotdev/crud@0.1.44
  - @donotdev/core@0.1.43
  - @donotdev/components@0.1.44
  - @donotdev/auth@0.1.43
  - @donotdev/billing@0.1.43
  - @donotdev/oauth@0.1.43
