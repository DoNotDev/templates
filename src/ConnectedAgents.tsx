'use client';
// packages/templates/src/ConnectedAgents.tsx

/**
 * @fileoverview Connected agents: the AI agents a user allowed, and disconnecting one
 * @description Decision `2026-12-14-agent-access` (D3). When the app has an MCP server (the
 * Next build sets `NEXT_PUBLIC_DNDEV_MCP_PATH`: its `ai` function has `mcp`), the account page
 * lists the OAuth clients (agents) the signed-in user allowed on the consent page
 * (`OAuthConsentTemplate`), each with its site and the date it was allowed, and
 * [Disconnect] takes the grant back at once (`useAuth('listOAuthGrants')`,
 * `useAuth('revokeOAuthGrant')`: Supabase `auth.oauth.listGrants` / `revokeGrant`). Without an
 * MCP server or without @donotdev/auth, nothing renders. `ProfileTemplate` shows it as one of
 * its sections; an account page of its own places {@link ConnectedAgentsCard} (a card grid) or
 * {@link ConnectedAgents} (inside its own section).
 * @version 0.1.0
 * @since 0.5.0
 * @author AMBROISE PARK Consulting
 */

import { Bot } from 'lucide-react';
import { useEffect, useState } from 'react';

import {
  Alert,
  Button,
  BUTTON_VARIANT,
  Card,
  Spinner,
  Stack,
  Text,
  VisuallyHidden,
} from '@donotdev/components';
import { formatDate, getPlatformEnvVar, useTranslation } from '@donotdev/core';
import type { OAuthGrant } from '@donotdev/core';

import { isAuthModuleAvailable, useAuth } from './authImports';

/** The public env variable the Next build sets when the app has an MCP server (its site path). */
const MCP_PATH_ENV = 'DNDEV_MCP_PATH';

/** Flat account card (the account page's look: `ProfileCard`). */
const FLAT_CARD = { 'data-glow': 'blank', 'data-shadow': 'none' } as const;

/**
 * Whether the app has an MCP server agents connect to (the Next build found its `ai` function
 * with `mcp`).
 *
 * @returns True when « Connected agents » applies
 */
export function hasAgentServer(): boolean {
  return Boolean(getPlatformEnvVar(MCP_PATH_ENV));
}

/** The host of a client's site (the whole value when it is no URL). */
function siteHost(uri: string): string {
  try {
    return new URL(uri).host || uri;
  } catch {
    return uri;
  }
}

type AgentsState =
  | { step: 'loading' }
  | { step: 'failed' }
  | { step: 'ready'; grants: OAuthGrant[] };

type Notice = { variant: 'success' | 'error'; text: string } | null;

/** Rendered only with @donotdev/auth installed: its hooks are safe to call. */
function AgentList() {
  const { t, language } = useTranslation('dndev');
  const user = useAuth('user');
  const listOAuthGrants = useAuth('listOAuthGrants');
  const revokeOAuthGrant = useAuth('revokeOAuthGrant');
  const [state, setState] = useState<AgentsState>({ step: 'loading' });
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const uid = user?.id ?? null;

  useEffect(() => {
    if (!uid) return;
    let live = true;
    listOAuthGrants().then(
      (grants) => live && setState({ step: 'ready', grants }),
      (error: unknown) => {
        console.error('[ConnectedAgents] listing the grants failed', error);
        if (live) setState({ step: 'failed' });
      }
    );
    return () => {
      live = false;
    };
  }, [uid, listOAuthGrants]);

  if (state.step === 'failed') {
    return <Alert variant="error" description={t('templates.connectedAgents.loadFailed')} />;
  }
  if (state.step === 'loading') {
    return <Spinner message={t('templates.connectedAgents.loading')} />;
  }

  const disconnect = async (grant: OAuthGrant) => {
    const client = grant.clientName;
    setBusy(grant.clientId);
    setNotice(null);
    try {
      await revokeOAuthGrant(grant.clientId);
      setState({
        step: 'ready',
        grants: state.grants.filter((g) => g.clientId !== grant.clientId),
      });
      setNotice({ variant: 'success', text: t('templates.connectedAgents.disconnected', { client }) });
    } catch (error) {
      console.error('[ConnectedAgents] revoking the grant failed', error);
      setNotice({ variant: 'error', text: t('templates.connectedAgents.disconnectFailed', { client }) });
    } finally {
      setBusy(null);
    }
  };

  return (
    <Stack gap="medium">
      {notice && <Alert variant={notice.variant} description={notice.text} />}
      {state.grants.length === 0 ? (
        <Text variant="muted">{t('templates.connectedAgents.empty')}</Text>
      ) : (
        state.grants.map((grant) => (
          <Stack
            key={grant.clientId}
            direction="row"
            align="center"
            justify="between"
            gap="medium"
            wrap="wrap"
          >
            <Stack gap="none">
              <Text weight="semibold">{grant.clientName}</Text>
              <Text variant="muted" level="small">
                {[
                  ...(grant.clientUri ? [siteHost(grant.clientUri)] : []),
                  t('templates.connectedAgents.grantedAt', {
                    date: formatDate(grant.grantedAt, language, 'long'),
                  }),
                ].join(' · ')}
              </Text>
            </Stack>
            <Button
              variant={BUTTON_VARIANT.OUTLINE}
              loading={busy === grant.clientId}
              disabled={busy !== null}
              onClick={() => void disconnect(grant)}
            >
              {t('templates.connectedAgents.disconnect')}
              <VisuallyHidden> {grant.clientName}</VisuallyHidden>
            </Button>
          </Stack>
        ))
      )}
    </Stack>
  );
}

/**
 * The connected agents' list with [Disconnect] (see the file header), for an account page's
 * own section. Renders nothing without an MCP server ({@link hasAgentServer}) or without
 * @donotdev/auth. Until a user is signed in it shows a spinner.
 *
 * @example
 * ```tsx
 * <ProfileSection icon={Bot} title={t('agents')}>
 *   <ConnectedAgents />
 * </ProfileSection>
 * ```
 *
 * @version 0.1.0
 * @since 0.5.0
 * @author AMBROISE PARK Consulting
 */
export function ConnectedAgents() {
  if (!isAuthModuleAvailable || !hasAgentServer()) return null;
  return <AgentList />;
}

/**
 * « Connected agents » as one flat account card (icon, `h2` title, one help line, the list):
 * for an account page laid out as a grid of cards. Renders nothing without an MCP server or
 * without @donotdev/auth: place it unconditionally.
 *
 * @example
 * ```tsx
 * <Section gridCols={ACCOUNT_GRID}>
 *   <LoginCard />
 *   <ConnectedAgentsCard />
 * </Section>
 * ```
 *
 * @version 0.1.0
 * @since 0.5.0
 * @author AMBROISE PARK Consulting
 */
export function ConnectedAgentsCard() {
  const { t } = useTranslation('dndev');
  if (!isAuthModuleAvailable || !hasAgentServer()) return null;
  return (
    <Card
      {...FLAT_CARD}
      icon={Bot}
      title={t('templates.connectedAgents.title')}
      titleAs="h2"
      subtitle={t('templates.connectedAgents.description')}
      content={<AgentList />}
    />
  );
}
