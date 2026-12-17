'use client';
// packages/templates/src/OAuthConsentTemplate.tsx

/**
 * @fileoverview OAuth consent template
 * @description The consent page of the app's auth as an OAuth 2.1 authorization server: an
 * agent (an MCP client) asks to act for the signed-in user, the user allows or refuses it.
 * @version 0.1.0
 * @since 0.5.0
 * @author AMBROISE PARK Consulting
 */

import { ArrowLeftRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { FC, ReactNode } from 'react';

import {
  Alert,
  Avatar,
  Button,
  BUTTON_VARIANT,
  Card,
  Spinner,
  Stack,
  Text,
} from '@donotdev/components';
import {
  safeSessionStorage,
  useAppConfig,
  useTranslation,
} from '@donotdev/core';
import type { OAuthConsentRequest } from '@donotdev/core';
import { AppIcon, useSearchParams } from '@donotdev/ui';

import { isAuthModuleAvailable, useAuth } from './authImports';
import { hasAgentServer } from './ConnectedAgents';

/** URL query of the consent page: the request's id, set by the authorization server. */
export const OAUTH_AUTHORIZATION_ID_QUERY = 'authorization_id';

/** Flat card (no glow, no shadow): the tiles and the signed-in box inside the page's card. */
const FLAT_CARD = { 'data-glow': 'blank', 'data-shadow': 'none' } as const;

/** Props for the OAuthConsentTemplate component. */
export interface OAuthConsentTemplateProps {
  /** The request's id. @default the `authorization_id` query of the page URL */
  authorizationId?: string;
  /**
   * App namespace read before the stock texts: its `templates.oauthConsent.*` keys replace the
   * framework's, only those it defines. @default the stock texts
   */
  namespace?: string;
}

/**
 * OAuth consent template - full consent page body.
 *
 * One card: the app's logo (`AppIcon`, `logo.svg`) and the client's initials, the question
 * with the app's name (app config), what the client will be able to do, who is signed in,
 * [Connect] / [Cancel], and the host the answer goes to, so a misleading client name (chosen
 * by the client itself) cannot hide where it goes. An agent connected here gets exactly the
 * rights of the user. [Connect] / [Cancel] answer through the auth provider
 * (`useAuth('getOAuthConsent')` reads the request), which sends the browser back to the client.
 * A request this user already allowed goes back at once. Needs an auth provider with an OAuth
 * server (Supabase Auth with `[auth.oauth_server]` on, its `authorization_url_path` = this
 * page's path).
 *
 * The « disconnect it in My account » note shows only when the app has an MCP server
 * (`hasAgentServer`), the condition under which the account page lists connected agents
 * (`ProfileTemplate`; an account page of its own places `ConnectedAgentsCard`).
 *
 * Accessibility: every state has the page's one `<h1>` (the question when the request is
 * shown, "Authorize an app" otherwise) at the h2 size; loading is a `status` region (Spinner),
 * errors an `alert` (Alert), the busy button `aria-busy`; the two identity tiles are
 * decorative (the heading names both). Put the template in a page with no other `<h1>`.
 *
 * Declare the page `auth: true`: the framework sends a signed-out visitor to sign in and back
 * to this URL, `authorization_id` included (proxy `?returnTo=`, AuthGuard). Until a user is
 * signed in the template shows a spinner.
 *
 * @example
 * ```tsx
 * export const meta: PageMeta = { route: '/oauth/consent', auth: true };
 *
 * export default function OAuthConsentPage() {
 *   return (
 *     <PageContainer>
 *       <Section contentWidth="narrow">
 *         <OAuthConsentTemplate />
 *       </Section>
 *     </PageContainer>
 *   );
 * }
 * ```
 *
 * @version 0.1.0
 * @since 0.5.0
 * @author AMBROISE PARK Consulting
 */
export const OAuthConsentTemplate: FC<OAuthConsentTemplateProps> = ({
  authorizationId,
  namespace,
}) => {
  const { t } = useTranslation(namespace ? [namespace, 'dndev'] : 'dndev');
  if (!isAuthModuleAvailable) {
    return (
      <ConsentLayout heading={t('templates.oauthConsent.heading')}>
        <Alert
          variant="error"
          description={t('templates.login.authNotAvailable')}
        />
      </ConsentLayout>
    );
  }
  return (
    <OAuthConsent authorizationId={authorizationId} namespace={namespace} />
  );
};

/**
 * The page's card: what precedes the question, the page's `<h1>` (at the h2 size: a form
 * page, not a hero), then the state's content.
 */
function ConsentLayout({
  identity,
  heading,
  children,
}: {
  identity?: ReactNode;
  heading: string;
  children: ReactNode;
}) {
  return (
    <Card>
      <Stack gap="medium">
        {identity}
        <Text as="h1" level="h2" textAlign="center">
          {heading}
        </Text>
        {children}
      </Stack>
    </Card>
  );
}

/** Up to two initials of a name. */
function initialsOf(name: string): string {
  return name
    .split(' ')
    .map((word) => word.charAt(0))
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

/** The host the answer goes to (the whole URI when it has none, e.g. a native app scheme). */
function redirectHost(uri: string): string {
  try {
    return new URL(uri).host || uri;
  } catch {
    return uri;
  }
}

type ConsentState =
  | { step: 'loading' }
  | { step: 'invalid' }
  | { step: 'ask'; request: OAuthConsentRequest }
  | { step: 'answering'; request: OAuthConsentRequest; approve: boolean };

/** Rendered only when @donotdev/auth is installed: its hooks are safe to call. */
function OAuthConsent({
  authorizationId,
  namespace,
}: OAuthConsentTemplateProps) {
  const { t } = useTranslation(namespace ? [namespace, 'dndev'] : 'dndev');
  const app = useAppConfig('name');
  const query = useSearchParams();
  const id = authorizationId ?? query.get(OAUTH_AUTHORIZATION_ID_QUERY);
  const user = useAuth('user');
  const getOAuthConsent = useAuth('getOAuthConsent');
  const approveOAuthConsent = useAuth('approveOAuthConsent');
  const denyOAuthConsent = useAuth('denyOAuthConsent');
  const [state, setState] = useState<ConsentState>({ step: 'loading' });
  const signedIn = Boolean(user);

  useEffect(() => {
    if (!signedIn) return;
    if (!id) return setState({ step: 'invalid' });
    let live = true;
    getOAuthConsent(id).then(
      // null: already allowed, the provider is sending the browser back to the client
      (request) => live && request && setState({ step: 'ask', request }),
      () => live && setState({ step: 'invalid' })
    );
    return () => {
      live = false;
    };
  }, [signedIn, id, getOAuthConsent]);

  if (state.step === 'invalid') {
    return (
      <ConsentLayout heading={t('templates.oauthConsent.heading')}>
        <Alert
          variant="error"
          description={t('templates.oauthConsent.invalid')}
        />
      </ConsentLayout>
    );
  }
  if (state.step === 'loading' || !id || !user) {
    return (
      <ConsentLayout heading={t('templates.oauthConsent.heading')}>
        <Spinner message={t('templates.oauthConsent.loading')} />
      </ConsentLayout>
    );
  }

  const { request } = state;
  const answer = (approve: boolean) => {
    setState({ step: 'answering', request, approve });
    // success: the provider redirects; a failure (expired meanwhile) is an invalid request
    (approve ? approveOAuthConsent : denyOAuthConsent)(id).catch(() =>
      setState({ step: 'invalid' })
    );
  };
  const answering = state.step === 'answering';
  const client = request.clientName;
  const account = user.email ?? user.displayName ?? '';

  return (
    <ConsentLayout
      identity={
        <Stack
          direction="row"
          align="center"
          justify="center"
          gap="medium"
          aria-hidden="true"
        >
          <Card {...FLAT_CARD}>
            <AppIcon size="xl" />
          </Card>
          <ArrowLeftRight />
          <Card {...FLAT_CARD}>
            <Avatar fallback={initialsOf(client)} />
          </Card>
        </Stack>
      }
      heading={t('templates.oauthConsent.title', { client, app })}
    >
      <Text textAlign="center">
        {t('templates.oauthConsent.rights', { app })}
      </Text>
      <Card {...FLAT_CARD}>
        <Stack direction="row" align="center" gap="tight">
          <Avatar
            src={user.photoURL ?? undefined}
            fallback={initialsOf(user.displayName ?? account)}
            alt=""
          />
          <Stack gap="none">
            <Text variant="muted" level="small">
              {t('templates.oauthConsent.signedInAs')}
            </Text>
            <Text weight="semibold">{account}</Text>
          </Stack>
        </Stack>
      </Card>
      <Stack gap="tight">
        <Button
          variant="primary"
          fullWidth
          onClick={() => answer(true)}
          disabled={answering}
          loading={answering && state.approve}
        >
          {t('templates.oauthConsent.approve')}
        </Button>
        <Button
          variant={BUTTON_VARIANT.OUTLINE}
          fullWidth
          onClick={() => answer(false)}
          disabled={answering}
          loading={answering && !state.approve}
        >
          {t('templates.oauthConsent.deny')}
        </Button>
      </Stack>
      <Stack gap="none">
        {hasAgentServer() && (
          <Text variant="muted" level="small" textAlign="center">
            {t('templates.oauthConsent.disconnectNote')}
          </Text>
        )}
        <Text variant="muted" level="small" textAlign="center">
          {t('templates.oauthConsent.redirect', {
            host: redirectHost(request.redirectUri),
          })}
        </Text>
      </Stack>
    </ConsentLayout>
  );
}
