'use client';

/**
 * @fileoverview The Edit view's draft bar: what the draft changes, « Publish », the refusals, the history
 * @description One card above the tabs: whether the draft differs from the published settings (counted by
 * part: texts, capabilities, approvals, welcome buttons, scope buttons, retention), when the settings
 * were last published and, when there is something to publish, the version's note (« What
 * changed? », required, at most `AI_LIMITS.VERSION_NOTE_MAX` characters) with « Publish »
 * (`botSettingsPublish`). Who may change the wording only sees and publishes the texts
 * (`withDraftTexts`, `botTextsPublish`), without the history. A refused publish lists the server's reasons (manual approval without an
 * approval step, a text of an unknown key, an unknown welcome variant, a button leading nowhere), each opening its tab. The
 * history (`VersionHistory`: what each version changes, and its restore) opens in a sheet, the
 * URL's (`EDIT_QUERY.version`). The settings are the console's `ai_bots` row (read once,
 * `BotConsoleProvider`); publishing is the admin function's.
 *
 * @version 0.5.3
 * @since 0.5.0
 * @author AMBROISE PARK Consulting
 */

import { History } from 'lucide-react';
import { useId, useRef } from 'react';

import {
  Alert,
  Badge,
  Button,
  Card,
  Label,
  List,
  Sheet,
  Stack,
  Text,
  Textarea,
} from '@donotdev/components';
import {
  AI_LIMITS,
  DEFAULT_BOT_SETTINGS,
  formatDate,
  useMutation,
  useTranslation,
  withDraftTexts,
} from '@donotdev/core';
import { useQueryParams } from '@donotdev/ui';

import { ConsoleRefusal, useBotConsole } from './BotConsole';
import type { BotSettingsState } from './BotConsole';
import {
  EDIT_QUERY,
  HISTORY_LIST,
  issueTab,
  settingsChanges,
} from './consoleModel';
import type { SettingsChange } from './consoleModel';
import { VersionHistory } from './VersionHistory';

/** The parts counted, in order. */
const PARTS: readonly SettingsChange['part'][] = [
  'texts',
  'capabilities',
  'approval',
  'welcome',
  'scope',
  'retention',
];

/**
 * The draft against the published settings, with « Publish ». Renders inside a `BotConsoleProvider`.
 *
 * @param props - The bot's settings, read by the page
 * @returns The bar
 */
export function DraftBar({ settings }: { settings: BotSettingsState }) {
  const { t, language } = useTranslation('ai');
  const { publish, setsUp } = useBotConsole();
  const { query, setQueries } = useQueryParams();
  const send = useMutation({ mutationFn: publish });
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const noteId = useId();

  const changes = settingsChanges(
    settings.published,
    setsUp
      ? settings.draft
      : withDraftTexts(
          settings.published ?? DEFAULT_BOT_SETTINGS,
          settings.draft
        )
  );
  const counts = PARTS.map((part) => ({
    part,
    count: changes.filter((change) => change.part === part).length,
  })).filter(({ count }) => count > 0);
  const pending =
    changes.length > 0 || (setsUp && settings.published === null);
  const showHistory = (version: string | null) =>
    setQueries({ [EDIT_QUERY.version]: version }, { preserveScroll: true });

  /** Publishes with the note typed; an empty one is the browser's to refuse (`required`). */
  const publishNote = () => {
    const field = noteRef.current;
    if (!field) return;
    field.value = field.value.trim();
    if (field.reportValidity()) send.mutate(field.value);
  };

  return (
    <Card>
      <Stack gap="medium">
        <Stack
          direction="row"
          justify="between"
          align="center"
          gap="medium"
          wrap="wrap"
        >
          <Stack gap="tight">
            <Stack direction="row" align="center" gap="tight" wrap="wrap">
              <Badge variant={pending ? 'warning' : 'success'}>
                {pending
                  ? t('chatbotAdmin.console.draft.pending')
                  : t('chatbotAdmin.console.draft.live')}
              </Badge>
              <Text weight="medium">
                {counts.length > 0
                  ? counts
                      .map(({ part, count }) =>
                        t(`chatbotAdmin.console.draft.parts.${part}`, { count })
                      )
                      .join(' · ')
                  : t('chatbotAdmin.console.draft.clean')}
              </Text>
            </Stack>
            <Text variant="muted" level="small">
              {settings.publishedAt
                ? t('chatbotAdmin.console.draft.publishedAt', {
                    date: formatDate(
                      settings.publishedAt,
                      language,
                      'datetime'
                    ),
                  })
                : t('chatbotAdmin.console.draft.neverPublished')}
            </Text>
          </Stack>
          {setsUp ? (
            <Button
              variant="outline"
              icon={History}
              onClick={() => showHistory(HISTORY_LIST)}
            >
              {t('chatbotAdmin.console.history.title')}
            </Button>
          ) : null}
        </Stack>
        {pending ? (
          <Stack gap="tight">
            <Label htmlFor={noteId}>
              {t('chatbotAdmin.console.draft.note')}
            </Label>
            <Textarea
              id={noteId}
              ref={noteRef}
              rows={2}
              required
              maxLength={AI_LIMITS.VERSION_NOTE_MAX}
              placeholder={t('chatbotAdmin.console.draft.notePlaceholder')}
            />
            <Stack direction="row" justify="end">
              <Button
                intent="publish"
                variant="primary"
                loading={send.isPending}
                onClick={publishNote}
              >
                {t('chatbotAdmin.console.draft.publish')}
              </Button>
            </Stack>
          </Stack>
        ) : null}
        {send.error instanceof ConsoleRefusal ? (
          <Alert
            variant="error"
            title={t('chatbotAdmin.console.draft.refused')}
            description={
              <List
                density="dense"
                items={send.error.issues.map((issue, index) => {
                  const tab = issueTab(issue.path);
                  return (
                    <Stack
                      key={`${issue.path ?? ''}:${index}`}
                      direction="row"
                      align="center"
                      gap="tight"
                      wrap="wrap"
                    >
                      <Text as="span" level="small">
                        {issue.message}
                      </Text>
                      {tab ? (
                        <Button
                          variant="link"
                          onClick={() =>
                            setQueries(
                              { [EDIT_QUERY.tab]: tab },
                              { preserveScroll: true }
                            )
                          }
                        >
                          {t(`chatbotAdmin.console.tabs.${tab}`)}
                        </Button>
                      ) : null}
                    </Stack>
                  );
                })}
              />
            }
          />
        ) : send.error ? (
          <Alert
            variant="error"
            title={t('chatbotAdmin.console.draft.publishFailed')}
          />
        ) : null}
        {send.isSuccess && !pending ? (
          <Alert
            variant="success"
            title={t('chatbotAdmin.console.draft.published')}
          />
        ) : null}
      </Stack>
      {setsUp && query.get(EDIT_QUERY.version) !== null ? (
        <Sheet
          open
          onOpenChange={(next) => (next ? undefined : showHistory(null))}
          title={t('chatbotAdmin.console.history.title')}
          description={t('chatbotAdmin.console.history.description')}
        >
          <VersionHistory />
        </Sheet>
      ) : null}
    </Card>
  );
}
