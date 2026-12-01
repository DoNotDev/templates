# @donotdev/templates

## Unreleased

### Minor Changes

- **Account page redesign** (owner 2026-12-01, mockup `docs/decisions/2026-12-01-account-page-mockup.html`). `ProfileTemplate` sections are settings rows: heading, icon and a help line (`description`) at the start, the card(s) to the content edge (heading above below laptop), a hairline under each; values as label / value rows (`DescriptionList orientation="rows"`); one quiet "Modifier" link per card. New: `status` (a strip of `ProfileTile`s: latest order, cart), `ProfileCard` and `ProfileEntityCard` (several cards in one section, `ProfileSection` `group`, e.g. billing and delivery addresses), `ProfileSection` `description` / `label` / `tone`, `ProfileEntitySection` `description`. The sign-in section has a password row: "Changer" sends the provider's reset link to the login e-mail, confirmed inline (`dndev` keys `templates.profile.identity.description` / `password` / `passwordHint` / `changePassword` / `passwordSent` / `passwordFailed`, 13 languages). Danger zone: destructive heading and outline, text beside its button. Sign-out: title row from tablet, the page's last line on a phone. Migration: none required; add `description`s and group related sections to match the design.

### Patch Changes

- `ProfileTemplate`: the section cards (built-in and app sections) sit two per row from laptop width, one per row below (framework `Grid`, `[1, 1, 2, 2]`); the danger zone spans the row after them. Full-width cards left their content in the first 200 px of a 1384 px card (S29c D4).
- `ProfileTemplate`: sign-out is a ghost button at the end of the title row (`PageTitle` `actions`), the least prominent action of the page; it was a large outlined button alone under the title (S29c D3).
- `ProfileTemplate` header: the framework `PageTitle` (the page's h1 at the theme's h1 size, in its own Section, as app pages open), with the status badge and subtitle under the title; the avatar shows only for a user with a photo (no initials bubble) (S29c D1).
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
