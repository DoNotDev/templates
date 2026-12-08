# @donotdev/templates

## Unreleased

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
