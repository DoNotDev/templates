'use client';

/**
 * @fileoverview The published versions, what each changes, restore: opened from the draft bar
 * @description In the draft bar's sheet (`DraftBar`). The versions published (the
 * `ai_bot_versions` CRUD: this bot's, newest first, the last `AI_LIMITS.BOT_VERSIONS_KEPT`): date
 * and note (the owner's apps have one or two admins: no author name). A row opens its version (the
 * URL's, `EDIT_QUERY.version`) in place of the list, with a way back: its note, then what it
 * changes from the settings published now (`useBotConsole().settings.published`), part by part
 * (texts, welcome buttons, scope buttons, actions on or off, approval modes, retention), « now » against
 * « this version ». « Restore into the draft » (the admin function's `botSettingsRestore`) copies
 * it into the draft, never publishing, and keeps the draft's approval modes; a second button
 * restores the version's modes too (a restore never silently turns a manual approval back to
 * automatic); when the kept modes differ from the version's, the screen says so
 * (`approvalDiffers`).
 *
 * @version 0.5.3
 * @since 0.5.0
 * @author AMBROISE PARK Consulting
 */

import * as v from 'valibot';

import {
  ActionButton,
  Alert,
  Badge,
  Button,
  Card,
  DataTable,
  DescriptionList,
  Skeleton,
  Spinner,
  Stack,
  Text,
} from '@donotdev/components';
import type { TableColumn } from '@donotdev/components';
import { BotSettingsSchema, formatDate, useTranslation } from '@donotdev/core';
import type {
  Action,
  BotSettingsRestoreInput,
  RestoreResult,
} from '@donotdev/core';
import {
  CrudLoadError,
  useCrudDocSafe,
  useCrudListSafe,
  useQueryParams,
} from '@donotdev/ui';

import {
  ConsoleWriteError,
  useAIAdminWrite,
  useBotCapabilityList,
  useBotConsole,
  useConsoleTarget,
} from './BotConsole';
import { EDIT_QUERY, HISTORY_LIST, versionChanges } from './consoleModel';
import type { SettingsChange } from './consoleModel';

/**
 * The published versions of the bot settings, then the one picked, with its restore. Inside a
 * `BotConsoleProvider`; the sheet around it has the title.
 *
 * @returns The list, or the version picked
 */
export function VersionHistory() {
  const { t, language } = useTranslation('ai');
  const { bot } = useBotConsole();
  const { aiBotVersionEntity } = useConsoleTarget().entities;
  const { query, setQueries } = useQueryParams();
  const openId = query.get(EDIT_QUERY.version);
  const show = (version: string) =>
    setQueries({ [EDIT_QUERY.version]: version }, { preserveScroll: true });
  const versions = useCrudListSafe(aiBotVersionEntity, {
    queryOptions: {
      where: [{ field: 'bot', operator: '==', value: bot }],
      orderBy: [{ field: 'publishedAt', direction: 'desc' }],
    },
    pagination: 'client',
  });
  type VersionRow = (typeof versions.processed)[number];

  if (openId !== null && openId !== HISTORY_LIST) {
    return (
      <Stack gap="medium">
        <Stack direction="row">
          <Button variant="link" onClick={() => show(HISTORY_LIST)}>
            {t('chatbotAdmin.console.history.all')}
          </Button>
        </Stack>
        <VersionDetail key={openId} versionId={openId} />
      </Stack>
    );
  }
  if (versions.loading) return <Spinner overlay />;
  if (versions.error) {
    return (
      <CrudLoadError
        error={versions.error}
        entity={t('chatbotAdmin.console.history.title')}
        onRetry={versions.refresh}
      />
    );
  }

  const columns: TableColumn<VersionRow>[] = [
    {
      key: 'publishedAt',
      title: t(
        'capability.botVersions.output.versions.fields.publishedAt.title'
      ),
      sticky: true,
      sortValue: (row) => row.publishedAt,
      render: (_value, row) =>
        formatDate(row.publishedAt, language, 'datetime'),
    },
    {
      key: 'note',
      title: t('capability.botVersions.output.versions.fields.note.title'),
      dataIndex: 'note',
      lines: 2,
      minWidth: '12rem',
    },
  ];

  return (
    <DataTable<VersionRow>
      data={versions.processed}
      columns={columns}
      getRowId={(row) => row.id}
      pagination={false}
      emptyState={t('chatbotAdmin.console.history.empty')}
      onRowOpen={(row) => show(row.id)}
    />
  );
}

/** One version: its note, what it changes from the settings published now, restore. */
function VersionDetail({ versionId }: { versionId: string }) {
  const { t, language } = useTranslation('ai');
  const { settings } = useBotConsole();
  const { aiBotEntity, aiBotVersionEntity } = useConsoleTarget().entities;
  const capabilities = useBotCapabilityList();
  const version = useCrudDocSafe(aiBotVersionEntity, versionId);
  const restore = useAIAdminWrite<BotSettingsRestoreInput, RestoreResult>(
    'botSettingsRestore',
    [aiBotEntity.collection]
  );

  if (version.error) {
    return (
      <CrudLoadError
        error={version.error}
        entity={t('capability.botVersion.title')}
        onRetry={version.refresh}
      />
    );
  }
  if (!version.data || settings === null) return <Skeleton lines={6} />;

  const groups = versionChanges({
    settings: v.parse(BotSettingsSchema, version.data.settings),
    current: settings.published,
  });
  const titleOf = (name: string) =>
    capabilities.data?.capabilities.find((cap) => cap.name === name)?.title ??
    name;
  const restored = restore.data;

  return (
    <Stack gap="medium">
      <Stack gap="tight">
        <Text as="h3" level="h5" weight="semibold">
          {version.data.note}
        </Text>
        <DescriptionList
          orientation="rows"
          items={[
            {
              label: t('capability.botVersion.output.publishedAt.title'),
              value: formatDate(version.data.publishedAt, language, 'datetime'),
            },
          ]}
        />
      </Stack>
      <Text variant="muted" level="small">
        {settings.publishedAt
          ? t('chatbotAdmin.console.history.comparedWith', {
              date: formatDate(settings.publishedAt, language, 'datetime'),
            })
          : t('chatbotAdmin.console.history.comparedWithCode')}
      </Text>
      {groups.length === 0 ? (
        <Alert variant="muted" title={t('chatbotAdmin.console.history.same')} />
      ) : (
        groups.map((group) => (
          <ChangeTable
            key={group.part}
            part={group.part}
            changes={group.changes}
            titleOf={titleOf}
          />
        ))
      )}
      <Card title={t('capability.botSettingsRestore.title')}>
        <Stack gap="medium">
          <Text variant="muted" level="small">
            {t('chatbotAdmin.console.history.restoreHelp')}
          </Text>
          <Stack direction="row" justify="end" gap="tight" wrap="wrap">
            <ActionButton
              variant="outline"
              confirmTitle={t('capability.botSettingsRestore.title')}
              confirmText={t(
                'chatbotAdmin.console.history.confirmWithApproval'
              )}
              confirmLabel={t('chatbotAdmin.console.history.restore')}
              cancelLabel={t('chatbotAdmin.console.cancel')}
              action={() => restore.mutateAsync({ versionId, approval: true })}
            >
              {t('chatbotAdmin.console.history.restoreWithApproval')}
            </ActionButton>
            <ActionButton
              variant="primary"
              intent="reload"
              confirmTitle={t('capability.botSettingsRestore.title')}
              confirmText={t('chatbotAdmin.console.history.confirm')}
              confirmLabel={t('chatbotAdmin.console.history.restore')}
              cancelLabel={t('chatbotAdmin.console.cancel')}
              action={() => restore.mutateAsync({ versionId, approval: false })}
            >
              {t('chatbotAdmin.console.history.restore')}
            </ActionButton>
          </Stack>
          <ConsoleWriteError error={restore.error} />
          {restored ? (
            <Alert
              variant={restored.approvalDiffers ? 'warning' : 'success'}
              title={t('chatbotAdmin.console.history.restored')}
              description={
                restored.approvalDiffers
                  ? t('chatbotAdmin.console.history.approvalDiffers')
                  : undefined
              }
            />
          ) : null}
        </Stack>
      </Card>
    </Stack>
  );
}

/** One row of a part's changes, as shown. */
interface ChangeRow {
  id: string;
  item: string;
  before: string;
  after: string;
}

/** A part's changes: what, now, this version. */
function ChangeTable({
  part,
  changes,
  titleOf,
}: {
  part: SettingsChange['part'];
  changes: readonly SettingsChange[];
  titleOf: (name: string) => string;
}) {
  const { t } = useTranslation('ai');
  const none = t('chatbotAdmin.console.none');
  const buttons = (list: readonly Action[] | null) =>
    list === null
      ? t('chatbotAdmin.console.history.codeButtons')
      : list.length === 0
        ? none
        : list
            .map((action) => action.title ?? titleOf(action.name))
            .join(' · ');
  const approval = (mode: 'auto' | 'manual' | null) =>
    mode === null
      ? t('chatbotAdmin.console.history.codeApproval')
      : t(
          `capability.botVersion.output.settings.fields.approval.options.${mode}`
        );
  const retention = (days: number | null) =>
    days === null
      ? t('chatbotAdmin.console.history.keptForever')
      : t('chatbotAdmin.console.history.days', { days });

  const override = (text: string | null) =>
    text ?? t('chatbotAdmin.console.history.noOverride');

  const rows: ChangeRow[] = changes.map((change, index) => {
    switch (change.part) {
      case 'texts':
        return {
          id: `${change.language}:${change.key}`,
          item: `${change.key} (${change.language.toUpperCase()})`,
          before: override(change.before),
          after: override(change.after),
        };
      case 'welcome':
        return {
          id: change.id,
          item: change.id,
          before: buttons(change.before),
          after: buttons(change.after),
        };
      case 'scope':
        return {
          id: 'scope',
          item: t('chatbotAdmin.console.history.parts.scope'),
          before: buttons(change.before),
          after: buttons(change.after),
        };
      case 'capabilities':
        return {
          id: change.name,
          item: titleOf(change.name),
          before: t(`chatbotAdmin.console.history.${change.before}`),
          after: t(`chatbotAdmin.console.history.${change.after}`),
        };
      case 'approval':
        return {
          id: change.name,
          item: titleOf(change.name),
          before: approval(change.before),
          after: approval(change.after),
        };
      case 'retention':
        return {
          id: `retention:${index}`,
          item: t('chatbotAdmin.console.history.parts.retention'),
          before: retention(change.before),
          after: retention(change.after),
        };
    }
  });

  const columns: TableColumn<ChangeRow>[] = [
    {
      key: 'item',
      title: t('chatbotAdmin.console.history.item'),
      dataIndex: 'item',
      minWidth: '10rem',
      lines: 2,
    },
    {
      key: 'before',
      title: t('chatbotAdmin.console.history.now'),
      dataIndex: 'before',
      lines: 2,
    },
    {
      key: 'after',
      title: t('chatbotAdmin.console.history.version'),
      dataIndex: 'after',
      lines: 2,
    },
  ];

  return (
    <Stack gap="tight">
      <Stack direction="row" align="center" gap="tight">
        <Text as="h4" level="h6" weight="semibold">
          {t(`chatbotAdmin.console.history.parts.${part}`)}
        </Text>
        <Badge variant="muted">{rows.length}</Badge>
      </Stack>
      <DataTable<ChangeRow>
        data={rows}
        columns={columns}
        getRowId={(row) => row.id}
        pagination={false}
      />
    </Stack>
  );
}
