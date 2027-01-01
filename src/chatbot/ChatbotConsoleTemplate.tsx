'use client';

/**
 * @fileoverview The bot console: one admin page, two tabs, Review and Edit
 * @description Review: what the bot did ({@link ReviewView}). Edit: what it says and does
 * ({@link EditView}), for who may change its words; others have Review alone, without tabs. The open
 * tab is the URL's (`VIEW_QUERY`; absent: Review); opening the other drops the parameters of the one
 * left. The page guards admins; the admin function and the `ai_*` entities' access check every read
 * and write.
 *
 * @version 0.5.3
 * @since 0.5.0
 * @author AMBROISE PARK Consulting
 */

import { Section, Spinner, Tabs } from '@donotdev/components';
import { useTranslation } from '@donotdev/core';
import { CrudLoadError, useCrudSafe, useQueryParams } from '@donotdev/ui';

import {
  BotConsoleProvider,
  useBotCapabilityList,
  useBotConsole,
} from './BotConsole';
import type { ChatbotConsoleTemplateProps } from './BotConsole';
import {
  CONSOLE_VIEWS,
  EDIT_QUERY,
  INBOX_QUERY,
  VIEW_QUERY,
} from './consoleModel';
import { EditView } from './EditView';
import { ReviewView } from './ReviewView';

/** Every parameter of both views: gone when the other opens. */
const VIEW_PARAMETERS = [
  ...Object.values(INBOX_QUERY),
  ...Object.values(EDIT_QUERY),
];

/**
 * The bot's admin console, for an admin page (the page guards admins; the server checks every
 * call anyway). The app's navigation names the page: the console has no title of its own.
 *
 * @example
 * ```tsx
 * // src/pages/AssistantPage.tsx
 * import type { PageMeta } from '@donotdev/core';
 * import { ChatbotConsoleTemplate } from '@donotdev/templates';
 * import { PageContainer } from '@donotdev/ui';
 *
 * export const meta: PageMeta = { auth: { required: true, role: 'admin' } };
 *
 * export default function AssistantPage() {
 *   return (
 *     <PageContainer variant="full">
 *       <ChatbotConsoleTemplate bot="shop" />
 *     </PageContainer>
 *   );
 * }
 * ```
 *
 * @example
 * ```tsx
 * // one bot per tenant: the open tenant's (its members, or the app's admins)
 * <ChatbotConsoleTemplate bot={tenantId} entities={tenantEntities} />
 * ```
 *
 * @param props - Bot, function name, entities
 * @returns The page's Section
 */
export function ChatbotConsoleTemplate(props: ChatbotConsoleTemplateProps) {
  return (
    <BotConsoleProvider {...props}>
      <Console />
    </BotConsoleProvider>
  );
}

function Console() {
  const { t } = useTranslation('ai');
  const crudReady = useCrudSafe('status') === 'ready';
  const { settings, loading, error, refresh, editsWords } = useBotConsole();
  const capabilities = useBotCapabilityList();
  const { query, setQueries } = useQueryParams();

  if (!crudReady || loading || capabilities.isLoading)
    return <Spinner overlay />;
  if (error || capabilities.error || settings === null) {
    return (
      <CrudLoadError
        error={error ?? capabilities.error}
        entity={t('chatbotAdmin.console.draft.settings')}
        onRetry={() => (capabilities.error ? capabilities.refetch() : refresh())}
      />
    );
  }
  if (!editsWords) {
    return (
      <Section textAlign="start">
        <ReviewView />
      </Section>
    );
  }

  const views = {
    review: <ReviewView />,
    edit: <EditView settings={settings} />,
  };
  const [first] = CONSOLE_VIEWS;
  return (
    <Section textAlign="start">
      <Tabs
        value={
          CONSOLE_VIEWS.find((view) => view === query.get(VIEW_QUERY)) ?? first
        }
        onValueChange={(value) =>
          setQueries({
            ...Object.fromEntries(VIEW_PARAMETERS.map((name) => [name, null])),
            [VIEW_QUERY]: value,
          })
        }
        items={CONSOLE_VIEWS.map((view) => ({
          value: view,
          label: t(`chatbotAdmin.console.views.${view}`),
          content: views[view],
        }))}
      />
    </Section>
  );
}
