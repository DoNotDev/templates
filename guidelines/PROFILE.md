# Profile (account page)

**One account page for every app.** `ProfileTemplate` renders the page; the app gives its title, status, status tiles and sections. Source: `packages/templates/src/ProfileTemplate.tsx` (JSDoc is the API reference). Design (owner 2026-12-01): `docs/decisions/2026-12-01-account-page-mockup.html` (Baymard Accounts & Self-Service, Shopify customer accounts, Stripe / Vercel / GitHub settings).

---

## Page order

The page sits in a `PageContainer` (`pageVariant`, default `docs`: a readable column; an app whose pages all use one width passes it).

1. **Header**: the framework `PageTitle` (as app pages open): `title` (h1, default the user's name), then `badge` (default the role) and `subtitle` (default the e-mail) under it; the user's photo when there is one (no initials bubble). The app's `actions` (core tasks), then sign-out, a ghost button at the end of the title row. On a phone sign-out is the page's last line instead. Signed out: the home page.
2. **`alert`**: the app's status message (an `Alert`, with its action when the status needs one).
3. **`status`**: the app's status strip, `ProfileTile`s side by side (each at least 16rem, stacked below): what changes between visits, the latest order and its delivery stage first (tracking is the top self-service task), the cart. Each tile: `label` (small heading), `icon`, `value` (main line), `children` (e.g. a stage bar), `meta` (muted line), `actions` (links or a button).
4. **Built-in sections**: identity (sign-in: name, login e-mail + verified badge, password with "Changer"), security (linked providers), subscription (plan, billing link). Each one off with `identity={false}`, `security={false}`, `subscription={false}`.
5. **App sections**: `children`, in the order given.
6. **Danger zone**, always last: destructive heading and card outline, `deleteDescription` (what deletion removes and keeps, in plain words) beside an outline "delete" button (not primary), then the framework's `ConfirmDeleteDialog` / `ReauthDialog`. Once deleted: the home page.

## Sections

Every section is a **settings row** (`ProfileSection`): at the start its heading (h2), icon and one help line (`description`: what the section is used for); then its card, or its cards side by side (`group`), up to the content edge. From laptop width the heading column is 14 to 18.75rem; below, the heading sits above the card. A hairline closes each section.

Values are **settings rows** (`DescriptionList orientation="rows"`): a 12.5rem label column with the value beside it, a hairline between rows; label above value below tablet.

A card (`ProfileCard`) has a header row: its `label` (h3) and, when editable, a quiet **"Modifier" link** at the end. The link's accessible name includes the card label (else the section title), visually hidden. It opens the card's editor in place, with its own save; the other sections stay readable. After the save the summary returns with an inline confirmation and focus goes back to the link. Errors stay in the editor, inline, never as toasts.

| Component | Use |
|-----------|-----|
| `ProfileSection` | Any section: `title`, `icon`, `description`, `children` (one card's summary, links), `label` (its card's heading), `edit={({ close, saved }) => …}` for an editor of your own. `group`: the children are `ProfileCard`s side by side (each at least 18rem). `tone="danger"`: destructive heading and outline, no closing hairline |
| `ProfileCard` | One card inside a `group` section: `label`, `children`, `edit`, `editName` (accessible name without a label) |
| `ProfileEntityCard` | One card for some fields of one entity record: summary (settings rows, empty "—", fields hidden by their `conditions` left out) + `EntityFormRenderer` with `fields` (only those fields, buttons in place). `summary` replaces the field list (e.g. an address as one block); `onSubmit` replaces the default writer; `onSaved` runs after a save (re-read the record); `children` under the summary |
| `ProfileEntitySection` | A section of one `ProfileEntityCard`: `title`, `icon`, `description` + the card's props |
| `ProfileIdentitySection` | The sign-in section, to place yourself (with `identity={false}`). "Changer" on the password row sends the provider's password reset link to the login e-mail and confirms inline (`templates.profile.identity.passwordSent`) |
| `ProfileTile` | One status tile (`status`) |

## Example (shop account)

```tsx
<ProfileTemplate
  namespace="account"                       // overrides any templates.profile.* key
  title={t('title')}
  subtitle={t('subtitle', { company, email })}
  badge={<Badge variant="success">{t('status.approved.title')}</Badge>}
  alert={status === 'approved' ? null : <Alert variant="info" title={…} description={…} />}
  status={<>
    <ProfileTile icon={Package} label={t('tiles.lastOrder')} value={…} meta={…} actions={…} />
    <ProfileTile icon={ShoppingCart} label={t('tiles.cart')} value={…} actions={…} />
  </>}
  identity={false}
  security={false}
  subscription={false}
  deleteDescription={t('delete.hint')}
>
  <ProfileEntitySection entity={proAccountEntity} record={account} title={t('sections.company')}
    description={t('sections.companyHint')} icon={Building2}
    fields={['companyName', 'siret', 'companyId', 'vatNumber', 'vatStatus']} onSaved={reload} />
  <ProfileSection title={t('sections.addresses')} description={t('sections.addressesHint')} icon={MapPin} group>
    <ProfileEntityCard entity={proAccountEntity} record={account} label={t('sections.billing')}
      fields={BILLING_FIELDS} summary={<AddressBlock … />} onSaved={reload} />
    <ProfileEntityCard entity={proAccountEntity} record={account} label={t('sections.shipping')}
      fields={SHIPPING_FIELDS} summary={…} onSaved={reload} />
  </ProfileSection>
  <ProfileIdentitySection namespace="account" />
</ProfileTemplate>
```

## Rules

- Put the core tasks (orders, catalogue) in the status strip or the title row (`actions`): account pages are where customers look for them.
- One section per topic, each card with its own save; never one long form. Related cards (billing and delivery addresses) share one section (`group`).
- Every section says in one line what it is used for (`description`).
- Fields side by side (postal code + city): `field.row` in the entity (CRUD.md "Form row").
- Technical fields (owner id, `id`, timestamps) never show in the forms; do not list them in `fields` for the summary either.
