'use client';

/**
 * @fileoverview The console's Edit view: change what the bot says and, for who sets it up, what it can do
 * @description Its tabs in the URL (`EDIT_QUERY.tab`), under the draft bar: the texts, the buttons and
 * the switches are saved in the draft and go live with « Publish »; the answers are live once saved.
 * Who sets the bot up (the app's admins; on a tenant's bot, the app's super role) has everything;
 * a tenant's admin has the wording: no Actions tab, no list of buttons to change, no history. The
 * server decides and enforces who does what (`botCapabilities`, the entities' access).
 *
 * @version 0.5.3
 * @since 0.5.3
 * @author AMBROISE PARK Consulting
 */

import { lazy, Suspense } from 'react';

import {
  Card,
  Grid,
  Spinner,
  Stack,
  Tabs,
} from '@donotdev/components';
import type { ResponsiveTemplate } from '@donotdev/components';
import { useTranslation } from '@donotdev/core';
import { useQueryParams } from '@donotdev/ui';

import { ActionsTab } from './ActionsTab';
import { AnswersTab } from './AnswersTab';
import { useBotConsole, useTestPersonas } from './BotConsole';
import type { BotSettingsState } from './BotConsole';
import { ButtonsTab } from './ButtonsTab';
import { EDIT_QUERY, EDIT_TABS } from './consoleModel';
import type { EditTab } from './consoleModel';
import { DraftBar } from './DraftBar';
import { TextsTab } from './TextsTab';

/** The test chat, loaded for a tester only. */
const ChatbotTestPane = lazy(() => import('./ChatbotTestPane'));

/** The tabs and the test chat side by side on a desktop, stacked below. */
const TEST_COLS: ResponsiveTemplate = [
  'minmax(0, 1fr)',
  'minmax(0, 1fr)',
  'minmax(0, 1fr)',
  'minmax(0, 1fr) minmax(0, var(--panel-width-lg))',
];

/** The parameters one tab reads: gone when another opens. */
const TAB_QUERY = [
  EDIT_QUERY.answer,
  EDIT_QUERY.step,
  EDIT_QUERY.action,
  EDIT_QUERY.days,
  EDIT_QUERY.text,
  EDIT_QUERY.search,
  EDIT_QUERY.show,
  EDIT_QUERY.language,
  EDIT_QUERY.capability,
  EDIT_QUERY.after,
] as const;

/** Each tab's content. */
const TAB_VIEWS = {
  answers: <AnswersTab />,
  buttons: <ButtonsTab />,
  texts: <TextsTab />,
  actions: <ActionsTab />,
} as const satisfies Record<EditTab, unknown>;

/**
 * What the bot says and, for who sets it up, what it can do. Inside a `BotConsoleProvider`, for a
 * caller who may change the words (`editsWords`).
 *
 * @param props - The bot's settings, read by the page
 * @returns The view
 */
export function EditView({ settings }: { settings: BotSettingsState }) {
  const { t } = useTranslation('ai');
  const { setsUp } = useBotConsole();
  const { query, setQueries } = useQueryParams();
  const personas = useTestPersonas();

  const tabs = EDIT_TABS.filter((tab) => tab !== 'actions' || setsUp);
  const open = tabs.find((tab) => tab === query.get(EDIT_QUERY.tab)) ?? tabs[0];
  const editor = (
    <Tabs
      value={open}
      onValueChange={(value) =>
        setQueries(
          {
            ...Object.fromEntries(TAB_QUERY.map((name) => [name, null])),
            [EDIT_QUERY.tab]: value,
          },
          { preserveScroll: true }
        )
      }
      items={tabs.map((tab) => ({
        value: tab,
        label: t(`chatbotAdmin.console.tabs.${tab}`),
        content: TAB_VIEWS[tab],
      }))}
    />
  );

  return (
    <Stack gap="large">
      <DraftBar settings={settings} />
      {setsUp && personas !== null ? (
        <Grid cols={TEST_COLS} gap="large" align="start">
          {editor}
          <Card title={t('chatbotAdmin.console.test.title')}>
            <Suspense fallback={<Spinner />}>
              <ChatbotTestPane personas={personas} />
            </Suspense>
          </Card>
        </Grid>
      ) : (
        editor
      )}
    </Stack>
  );
}
