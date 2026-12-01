'use client';
// packages/templates/src/ProfileTemplate.tsx

/**
 * @fileoverview Profile Template Component
 * @description Account page: a header (avatar, title, status badge, sign-out), an
 * optional status message, sections as cards (summary of values with a "Modifier"
 * action that edits the section in place, its own save and inline confirmation), app
 * sections, and the delete-account danger zone at the bottom. Uses only public
 * @donotdev/auth API.
 *
 * @version 0.2.0
 * @since 0.0.1
 * @author AMBROISE PARK Consulting
 */

import { CreditCard, Lock, LogOut, Trash2, User } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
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
  PageTitle,
  renderCardHeader,
  Section,
  Stack,
  Text,
  VisuallyHidden,
} from '@donotdev/components';
import type { CardProps, DescriptionItem } from '@donotdev/components';
import { evaluateFieldConditions, useTranslation } from '@donotdev/core';
import type { AnyEntity, EntityFormRendererProps } from '@donotdev/core';
import { EntityFormRenderer, PageContainer, useNavigate } from '@donotdev/ui';

import {
  isAuthModuleAvailable,
  useAuth,
  useDeleteAccount,
  ConfirmDeleteDialog,
  ReauthDialog,
} from './authImports';
import {
  formatValue,
  isCrudModuleAvailable,
  translateFieldLabel,
} from './crud/crudImports';

/** Where the visitor lands once signed out or deleted: the home page. */
const HOME_PATH = '/';

/**
 * A section row (phone, tablet, laptop, desktop): its title and help line above its card(s)
 * below laptop width; from laptop width the title column at the start, the card(s) to the
 * content edge (Stripe / Vercel settings).
 */
const SECTION_ROW_COLS: [string, string, string, string] = [
  'minmax(0, 1fr)',
  'minmax(0, 1fr)',
  'minmax(14rem, 18.75rem) minmax(0, 1fr)',
  'minmax(14rem, 18.75rem) minmax(0, 1fr)',
];

/** Cards of one section (`group`): side by side while each keeps 18rem, else stacked. */
const SECTION_CARDS_COLS = 'repeat(auto-fit, minmax(min(100%, 18rem), 1fr))';

/** Status tiles: side by side while each keeps 16rem, else stacked. */
const STATUS_COLS = 'repeat(auto-fit, minmax(min(100%, 16rem), 1fr))';

/** Sections are separated by a hairline under each one (the danger zone, last, has none). */
const sectionRowStyle = {
  paddingBlockEnd: 'var(--gap-lg)',
  borderBlockEnd: 'var(--border-hairline) solid var(--border)',
} as const;

/** The danger zone's card: a destructive-tinted outline, apart from routine sections. */
const dangerCardStyle = {
  borderColor: 'color-mix(in oklab, var(--destructive) 35%, var(--border))',
} as const;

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
 * the end), the summary, and the in-place editor. One change action per card, each with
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

  const header = (label || (edit && !editing)) && (
    <Stack direction="row" align="center" justify="between" gap="medium">
      {label ? (
        <Text as="h3" level="body" weight="semibold">
          {label}
        </Text>
      ) : (
        <span />
      )}
      {edit && !editing && (
        <Button
          ref={editButton}
          variant={BUTTON_VARIANT.LINK}
          onClick={() => {
            setSaved(false);
            setEditing(true);
          }}
        >
          {t('templates.profile.edit')}
          {(label ?? editName) && <VisuallyHidden> {label ?? editName}</VisuallyHidden>}
        </Button>
      )}
    </Stack>
  );

  return (
    <Card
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
          {edit && editing ? edit(controls) : children}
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
  /** `danger`: destructive heading and card outline, no hairline under (the last section). @default 'default' */
  tone?: 'default' | 'danger';
}

/**
 * One account section, a settings row: at the start its heading, icon and one help line;
 * then its card (or cards, `group`) up to the content edge. Below laptop width the heading
 * sits above the card. A hairline closes each section. Used by {@link ProfileTemplate} for
 * its own sections; apps add theirs as its children.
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
    <Grid
      cols={SECTION_ROW_COLS}
      gap="medium"
      align="start"
      style={danger ? undefined : sectionRowStyle}
    >
      <Stack gap="tight">
        {danger ? (
          // The other sections' heading size (renderCardHeader: h3 level), in the destructive colour
          <Text as="h2" level="h3" variant="destructive">
            {title}
          </Text>
        ) : (
          renderCardHeader(icon, title, undefined, 'h2')
        )}
        {description && (
          <Text variant="muted" level="small">
            {description}
          </Text>
        )}
      </Stack>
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
   * record), and edited (the ones the viewer may edit; read-only ones show as
   * "Label : value"; technical and generated ones only in the summary)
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
 * rows: label column, value beside it, empty as "—", fields hidden by their `conditions`
 * left out) and "Modifier" editing those fields in place (`EntityFormRenderer` with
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
    return [
      {
        label: translateFieldLabel(name, config, t),
        value: formatValue(values[name], config, t, {
          asString: true,
          item: values,
        }),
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

/** Props of {@link ProfileEntitySection}. */
export interface ProfileEntitySectionProps<E extends AnyEntity>
  extends Omit<ProfileEntityCardProps<E>, 'editName'> {
  /** Section heading */
  title: string;
  /** Icon before the heading */
  icon?: CardProps['icon'];
  /** One line under the heading saying what the section is used for */
  description?: string;
}

/**
 * Account section of one {@link ProfileEntityCard}: the section row (heading, icon, help
 * line) with the card of the record's `fields` (settings rows, "Modifier" in place).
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
   * Links to the app's core tasks (e.g. "Commander", "Mes commandes"), in the title row
   * before sign-out: account pages are where customers look for them. Give them more
   * weight than sign-out (primary / outline), which stays a ghost button.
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
 * 1. Header — the framework `PageTitle` (the app pages' h1 and spacing): title, status
 *    badge and subtitle under it, the photo when the user has one (no initials bubble);
 *    the app's `actions` (core tasks) then sign-out (ghost) at the end of the title row
 *    (on a phone, sign-out is the page's last line instead)
 * 2. `alert` — the app's status message
 * 3. `status` — the app's {@link ProfileTile}s (latest order, cart)
 * 4. Sections as settings rows ({@link ProfileSection}): heading, icon and help line at the
 *    start, the card(s) to the content edge, values as label / value rows, one quiet
 *    "Modifier" per card editing it in place; heading above the card below laptop width.
 *    Built-in identity (sign-in e-mail, password), security, subscription (each one the app
 *    turns off), then the app's sections (`children`)
 * 5. Danger zone — last, destructive outline: consequences in plain words and the delete
 *    button (then `ConfirmDeleteDialog` / `ReauthDialog`); once deleted or signed out, the
 *    home page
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
      {/* The page title as on the app's pages: the h1, the status, the subtitle */}
      <PageTitle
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
        actions={
          <>
            {actions}
            {/* The least prominent action of the page: ghost, last in the title row (phone: the page's last line) */}
            <Button
              className="dndev-hide-phone"
              variant={BUTTON_VARIANT.GHOST}
              icon={LogOut}
              onClick={leave}
            >
              {t('templates.profile.signOut')}
            </Button>
          </>
        }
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

          {/* Phone: sign-out is the page's last line (the title row keeps it from tablet up) */}
          <Stack className="dndev-phone-only" align="center">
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
