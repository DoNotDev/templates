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

import { useEffect, useState } from 'react';
import type { FC } from 'react';

import { Alert, Button, Card, Spinner, Stack, Text } from '@donotdev/components';
import { useTranslation } from '@donotdev/core';
import type { OAuthConsentRequest } from '@donotdev/core';
import { useSearchParams } from '@donotdev/ui';

import { isAuthModuleAvailable, useAuth } from './authImports';

/** URL query of the consent page: the request's id, set by the authorization server. */
export const OAUTH_AUTHORIZATION_ID_QUERY = 'authorization_id';

/** Props for the OAuthConsentTemplate component. */
export interface OAuthConsentTemplateProps {
  /** The request's id. @default the `authorization_id` query of the page URL */
  authorizationId?: string;
}

/**
 * OAuth consent template - full consent page body.
 *
 * Reads the request (`useAuth('getOAuthConsent')`) and shows who asks: the client's name,
 * which the client chose itself, and the host its answer goes to, so a misleading name cannot
 * hide where it goes. An agent allowed here gets exactly the rights of the user. [Allow] /
 * [Deny] answer through the auth provider, which sends the browser back to the client. A
 * request this user already allowed goes back at once. Needs an auth provider with an OAuth
 * server (Supabase Auth with `[auth.oauth_server]` on, its `authorization_url_path` = this
 * page's path).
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
export const OAuthConsentTemplate: FC<OAuthConsentTemplateProps> = ({ authorizationId }) => {
  const { t } = useTranslation('dndev');
  if (!isAuthModuleAvailable) {
    return <Alert variant="error" description={t('templates.login.authNotAvailable')} />;
  }
  return <OAuthConsent authorizationId={authorizationId} />;
};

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
function OAuthConsent({ authorizationId }: OAuthConsentTemplateProps) {
  const { t } = useTranslation('dndev');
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
    return <Alert variant="error" description={t('templates.oauthConsent.invalid')} />;
  }
  if (state.step === 'loading' || !id) {
    return <Spinner message={t('templates.oauthConsent.loading')} />;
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

  return (
    <Card
      title={t('templates.oauthConsent.title', { client })}
      subtitle={t('templates.oauthConsent.description', { client })}
      footer={
        <Stack direction="row" gap="medium" wrap="wrap">
          <Button
            variant="primary"
            onClick={() => answer(true)}
            disabled={answering}
            loading={answering && state.approve}
          >
            {t('templates.oauthConsent.approve')}
          </Button>
          <Button
            variant="outline"
            onClick={() => answer(false)}
            disabled={answering}
            loading={answering && !state.approve}
          >
            {t('templates.oauthConsent.deny')}
          </Button>
        </Stack>
      }
    >
      <Stack gap="tight">
        <Text>{t('templates.oauthConsent.rights')}</Text>
        <Text variant="muted">
          {t('templates.oauthConsent.redirect', { host: redirectHost(request.redirectUri) })}
        </Text>
      </Stack>
    </Card>
  );
}
