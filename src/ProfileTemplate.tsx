'use client';
// packages/templates/src/ProfileTemplate.tsx

/**
 * @fileoverview Profile Template Component
 * @description Account page: a header (avatar, title, status badge), an
 * optional status message, sections as cards (summary of values with a "Modifier"
 * action that edits the section in place, its own save and inline confirmation), app
 * sections, and the delete-account danger zone at the bottom. Uses only public
 * @donotdev/auth API.
 *
 * @version 0.2.0
 * @since 0.0.1
 * @author AMBROISE PARK Consulting
 */

import { Bot, CreditCard, Lock, LogOut, Trash2, User } from 'lucide-react';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { ComponentProps, ReactNode } from 'react';

import {
  Alert,
  Avatar,
  Badge,
  BADGE_VARIANT,
  Button,
  BUTTON_VARIANT,
  Card,
  DescriptionList,
  Grid,
  GridArea,
  Icon,
  PageTitle,
  renderCardHeader,
  Section,
  Stack,
  Text,
  VisuallyHidden,
} from '@donotdev/components';
import type {
  CardProps,
  DescriptionItem,
  ResponsiveTemplate,
} from '@donotdev/components';
import {
  describeEntity,
  evaluateFieldConditions,
  isEmptyFieldValue,
  useTranslation,
} from '@donotdev/core';
import type { AnyEntity, EntityFormRendererProps } from '@donotdev/core';
import {
  EntityFormRenderer,
  PageContainer,
  useCaller,
  useNavigate,
} from '@donotdev/ui';

import {
  isAuthModuleAvailable,
  useAuth,
  useDeleteAccount,
  ConfirmDeleteDialog,
  ReauthDialog,
} from './authImports';
import { ConnectedAgents, hasAgentServer } from './ConnectedAgents';
import {
  formatValue,
  isCrudModuleAvailable,
  translateFieldLabel,
} from './crud/crudImports';

/** Where the visitor lands once signed out or deleted: the home page. */
const HOME_PATH = '/';

/**
 * The page's grid from laptop width: three equal columns. The status tiles take one each;
 * a section's heading takes the first, its card(s) the other two, so a card's edge lines up
 * with the second tile (owner 2026-12-01: two unrelated grids, the card edge aligned with
 * nothing).
 */
const PAGE_COLS = 'repeat(3, minmax(0, 1fr))';

/**
 * A section row (phone, tablet, laptop, desktop): its heading and help line above its card(s)
 * below laptop width; from laptop width the heading in the page grid's first column, the
 * card(s) across the other two (Stripe / Vercel settings).
 */
const SECTION_ROW_COLS: ResponsiveTemplate = [
  'minmax(0, 1fr)',
  'minmax(0, 1fr)',
  PAGE_COLS,
  PAGE_COLS,
];
const SECTION_ROW_AREAS: ResponsiveTemplate = [
  '"head" "body"',
  '"head" "body"',
  '"head body body"',
  '"head body body"',
];

/** A label-less card's summary with "Modifier" at the end of its first line. */
const SUMMARY_WITH_ACTION_COLS = 'minmax(0, 1fr) auto';

/** Cards of one section (`group`): side by side while each keeps 18rem, else stacked. */
const SECTION_CARDS_COLS = 'repeat(auto-fit, minmax(min(100%, 18rem), 1fr))';

/** Status tiles: side by side while each keeps 16rem, else stacked; the page grid from laptop width. */
const STATUS_AUTO_COLS = 'repeat(auto-fit, minmax(min(100%, 16rem), 1fr))';
const STATUS_COLS: ResponsiveTemplate = [
  STATUS_AUTO_COLS,
  STATUS_AUTO_COLS,
  PAGE_COLS,
  PAGE_COLS,
];

/**
 * Account cards and tiles are flat (owner 2026-12-01: the surface glow, a grey
 * top-left → bottom-right gradient, and the medium drop shadow looked dated and muddy): the
 * theme's `--card` (`data-glow="blank"`, the framework's flat surface) and the surface's
 * hairline border, no shadow (`data-shadow="none"`).
 */
const FLAT_CARD = { 'data-glow': 'blank', 'data-shadow': 'none' } as const;

/** The danger zone's card: a destructive-tinted outline, apart from routine sections. */
const dangerCardStyle = {
  borderColor: 'color-mix(in oklab, var(--destructive) 35%, var(--border))',
} as const;

/** Opens the editor of the {@link ProfileCard} around it (absent: a read-only card). */
const ProfileCardEditContext = createContext<(() => void) | null>(null);

/**
 * "Ajouter" in place of an empty value the viewer may edit: opens the card's editor, like
 * "Modifier" (a dash said nothing could be done; owner 2026-12-01, /compte). Its accessible
 * name includes the field label.
 */
function ProfileAddValue({ name }: { name: string }) {
  const { t } = useTranslation('dndev');
  const startEdit = useContext(ProfileCardEditContext);
  if (!startEdit) {
    throw new Error('ProfileAddValue: outside an editable ProfileCard.');
  }
  return (
    <Button variant={BUTTON_VARIANT.LINK} onClick={startEdit}>
      {t('templates.profile.add')}
      <VisuallyHidden> {name}</VisuallyHidden>
    </Button>
  );
}

/** What a section's editor calls when it is done. */
export interface ProfileSectionEditControls {
  /** Back to the summary (cancel) */
  close: () => void;
  /** Back to the summary with the inline confirmation (after a successful save) */
  saved: () => void;
}

/** Props of {@link ProfileCard}. */
export interface ProfileCardProps {
  /** Card heading (an `h3`, e.g. "Facturation"), at the start of its header row */
  label?: string;
  /** What the card shows while not editing: its values, links, an action */
  children?: ReactNode;
  /**
   * In-place editor. Given, the card header shows a "Modifier" link (its accessible name
   * names the card) that replaces the summary with what `edit` returns, with its own save;
   * the editor calls `close()` on cancel, `saved()` after a successful save (the summary
   * returns with an inline confirmation). Omit for a read-only card.
   */
  edit?: (controls: ProfileSectionEditControls) => ReactNode;
  /** Accessible name of "Modifier" when the card has no `label` (the section title). */
  editName?: string;
  /** `danger`: the danger zone's destructive-tinted outline. @default 'default' */
  tone?: 'default' | 'danger';
}

/**
 * One account card: a header row (its `label`, and with `edit` a quiet "Modifier" link at
 * the end; without a `label`, no header row: "Modifier" at the end of the summary's first
 * line), the summary, and the in-place editor. One change action per card, each with
 * its own save (GOV.UK summary list); focus returns to "Modifier" when the editor closes.
 * Several cards side by side form one section ({@link ProfileSection} `group`), e.g. the
 * billing and delivery addresses.
 *
 * @example
 * ```tsx
 * <ProfileSection title={t('addresses')} icon={MapPin} description={t('addressesHint')} group>
 *   <ProfileCard label={t('billing')} edit={(controls) => <BillingForm {...controls} />}>
 *     <Text>{billingAddress}</Text>
 *   </ProfileCard>
 *   <ProfileCard label={t('shipping')}>…</ProfileCard>
 * </ProfileSection>
 * ```
 *
 * @version 0.1.0
 * @since 0.3.12
 * @author AMBROISE PARK Consulting
 */
export function ProfileCard({
  label,
  children,
  edit,
  editName,
  tone = 'default',
}: ProfileCardProps) {
  const { t } = useTranslation('dndev');
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  const editButton = useRef<HTMLButtonElement>(null);
  const opened = useRef(false);

  // Closing the editor gives focus back to the action that opened it.
  useEffect(() => {
    if (editing) opened.current = true;
    else if (opened.current) editButton.current?.focus();
  }, [editing]);

  const controls: ProfileSectionEditControls = {
    close: () => setEditing(false),
    saved: () => {
      setEditing(false);
      setSaved(true);
    },
  };
  const startEdit = () => {
    setSaved(false);
    setEditing(true);
  };

  const editAction = edit && !editing && (
    <Button ref={editButton} variant={BUTTON_VARIANT.LINK} onClick={startEdit}>
      {t('templates.profile.edit')}
      {(label ?? editName) && <VisuallyHidden> {label ?? editName}</VisuallyHidden>}
    </Button>
  );

  // With a label: a header row, the label then "Modifier" at the end. Without one, no row of
  // its own: "Modifier" sits at the end of the summary's first line (an empty header row left
  // a blank band above the first value, owner 2026-12-01).
  const header = label && (
    <Stack direction="row" align="center" justify="between" gap="medium">
      <Text as="h3" level="body" weight="semibold">
        {label}
      </Text>
      {editAction}
    </Stack>
  );
  const summary = (
    <ProfileCardEditContext.Provider value={edit ? startEdit : null}>
      {children}
    </ProfileCardEditContext.Provider>
  );

  return (
    <Card
      {...FLAT_CARD}
      style={tone === 'danger' ? dangerCardStyle : undefined}
      content={
        <Stack gap="medium">
          {header}
          {saved && !editing && (
            <Alert
              variant="success"
              description={t('templates.profile.saved')}
            />
          )}
          {edit && editing ? (
            edit(controls)
          ) : editAction && !label ? (
            <Grid cols={SUMMARY_WITH_ACTION_COLS} gap="medium" align="start">
              <Stack gap="medium">{summary}</Stack>
              {editAction}
            </Grid>
          ) : (
            summary
          )}
        </Stack>
      }
    />
  );
}

/** Props of {@link ProfileSection}. */
export interface ProfileSectionProps {
  /** Section heading (an `h2`) */
  title: string;
  /** Icon before the heading */
  icon?: CardProps['icon'];
  /** One line under the heading saying what the section is used for (e.g. "Figure sur vos factures") */
  description?: string;
  /**
   * The section's content. Without `group`: one card's summary (a {@link ProfileCard} is
   * made around it, with `label` and `edit`). With `group`: the section's
   * {@link ProfileCard}s, side by side.
   */
  children?: ReactNode;
  /** Children are several {@link ProfileCard}s (e.g. billing and delivery addresses). @default false */
  group?: boolean;
  /** Heading of the section's card (without `group`) */
  label?: string;
  /** In-place editor of the section's card (without `group`), see {@link ProfileCardProps.edit} */
  edit?: ProfileCardProps['edit'];
  /** `danger`: destructive heading and card outline (the delete-account section). @default 'default' */
  tone?: 'default' | 'danger';
}

/**
 * One account section, a settings row on the page grid: its heading (an `h2` element at the
 * h4 size, one step under the page title), icon and one help line
 * in the first of three columns, its card (or cards, `group`) across the other two, the
 * card's edge under the second status tile. Below laptop width the heading sits above the
 * card. Sections are spaced by the page's gap, no rule between them (the cards' borders and
 * row hairlines are lines enough). Used by {@link ProfileTemplate} for its own sections;
 * apps add theirs as its children.
 *
 * @example
 * ```tsx
 * <ProfileSection title={t('orders.title')} icon={Package} description={t('orders.hint')}>
 *   <Link path="/orders">{t('orders.all')}</Link>
 * </ProfileSection>
 * ```
 *
 * @version 0.2.0
 * @since 0.3.6
 * @author AMBROISE PARK Consulting
 */
export function ProfileSection({
  title,
  icon,
  description,
  children,
  group = false,
  label,
  edit,
  tone = 'default',
}: ProfileSectionProps) {
  const danger = tone === 'danger';
  return (
    <Grid cols={SECTION_ROW_COLS} areas={SECTION_ROW_AREAS} gap="medium" align="start">
      <GridArea name="head" overflow="visible">
        <Stack gap="tight">
          {/* One step under the page title (PageTitle h2 size): the h4 size, semibold. At the
              h3 size (renderCardHeader) the sections out-sized the title (owner 2026-12-01).
              The danger zone: the same size in the destructive colour, no icon. */}
          <Stack direction="row" align="center" gap="tight">
            {icon && !danger && <Icon icon={icon} ariaHidden />}
            <Text
              as="h2"
              level="h4"
              weight="semibold"
              variant={danger ? 'destructive' : undefined}
            >
              {title}
            </Text>
          </Stack>
          {description && (
            <Text variant="muted" level="small">
              {description}
            </Text>
          )}
        </Stack>
      </GridArea>
      <GridArea name="body" overflow="visible">
        {group ? (
          // Stretched: cards side by side share one height (billing and delivery addresses)
          <Grid cols={SECTION_CARDS_COLS} gap="medium" align="stretch">
            {children}
          </Grid>
        ) : (
          <ProfileCard label={label} edit={edit} editName={title} tone={tone}>
            {children}
          </ProfileCard>
        )}
      </GridArea>
    </Grid>
  );
}

/** Props of {@link ProfileEntityCard}. */
export interface ProfileEntityCardProps<E extends AnyEntity> {
  /** Entity of the record */
  entity: E;
  /** The stored record (with its `id`), as read */
  record: NonNullable<EntityFormRendererProps<E, 'edit'>['defaultValues']>;
  /**
   * The card's fields, in order: summarised (the ones their `conditions` show for the
   * record; an empty one the viewer may edit as an "Ajouter" link opening the editor, an
   * empty read-only one as "—"), and edited (the ones the viewer may edit; read-only ones
   * show as "Label : value"; technical and generated ones only in the summary)
   */
  fields: readonly (keyof E['fields'] & string)[];
  /** Card heading (e.g. "Facturation") */
  label?: string;
  /** Accessible name of "Modifier" without `label` */
  editName?: string;
  /**
   * Replaces the field-by-field summary (e.g. an address as one block). The editor
   * still edits `fields`.
   */
  summary?: ReactNode;
  /**
   * Writes the card. Default: the form's writer (the record's written fields,
   * refusals as an inline message, no toast).
   */
  onSubmit?: EntityFormRendererProps<E, 'edit'>['onSubmit'];
  /** After a successful save (e.g. re-read the record) */
  onSaved?: () => void | Promise<void>;
  /** Under the summary: an action proper to the card */
  children?: ReactNode;
}

/**
 * Account card for some fields of one entity record: the summary of their values (settings
 * rows: label column, value beside it, fields hidden by their `conditions` left out; an
 * empty value the viewer may edit (`editableFor` the viewer's role, as the form) is an
 * "Ajouter" link opening the editor, an empty read-only one "—") and "Modifier" editing those fields in place (`EntityFormRenderer` with
 * `fields`, its own save, errors and confirmation inline). Several cards of one record each
 * get their own form (`formId`). Put several in a {@link ProfileSection} `group`; for a
 * section of one card use {@link ProfileEntitySection}.
 *
 * @version 0.1.0
 * @since 0.3.12
 * @author AMBROISE PARK Consulting
 */
export function ProfileEntityCard<E extends AnyEntity>({
  entity,
  record,
  fields,
  label,
  editName,
  summary,
  onSubmit,
  onSaved,
  children,
}: ProfileEntityCardProps<E>) {
  // Safe guard: isCrudModuleAvailable is a module-level constant (immutable after load).
  if (!isCrudModuleAvailable) return null;

  const { t } = useTranslation([entity.namespace, 'crud', 'dndev']);
  // The form's caller (EntityFormRenderer): an empty value it edits gets "Ajouter"
  const caller = useCaller();
  const descriptor = describeEntity(entity);
  // why: on edit, defaultValues is the stored row; read as a plain record for the summary
  const values = record as Record<string, unknown>;

  const items: DescriptionItem[] = fields.flatMap((name) => {
    const config = entity.fields[name]!;
    if (
      config.conditions &&
      !evaluateFieldConditions(config.conditions, values).visible
    ) {
      return [];
    }
    const label = translateFieldLabel(name, config, t);
    // A `displayValue` resolver shows something even for an empty value (formatValue)
    const addable =
      !config.options?.displayValue &&
      isEmptyFieldValue(values[name]) &&
      descriptor.fields[name]!.editableFor(caller, 'edit', values);
    return [
      {
        label,
        value: addable ? (
          <ProfileAddValue name={label} />
        ) : (
          formatValue(values[name], config, t, {
            asString: true,
            item: values,
          })
        ),
      },
    ];
  });

  return (
    <ProfileCard
      label={label}
      editName={editName}
      edit={({ close, saved }) => (
        <EntityFormRenderer<E, 'edit'>
          entity={entity}
          operation="edit"
          defaultValues={record}
          formId={`profile-${entity.name}-${fields.join('-')}`}
          fields={fields}
          onSubmit={onSubmit}
          onSaved={() => {
            saved();
            void onSaved?.();
          }}
          submitText={t('dndev:templates.profile.save')}
          onCancel={close}
          successPath={null}
          stickyActions={false}
          hideVisibilityInfo
        />
      )}
    >
      {summary ?? <DescriptionList items={items} orientation="rows" />}
      {children}
    </ProfileCard>
  );
}

/**
 * Props of {@link ProfileEntitySection}: the card's, without `label` (the section title is
 * the one heading) and `editName` (the section title names "Modifier").
 */
export interface ProfileEntitySectionProps<E extends AnyEntity>
  extends Omit<ProfileEntityCardProps<E>, 'editName' | 'label'> {
  /** Section heading */
  title: string;
  /** Icon before the heading */
  icon?: CardProps['icon'];
  /** One line under the heading saying what the section is used for */
  description?: string;
}

/**
 * Account section of one {@link ProfileEntityCard}: the section row (heading, icon, help
 * line) with the card of the record's `fields` (settings rows, "Modifier" in place). The
 * card has no heading of its own: one card, one heading, the section's (a card label
 * repeated it, "Entreprise" over "Identité de l'entreprise", owner 2026-12-01); "Modifier"
 * is named by the section title.
 *
 * @example
 * ```tsx
 * <ProfileEntitySection
 *   entity={accountEntity}
 *   record={account}
 *   title={t('sections.company')}
 *   description={t('sections.companyHint')}
 *   fields={['companyName', 'siret', 'vatNumber']}
 *   onSaved={reload}
 * />
 * ```
 *
 * @version 0.2.0
 * @since 0.3.6
 * @author AMBROISE PARK Consulting
 */
export function ProfileEntitySection<E extends AnyEntity>({
  title,
  icon,
  description,
  ...card
}: ProfileEntitySectionProps<E>) {
  return (
    <ProfileSection title={title} icon={icon} description={description} group>
      <ProfileEntityCard<E> {...card} editName={title} />
    </ProfileSection>
  );
}

/**
 * Account section with the sign-in identity, as settings rows: display name (when set),
 * login e-mail with its verification badge, and the password with "Changer", which sends a
 * link to change it to the login e-mail (the provider's reset e-mail; confirmation inline).
 * Rendered by {@link ProfileTemplate} (`identity`); an app that orders its sections itself
 * turns that off and places this one.
 *
 * @param props.namespace - i18n namespace for consumer overrides (e.g. the section title)
 *
 * @version 0.2.0
 * @since 0.3.6
 * @author AMBROISE PARK Consulting
 */
export function ProfileIdentitySection({ namespace }: { namespace?: string }) {
  if (!isAuthModuleAvailable) return null;

  const { t } = useTranslation(namespace ? [namespace, 'dndev'] : 'dndev');
  const user = useAuth('user');
  const sendPasswordResetEmail = useAuth('sendPasswordResetEmail');
  const [reset, setReset] = useState<'idle' | 'sending' | 'sent' | 'failed'>(
    'idle'
  );

  const email = user?.email;
  const sendReset = async () => {
    if (!email) return;
    setReset('sending');
    try {
      await sendPasswordResetEmail(email);
      setReset('sent');
    } catch (error) {
      console.error('[ProfileIdentitySection] password reset e-mail failed', error);
      setReset('failed');
    }
  };

  const items: DescriptionItem[] = [
    ...(user?.displayName
      ? [
          {
            label: t('templates.profile.identity.displayName'),
            value: user.displayName,
          },
        ]
      : []),
    ...(email
      ? [
          {
            label: t('templates.profile.identity.email'),
            value: (
              <Stack direction="row" align="center" gap="tight" wrap="wrap">
                <Text>{email}</Text>
                <Badge
                  variant={
                    user?.emailVerified
                      ? BADGE_VARIANT.SUCCESS
                      : BADGE_VARIANT.WARNING
                  }
                  as="span"
                >
                  {user?.emailVerified
                    ? t('templates.profile.identity.emailVerified')
                    : t('templates.profile.identity.emailUnverified')}
                </Badge>
              </Stack>
            ),
          },
          {
            label: t('templates.profile.identity.password'),
            value: (
              <Stack direction="row" align="center" justify="between" gap="medium" wrap="wrap">
                <Text variant="muted">
                  {t('templates.profile.identity.passwordHint')}
                </Text>
                <Button
                  variant={BUTTON_VARIANT.OUTLINE}
                  loading={reset === 'sending'}
                  disabled={reset === 'sending'}
                  onClick={() => void sendReset()}
                >
                  {t('templates.profile.identity.changePassword')}
                  <VisuallyHidden> {t('templates.profile.identity.password')}</VisuallyHidden>
                </Button>
              </Stack>
            ),
          },
        ]
      : []),
  ];

  return (
    <ProfileSection
      icon={User}
      title={t('templates.profile.identity.title')}
      description={t('templates.profile.identity.description')}
    >
      <Stack gap="medium">
        <DescriptionList items={items} orientation="rows" />
        {reset === 'sent' && (
          <Alert
            variant="success"
            description={t('templates.profile.identity.passwordSent', { email })}
          />
        )}
        {reset === 'failed' && (
          <Alert
            variant="error"
            description={t('templates.profile.identity.passwordFailed')}
          />
        )}
      </Stack>
    </ProfileSection>
  );
}

/** Props of {@link ProfileTile}. */
export interface ProfileTileProps {
  /** Small heading of the tile (e.g. "Dernière commande") */
  label: string;
  /** Icon before the label */
  icon?: CardProps['icon'];
  /** The tile's main line (e.g. "N° 1042 · Expédiée") */
  value: ReactNode;
  /** A muted line under it (e.g. the estimated delivery) */
  meta?: ReactNode;
  /** Between the value and `meta` (e.g. a delivery stage bar) */
  children?: ReactNode;
  /** Links or a button at the tile's foot */
  actions?: ReactNode;
}

/**
 * One status tile of the account page's status strip ({@link ProfileTemplate} `status`):
 * what changes from one visit to the next (the latest order and its delivery stage, the
 * cart), with its action. People open an account page for one task, tracking first
 * (Baymard, Accounts & Self-Service).
 *
 * @example
 * ```tsx
 * <ProfileTile icon={Package} label={t('lastOrder')} value={`N° ${order.number} · ${status}`}
 *   meta={t('delivery', { date })} actions={<Link path="/orders">{t('allOrders')}</Link>} />
 * ```
 *
 * @version 0.1.0
 * @since 0.3.12
 * @author AMBROISE PARK Consulting
 */
export function ProfileTile({
  label,
  icon,
  value,
  meta,
  children,
  actions,
}: ProfileTileProps) {
  return (
    <Card
      {...FLAT_CARD}
      content={
        <Stack gap="tight">
          {renderCardHeader(
            icon,
            <Text as="span" level="caption" variant="muted">
              {label}
            </Text>,
            undefined,
            'div'
          )}
          <Text level="body" weight="semibold">
            {value}
          </Text>
          {children}
          {meta && (
            <Text variant="muted" level="small">
              {meta}
            </Text>
          )}
          {actions && (
            <Stack direction="row" align="center" gap="medium" wrap="wrap">
              {actions}
            </Stack>
          )}
        </Stack>
      }
    />
  );
}

/**
 * ProfileTemplate props
 */
export interface ProfileTemplateProps {
  /** i18n namespace for consumer overrides (any `templates.profile.*` key) */
  namespace?: string;
  /** Path to billing/subscription management page */
  billingPath?: string;
  /** Page width (`PageContainer` variant), for an app whose pages all use one. @default 'docs' */
  pageVariant?: ComponentProps<typeof PageContainer>['variant'];
  /** Page heading (`h1`). Default: the user's display name, else e-mail */
  title?: string;
  /** Line under the heading. Default: the user's e-mail */
  subtitle?: string;
  /** Status next to the heading (e.g. a `Badge` with the account status). Default: the user's role */
  badge?: ReactNode;
  /**
   * Links to the app's core tasks (e.g. "Commander", "Mes commandes"), at the end of the
   * title row: account pages are where customers look for them.
   */
  actions?: ReactNode;
  /** Status message under the header (e.g. an `Alert` explaining the account status, with its action) */
  alert?: ReactNode;
  /**
   * Status strip under the header: {@link ProfileTile}s with what changes between visits
   * (the latest order and its delivery stage, the cart), side by side from tablet width.
   */
  status?: ReactNode;
  /** Built-in identity section (display name, login e-mail) first. Off: place {@link ProfileIdentitySection} yourself. @default true */
  identity?: boolean;
  /** Built-in security section (linked sign-in providers). @default true */
  security?: boolean;
  /** Built-in subscription section (plan, status, billing link). @default true */
  subscription?: boolean;
  /** Danger zone text: what deleting the account removes and keeps, in plain words. Default: a generic warning */
  deleteDescription?: string;
  /** App sections ({@link ProfileSection}, {@link ProfileEntitySection}), after the built-in ones, before the danger zone */
  children?: ReactNode;
}

/**
 * Profile Template — the account page
 *
 * Content in a `Section` inside the `PageContainer`, as app pages lay theirs out: same
 * content edge (theme gutters) and bottom spacing before the footer.
 *
 * The design (owner 2026-12-01, `docs/decisions/2026-12-01-account-page-mockup.html`):
 * Baymard (people come for one task, tracking first), Shopify customer accounts, Stripe /
 * Vercel / GitHub settings.
 *
 * 1. Header — the framework `PageTitle` (the app pages' h1 and spacing, at the h2 size: a
 *    settings page, not a hero; owner 2026-12-01, D4): title, status
 *    badge and subtitle under it, the photo when the user has one (no initials bubble);
 *    the app's `actions` (core tasks) at the end of the title row. No sign-out there: the
 *    app header has one (owner 2026-12-01, D5)
 * 2. `alert` — the app's status message
 * 3. `status` — the app's {@link ProfileTile}s (latest order, cart)
 * 4. Sections as settings rows ({@link ProfileSection}) on the page grid (three columns from
 *    laptop width, the status tiles one each): heading, icon and help line in the first
 *    column, the card(s) across the other two, values as label / value rows, one quiet
 *    "Modifier" per card editing it in place; heading above the card below laptop width.
 *    Built-in identity (sign-in e-mail, password), security, subscription (each one the app
 *    turns off), « Connected agents » when the app has an MCP server (`ConnectedAgents`:
 *    the AI agents the user allowed, each with [Disconnect]), then the app's sections (`children`)
 * 5. Danger zone — destructive outline: consequences in plain words and the delete
 *    button (then `ConfirmDeleteDialog` / `ReauthDialog`); once deleted, the home page
 * 6. Sign-out — the page's last line, a ghost button; signed out, the home page
 *
 * @example
 * ```tsx
 * <ProfileTemplate
 *   namespace="account"
 *   title={t('title')}
 *   badge={<Badge variant="success">{t('status.approved')}</Badge>}
 *   identity={false}
 *   security={false}
 *   subscription={false}
 *   deleteDescription={t('delete.hint')}
 * >
 *   <ProfileEntitySection entity={accountEntity} record={account} title={t('company')} fields={['companyName']} />
 *   <ProfileIdentitySection namespace="account" />
 * </ProfileTemplate>
 * ```
 *
 * @version 0.2.0
 * @since 0.0.1
 * @author AMBROISE PARK Consulting
 */
export function ProfileTemplate({
  namespace,
  billingPath = '/billing',
  pageVariant = 'docs',
  title,
  subtitle,
  badge,
  actions,
  alert,
  status,
  identity = true,
  security = true,
  subscription = true,
  deleteDescription,
  children,
}: ProfileTemplateProps) {
  // Safe guard: isAuthModuleAvailable is a module-level constant (immutable after load).

  if (!isAuthModuleAvailable) return null;

  const { t } = useTranslation(namespace ? [namespace, 'dndev'] : 'dndev');
  const navigate = useNavigate();

  const user = useAuth('user');
  const userSubscription = useAuth('userSubscription');
  const signOut = useAuth('signOut');
  const deletion = useDeleteAccount();

  // Deleted: the login is gone (user null), the visitor lands on the home page.
  const deleteRequested = useRef(false);
  useEffect(() => {
    if (deleteRequested.current && !user) navigate(HOME_PATH);
  }, [user, navigate]);
  const confirmDelete = async (password?: string) => {
    deleteRequested.current = true;
    await deletion.confirmDelete(password);
  };

  const displayName = user?.displayName ?? user?.email ?? '?';
  const initials = displayName
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  const lineUnderTitle = subtitle ?? user?.email;
  const leave = async () => {
    await signOut();
    navigate(HOME_PATH);
  };

  return (
    <PageContainer variant={pageVariant}>
      {/* The page title as on the app's pages (the h1, the status, the subtitle), at the
          settings size: the theme's h1 is hero-sized (owner 2026-12-01, D4) */}
      <PageTitle
        level="h2"
        title={title ?? displayName}
        meta={
          <Stack direction="row" align="center" gap="medium">
            {/* A photo only: no initials bubble for an account without one */}
            {user?.photoURL && (
              <Avatar
                src={user.photoURL}
                fallback={initials}
                alt={displayName}
              />
            )}
            <Stack gap="tight" align="start">
              {badge ??
                (user?.role && (
                  <Badge variant={BADGE_VARIANT.ACCENT}>{user.role}</Badge>
                ))}
              {lineUnderTitle && <Text variant="muted">{lineUnderTitle}</Text>}
            </Stack>
          </Stack>
        }
        actions={actions}
      />
      {/* A Section, like the app's pages: their content edge (gutters) and bottom spacing */}
      <Section textAlign="start">
        <Stack gap="large">
          {alert}

          {status && (
            <Grid cols={STATUS_COLS} gap="medium">
              {status}
            </Grid>
          )}

          {identity && <ProfileIdentitySection namespace={namespace} />}

          {security && (
            <ProfileSection
              icon={Lock}
              title={t('templates.profile.security.title')}
            >
              {user?.providerData && user.providerData.length > 0 && (
                <DescriptionList
                  orientation="rows"
                  items={[
                    {
                      label: t('templates.profile.security.linkedProviders'),
                      value: (
                        <Stack direction="row" gap="tight" wrap="wrap">
                          {user.providerData.map((provider) => (
                            <Badge
                              key={provider.providerId}
                              variant={BADGE_VARIANT.OUTLINE}
                            >
                              {provider.providerId}
                            </Badge>
                          ))}
                        </Stack>
                      ),
                    },
                  ]}
                />
              )}
            </ProfileSection>
          )}

          {subscription && (
            <ProfileSection
              icon={CreditCard}
              title={t('templates.profile.subscription.title')}
            >
              {userSubscription ? (
                <Stack gap="medium">
                  <DescriptionList
                    orientation="rows"
                    items={[
                      {
                        label: t('templates.profile.subscription.currentPlan'),
                        value: userSubscription.tier,
                      },
                      {
                        label: t('templates.profile.subscription.status'),
                        value: (
                          <Badge
                            variant={
                              userSubscription.isActive
                                ? BADGE_VARIANT.SUCCESS
                                : BADGE_VARIANT.MUTED
                            }
                            as="span"
                          >
                            {userSubscription.status}
                          </Badge>
                        ),
                      },
                    ]}
                  />
                  <Stack direction="row">
                    <Button
                      variant={BUTTON_VARIANT.OUTLINE}
                      onClick={() => {
                        window.location.href = billingPath;
                      }}
                    >
                      {t('templates.profile.subscription.manageBilling')}
                    </Button>
                  </Stack>
                </Stack>
              ) : (
                <Text variant="muted">
                  {t('templates.profile.subscription.noPlan')}
                </Text>
              )}
            </ProfileSection>
          )}

          {/* The AI agents the user allowed, when the app has an MCP server (ConnectedAgents) */}
          {hasAgentServer() && (
            <ProfileSection
              icon={Bot}
              title={t('templates.connectedAgents.title')}
              description={t('templates.connectedAgents.description')}
            >
              <ConnectedAgents />
            </ProfileSection>
          )}

          {/* App sections */}
          {children}

          {/* Danger zone — last, apart from routine edits, consequences in plain words */}
          <ProfileSection
            icon={Trash2}
            title={t('templates.profile.dangerZone.title')}
            tone="danger"
          >
            <Stack direction="row" align="center" justify="between" gap="medium" wrap="wrap">
              <Text variant="muted">
                {deleteDescription ??
                  t('templates.profile.dangerZone.deleteWarning')}
              </Text>
              <Button
                variant={BUTTON_VARIANT.OUTLINE}
                onClick={deletion.startDeleteFlow}
              >
                {t('templates.profile.dangerZone.deleteAccount')}
              </Button>
            </Stack>
          </ProfileSection>

          {/* Sign-out: the page's last line, the least prominent action (the app header has one too, D5) */}
          <Stack align="center">
            <Button variant={BUTTON_VARIANT.GHOST} icon={LogOut} onClick={leave}>
              {t('templates.profile.signOut')}
            </Button>
          </Stack>

          {/* Deletion Dialogs */}
          <ConfirmDeleteDialog
            open={deletion.showConfirmDialog}
            isLoading={deletion.isDeleting}
            error={deletion.error}
            onConfirm={() => confirmDelete()}
            onCancel={deletion.cancel}
          />
          <ReauthDialog
            open={deletion.showPasswordDialog}
            isLoading={deletion.isDeleting}
            error={deletion.error}
            onReauth={confirmDelete}
            onCancel={deletion.cancel}
          />
        </Stack>
      </Section>
    </PageContainer>
  );
}
