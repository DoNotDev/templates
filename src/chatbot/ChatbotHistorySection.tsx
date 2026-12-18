'use client';
// packages/templates/src/chatbot/ChatbotHistorySection.tsx

/**
 * @fileoverview The console's history: the published versions, what each changes, restore
 * @description The versions published (the `ai_bot_versions` CRUD: this bot's, newest first,
 * the last `AI_LIMITS.BOT_VERSIONS_KEPT`): date and note (the owner's apps have one or two
 * admins: no author name). A row opens its version (`useCrudDoc`) beside the list (laptop and
 * wider, the newest open until another is picked; a sheet below): its note, then what it changes from the settings published now
 * (`useBotConsole().settings.published`), part by part (text overrides, welcome buttons, scope
 * buttons, actions on or off, approval modes, retention), « now » against « this version ».
 * « Restore into the draft » (the admin function's `botSettingsRestore`) copies it into the
 * draft, never publishing: the draft's approval modes are kept unless the box « also restore its
 * approval modes » is ticked (a restore never silently turns a manual approval back to
 * automatic); when the kept modes differ from the version's, the screen says so
 * (`approvalDiffers`).
 *
 * @version 0.2.0
 * @since 0.5.0
 * @author AMBROISE PARK Consulting
 */

import { useId, useState } from 'react';

import * as v from 'valibot';

import {
  ActionButton,
  Alert,
  Badge,
  Card,
  Checkbox,
  DataTable,
  DescriptionList,
  Grid,
  Label,
  Sheet,
  Skeleton,
  Spinner,
  Stack,
  Text,
} from '@donotdev/components';
import type { ResponsiveTemplate, TableColumn } from '@donotdev/components';
import { BotSettingsSchema, formatDate, useBreakpoint, useTranslation } from '@donotdev/core';
import type { Action, BotSettingsRestoreInput, RestoreResult } from '@donotdev/core';
import { CrudLoadError } from '@donotdev/ui';

import { useCrudDoc, useCrudList } from '../crud/crudImports';
import {
  ConsoleHeading,
  ConsoleRefusal,
  useAIAdminWrite,
  useBotCapabilityList,
  useBotConsole,
  useConsoleTarget,
} from './BotConsole';
import { versionChanges } from './consoleModel';
import type { SettingsChange } from './consoleModel';
import { ConsoleScope } from './ConsoleScope';
import type { ChatbotSectionProps } from './ConsoleScope';

/** List and version side by side from laptop width (2 : 3), stacked below. */
const SPLIT_COLS: ResponsiveTemplate = [
  'minmax(0, 1fr)',
  'minmax(0, 1fr)',
  'minmax(0, 2fr) minmax(0, 3fr)',
  'minmax(0, 2fr) minmax(0, 3fr)',
];

/**
 * The published versions of the bot settings, and restore. In `ChatbotConsoleTemplate`, or alone
 * on an admin page.
 *
 * @param props - When alone: the bot, the `ai` function, the entities, the sections' pages
 * @returns The section
 */
export function ChatbotHistorySection(props: ChatbotSectionProps) {
  return (
    <ConsoleScope {...props}>
      <History />
    </ConsoleScope>
  );
}

function History() {
  const { t, language } = useTranslation('ai');
  const { bot } = useBotConsole();
  const { aiBotVersionEntity } = useConsoleTarget().entities;
  const wide = useBreakpoint('isLaptopOrDesktop');
  const [openId, setOpenId] = useState<string | null>(null);
  // every version kept (at most `AI_LIMITS.BOT_VERSIONS_KEPT`): one read, newest first
  const versions = useCrudList(aiBotVersionEntity, {
    queryOptions: {
      where: [{ field: 'bot', operator: '==', value: bot }],
      orderBy: [{ field: 'publishedAt', direction: 'desc' }],
    },
    pagination: 'client',
  });
  type VersionRow = (typeof versions.processed)[number];

  if (versions.loading) return <Spinner overlay />;

  // beside the list, the newest version shows until another is picked; below laptop width
  // nothing opens by itself (it would cover the list with a sheet)
  const shownId = openId ?? (wide ? (versions.processed[0]?.id ?? null) : null);

  const columns: TableColumn<VersionRow>[] = [
    {
      key: 'publishedAt',
      title: t('capability.botVersions.output.versions.fields.publishedAt.title'),
      sticky: true,
      sortValue: (row) => row.publishedAt,
      render: (_value, row) => (
        <Text as="span" weight={row.id === shownId ? 'semibold' : undefined}>
          {formatDate(row.publishedAt, language, 'datetime')}
        </Text>
      ),
    },
    {
      key: 'note',
      title: t('capability.botVersions.output.versions.fields.note.title'),
      dataIndex: 'note',
      lines: 2,
      minWidth: '12rem',
    },
  ];

  const detail = shownId ? <VersionDetail key={shownId} versionId={shownId} /> : null;

  return (
    <Stack gap="large">
      <ConsoleHeading
        title={t('chatbotAdmin.console.sections.history')}
        description={t('chatbotAdmin.console.descriptions.history')}
      />
      {versions.error ? (
        <CrudLoadError
          error={versions.error}
          entity={t('chatbotAdmin.console.sections.history')}
          onRetry={versions.refresh}
        />
      ) : (
        <Grid cols={SPLIT_COLS} gap="large" align="start">
          <DataTable<VersionRow>
            data={versions.processed}
            columns={columns}
            getRowId={(row) => row.id}
            pagination={false}
            emptyState={t('chatbotAdmin.console.history.empty')}
            onRowOpen={(row) => setOpenId(row.id)}
          />
          {wide ? <Card>{detail ?? <Text variant="muted">{t('chatbotAdmin.console.history.pick')}</Text>}</Card> : null}
        </Grid>
      )}
      {!wide && detail ? (
        <Sheet
          open
          onOpenChange={(next) => (next ? undefined : setOpenId(null))}
          title={t('capability.botVersion.title')}
        >
          {detail}
        </Sheet>
      ) : null}
    </Stack>
  );
}

/** One version: its note, what it changes from the settings published now, restore. */
function VersionDetail({ versionId }: { versionId: string }) {
  const { t, language } = useTranslation('ai');
  const { settings } = useBotConsole();
  const { aiBotEntity, aiBotVersionEntity } = useConsoleTarget().entities;
  const capabilities = useBotCapabilityList();
  const version = useCrudDoc(aiBotVersionEntity, versionId);
  const restore = useAIAdminWrite<BotSettingsRestoreInput, RestoreResult>(
    'botSettingsRestore',
    [aiBotEntity.collection]
  );
  const [withApproval, setWithApproval] = useState(false);
  const approvalId = useId();

  if (version.error) {
    return (
      <CrudLoadError
        error={version.error}
        entity={t('capability.botVersion.title')}
        onRetry={version.refresh}
      />
    );
  }
  // the console's settings are read before any section renders
  if (!version.data || settings === null) return <Skeleton lines={6} />;

  const groups = versionChanges({
    // fail loud: the server checked the settings against the same schema when it published them
    settings: v.parse(BotSettingsSchema, version.data.settings),
    current: settings.published,
  });
  const titleOf = (name: string) =>
    capabilities.data?.capabilities.find((cap) => cap.name === name)?.title ?? name;
  const issues =
    restore.error === null
      ? []
      : restore.error instanceof ConsoleRefusal
        ? restore.error.issues
        : [{ message: t('chatbotAdmin.console.saveFailed') }];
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
          <ChangeTable key={group.part} part={group.part} changes={group.changes} titleOf={titleOf} />
        ))
      )}
      <Card title={t('capability.botSettingsRestore.title')}>
        <Stack gap="medium">
          <Text variant="muted" level="small">
            {t('chatbotAdmin.console.history.restoreHelp')}
          </Text>
          <Stack direction="row" align="center" gap="tight">
            <Checkbox
              id={approvalId}
              checked={withApproval}
              onCheckedChange={(checked) => setWithApproval(checked === true)}
            />
            <Label htmlFor={approvalId}>{t('capability.botSettingsRestore.input.approval.title')}</Label>
          </Stack>
          <Stack direction="row" justify="end">
            <ActionButton
              variant="primary"
              intent="reload"
              confirmTitle={t('capability.botSettingsRestore.title')}
              confirmText={
                withApproval
                  ? t('chatbotAdmin.console.history.confirmWithApproval')
                  : t('chatbotAdmin.console.history.confirm')
              }
              confirmLabel={t('chatbotAdmin.console.history.restore')}
              cancelLabel={t('chatbotAdmin.console.cancel')}
              action={() => restore.mutateAsync({ versionId, approval: withApproval })}
            >
              {t('chatbotAdmin.console.history.restore')}
            </ActionButton>
          </Stack>
          {issues.length > 0 ? (
            <Alert variant="error" title={issues.map((issue) => issue.message).join('\n')} />
          ) : null}
          {restored ? (
            <Alert
              variant={restored.approvalDiffers ? 'warning' : 'success'}
              title={t('chatbotAdmin.console.history.restored')}
              description={restored.approvalDiffers ? t('chatbotAdmin.console.history.approvalDiffers') : undefined}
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
        : list.map((action) => action.title ?? titleOf(action.name)).join(' · ');
  const approval = (mode: 'auto' | 'manual' | null) =>
    mode === null
      ? t('chatbotAdmin.console.history.codeApproval')
      : t(`capability.botVersion.output.settings.fields.approval.options.${mode}`);
  const retention = (days: number | null) =>
    days === null ? t('chatbotAdmin.console.history.keptForever') : t('chatbotAdmin.console.history.days', { days });

  const rows: ChangeRow[] = changes.map((change, index) => {
    switch (change.part) {
      case 'texts':
        return {
          id: `${change.language}|${change.key}`,
          item: `${change.language.toUpperCase()} · ${change.key}`,
          before: change.before ?? t('chatbotAdmin.console.history.noOverride'),
          after: change.after ?? t('chatbotAdmin.console.history.noOverride'),
        };
      case 'welcome':
        return { id: change.id, item: change.id, before: buttons(change.before), after: buttons(change.after) };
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
        return { id: change.name, item: titleOf(change.name), before: approval(change.before), after: approval(change.after) };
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
    { key: 'item', title: t('chatbotAdmin.console.history.item'), dataIndex: 'item', minWidth: '10rem', lines: 2 },
    { key: 'before', title: t('chatbotAdmin.console.history.now'), dataIndex: 'before', lines: 2 },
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
      <DataTable<ChangeRow> data={rows} columns={columns} getRowId={(row) => row.id} pagination={false} />
    </Stack>
  );
}
