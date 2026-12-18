'use client';
// packages/templates/src/chatbot/ChatbotCapabilitiesSection.tsx

/**
 * @fileoverview The console's capabilities: what the bot and the API can do, for whom, on or off
 * @description Over the admin function's `botCapabilities`, in three short lists instead of one
 * long table: the tables (a matrix, one line per table, one column per verb: browse, search, get,
 * update; in each cell the table offers, a green check or a red cross button that flips the verb
 * in the draft, beside an eye that opens its detail, and « — » where the table does not offer the
 * verb), the app's own actions and the framework's conversation capabilities (one line each:
 * its title (a link that opens its detail), where it is offered (button, chat, API), who it is for,
 * calls with errors in red below, the check / cross). Who it is for: the personas as badges, then the
 * conditions they depend on in words. A check or cross is saved in the draft at once
 * (`save({ capabilityEdits })`: that row only, the `ai_bots` CRUD); the published state shows
 * beside it while they differ. The pages read so far are one query (« Load more » adds a page; a
 * new period keeps the rows on screen while it loads). The eye or the title opens a side panel: who it is
 * for, where it is set (the app's AI definition, in code: the rule is read there, not changed
 * here), the approval mode where the capability has an approval step, then, folded, the
 * technical details (MCP name, HTTP API, kind, schemas), and a link to its texts.
 *
 * @version 0.4.0
 * @since 0.5.0
 * @author AMBROISE PARK Consulting
 */

import { useState } from 'react';
import type { ReactNode } from 'react';

import { Check, Eye, X } from 'lucide-react';

import {
  Alert,
  Badge,
  Button,
  Card,
  Collapsible,
  DataTable,
  DescriptionList,
  JsonViewer,
  Sheet,
  Spinner,
  Stack,
  Text,
  ToggleGroup,
} from '@donotdev/components';
import type { TableColumn } from '@donotdev/components';
import { AI_APPROVAL_MODES, useQueryClient, useTranslation } from '@donotdev/core';
import type {
  BotCapabilityRow,
  BotDraftEdits,
  CapabilityIssue,
} from '@donotdev/core';
import { CrudLoadError } from '@donotdev/ui';

import {
  botCapabilityPagesKey,
  ConsoleHeading,
  ConsoleRefusal,
  useBotCapabilityPages,
  useBotConsole,
  useConsoleNav,
  useConsoleTarget,
} from './BotConsole';
import type { BotCapabilityPages } from './BotConsole';
import { PeriodSelect } from './ChatbotOverviewSection';
import { ConsoleScope } from './ConsoleScope';
import type { ChatbotSectionProps } from './ConsoleScope';
import {
  audienceSummary,
  capabilityGroups,
  capabilityKind,
  CAPABILITY_VERBS,
} from './consoleModel';
import type { AudienceSummary, CapabilityTableLine } from './consoleModel';

/** The period read first, in days. */
const DEFAULT_PERIOD = 30;

/** A persona's label by id (`botCapabilities` `personas`). */
type PersonaLabels = ReadonlyMap<string, string>;

/** The badge of each kind of capability. */
const KIND_BADGE = { read: 'muted', write: 'warning', destructive: 'destructive' } as const;

/**
 * What the bot and the API can do, switched in the draft. In `ChatbotConsoleTemplate`, or alone
 * on an admin page.
 *
 * @param props - When alone: the bot, the `ai` function, the entities, the sections' pages
 * @returns The section
 */
export function ChatbotCapabilitiesSection(props: ChatbotSectionProps) {
  return (
    <ConsoleScope {...props}>
      <Capabilities />
    </ConsoleScope>
  );
}

function Capabilities() {
  const { t, language } = useTranslation('ai');
  const queryClient = useQueryClient();
  const { save } = useBotConsole();
  const { adminFunction } = useConsoleTarget();
  const [days, setDays] = useState<number>(DEFAULT_PERIOD);
  const [pages, setPages] = useState(1);
  const list = useBotCapabilityPages(days, pages);
  // the capability whose switch or mode is being saved
  const [busy, setBusy] = useState<string | null>(null);
  const [issues, setIssues] = useState<readonly CapabilityIssue[]>([]);
  const [openName, setOpenName] = useState<string | null>(null);
  // a failed « Load more »: the pages already read stay (cached), the error with them
  const earlier =
    list.error && pages > 1
      ? queryClient.getQueryData<BotCapabilityPages>(botCapabilityPagesKey(adminFunction, days, pages - 1, language))
      : undefined;
  const data = list.data ?? earlier;
  const rows = data?.capabilities ?? [];
  const personas: PersonaLabels = new Map((data?.personas ?? []).map((persona) => [persona.id, persona.label]));

  /** A new period reads its first page again. */
  const choose = (next: number) => {
    setDays(next);
    setPages(1);
  };

  /** Saves one capability's switch or approval mode in the draft. */
  const change = async (edit: NonNullable<BotDraftEdits['capabilityEdits']>[number]) => {
    setBusy(edit.name);
    setIssues([]);
    try {
      await save({ capabilityEdits: [edit] });
    } catch (error) {
      setIssues(
        error instanceof ConsoleRefusal ? error.issues : [{ message: t('chatbotAdmin.console.saveFailed') }]
      );
    } finally {
      setBusy(null);
    }
  };

  const published = (differs: boolean, text: string) =>
    differs ? (
      <Text as="span" variant="muted" level="small">
        {t('chatbotAdmin.console.capabilities.publishedIs', { state: text })}
      </Text>
    ) : null;

  const onOff = (on: boolean) =>
    on ? t('chatbotAdmin.console.capabilities.on') : t('chatbotAdmin.console.capabilities.off');

  /** Who a line is for, as the tooltip of its check: the personas, then the conditions. */
  const audienceTitle = (rows: readonly BotCapabilityRow[]) => {
    const summary = audienceSummary(rows);
    const names = [...summary.audiences, ...summary.undecided].map((id) => personas.get(id) ?? id);
    const who =
      names.length > 0
        ? names.join(', ')
        : summary.everyone
          ? t('chatbotAdmin.console.everyone')
          : t('chatbotAdmin.console.none');
    return [who, ...summary.conditions].join(' · ');
  };

  /** The check (enabled) or cross (off) of the draft: a click flips it. */
  const enabledButton = (row: BotCapabilityRow, label: string) => {
    const on = row.enabled.draft;
    return (
      <Button
        variant={on ? 'success' : 'destructive'}
        display="compact"
        icon={on ? Check : X}
        disabled={busy !== null}
        tooltip={audienceTitle([row])}
        aria-label={t('chatbotAdmin.console.capabilities.toggle', { title: label, state: onOff(on) })}
        onClick={() => void change({ name: row.name, enabled: !on })}
      />
    );
  };

  /** « Published: … » under a check or cross while the draft differs from the published state. */
  const publishedEnabled = (row: BotCapabilityRow) =>
    published(row.enabled.draft !== row.enabled.published, onOff(row.enabled.published));

  /** The eye: opens a capability's detail. */
  const eye = (row: BotCapabilityRow, label: string) => (
    <Button
      variant="ghost"
      display="compact"
      icon={Eye}
      aria-label={t('chatbotAdmin.console.capabilities.open', { title: label })}
      onClick={() => setOpenName(row.name)}
    />
  );

  /** Calls, bare, with the errors in red below when there are some. */
  const use = (calls: number, errors: number) => (
    <Stack gap="none" align="end">
      <Text as="span">{calls}</Text>
      {errors > 0 ? (
        <Text as="span" variant="destructive" level="small">
          {t('chatbotAdmin.console.capabilities.errors', { count: errors })}
        </Text>
      ) : null}
    </Stack>
  );

  const approvalOf = (row: BotCapabilityRow) =>
    row.approval.manual ? (
      <Stack gap="none">
        <ToggleGroup
          type="single"
          size="sm"
          variant="outline"
          aria-label={t('chatbotAdmin.console.capabilities.approvalOf', { title: row.title })}
          value={row.approval.draft}
          disabled={busy !== null}
          onValueChange={(value: string) => {
            // pressing the active mode again leaves it as it is (no empty mode)
            const mode = AI_APPROVAL_MODES.find((candidate) => candidate === value);
            if (mode && mode !== row.approval.draft) void change({ name: row.name, approval: mode });
          }}
          items={AI_APPROVAL_MODES.map((mode) => ({
            value: mode,
            label: t(`chatbotAdmin.console.capabilities.approval.${mode}`),
          }))}
        />
        <Text as="span" variant="muted" level="small">
          {t(`chatbotAdmin.console.capabilities.approvalSource.${row.approval.draftSource}`)}
        </Text>
        {row.approval.draftSource === 'editor' ? (
          <Button variant="link" disabled={busy !== null} onClick={() => void change({ name: row.name, approval: null })}>
            {t('chatbotAdmin.console.capabilities.useCode', {
              mode: t(`chatbotAdmin.console.capabilities.approval.${row.approval.code}`),
            })}
          </Button>
        ) : null}
        {published(
          row.approval.draft !== row.approval.published || row.approval.draftSource !== row.approval.publishedSource,
          t(`chatbotAdmin.console.capabilities.approvalPublished.${row.approval.publishedSource}`, {
            mode: t(`chatbotAdmin.console.capabilities.approval.${row.approval.published}`),
          })
        )}
      </Stack>
    ) : null;

  /** The matrix: a table per line, a check / cross and an eye in each verb the table offers, « — » in the others. */
  const tableColumns: TableColumn<CapabilityTableLine>[] = [
    {
      key: 'table',
      title: t('chatbotAdmin.console.capabilities.columns.table'),
      sticky: true,
      minWidth: '10rem',
      render: (_value, line) => (
        <Text as="span" weight="medium">
          {line.title}
        </Text>
      ),
    },
    {
      key: 'audiences',
      title: t('chatbotAdmin.console.capabilities.columns.audiences'),
      hideOnPhone: true,
      sortable: false,
      width: '12rem',
      render: (_value, line) => <Audiences summary={audienceSummary(line.rows)} personas={personas} />,
    },
    ...CAPABILITY_VERBS.map((verb) => ({
      key: verb,
      title: t(`chatbotAdmin.console.capabilities.verbs.${verb}`),
      sortable: false,
      align: 'center' as const,
      render: (_value: unknown, line: CapabilityTableLine) => {
        const row = line.cells[verb];
        if (!row)
          return (
            <Text as="span" variant="muted">
              {'—'}
            </Text>
          );
        const label = `${line.title} · ${t(`chatbotAdmin.console.capabilities.verbs.${verb}`)}`;
        return (
          <Stack gap="none" align="center">
            <Stack direction="row" gap="tight" align="center" justify="center">
              {enabledButton(row, label)}
              {eye(row, label)}
            </Stack>
            {publishedEnabled(row)}
          </Stack>
        );
      },
    })),
    {
      key: 'calls',
      title: t('chatbotAdmin.console.capabilities.columns.use'),
      align: 'end',
      sortable: false,
      render: (_value, line) =>
        use(
          line.rows.reduce((sum, row) => sum + row.calls, 0),
          line.rows.reduce((sum, row) => sum + row.errors, 0)
        ),
    },
  ];

  /** One line per action: its title (a click opens its detail), where, who, use, check / cross. */
  const actionColumns: TableColumn<BotCapabilityRow>[] = [
    {
      key: 'title',
      title: t('chatbotAdmin.console.capabilities.columns.capability'),
      sticky: true,
      minWidth: '12rem',
      render: (_value, row) => (
        <Button
          variant="link"
          aria-label={t('chatbotAdmin.console.capabilities.open', { title: row.title })}
          onClick={() => setOpenName(row.name)}
        >
          {row.title}
        </Button>
      ),
    },
    {
      key: 'where',
      title: t('chatbotAdmin.console.capabilities.columns.where'),
      sortable: false,
      render: (_value, row) => <OfferedOn row={row} />,
    },
    {
      key: 'audiences',
      title: t('chatbotAdmin.console.capabilities.columns.audiences'),
      hideOnPhone: true,
      sortable: false,
      render: (_value, row) => <Audiences summary={audienceSummary([row])} personas={personas} />,
    },
    {
      key: 'calls',
      title: t('chatbotAdmin.console.capabilities.columns.use'),
      dataIndex: 'calls',
      align: 'end',
      render: (_value, row) => use(row.calls, row.errors),
    },
    {
      key: 'enabled',
      title: t('chatbotAdmin.console.capabilities.columns.enabled'),
      align: 'center',
      sortValue: (row) => row.enabled.draft,
      render: (_value, row) => (
        <Stack gap="none" align="center">
          {enabledButton(row, row.title)}
          {publishedEnabled(row)}
        </Stack>
      ),
    },
  ];

  const groups = capabilityGroups(rows);
  const lists = [
    { key: 'actions', rows: groups.actions },
    { key: 'conversation', rows: groups.conversation },
  ] as const;

  const open = rows.find((row) => row.name === openName) ?? null;

  if (list.isLoading) return <Spinner overlay />;

  return (
    <Stack gap="large">
      <ConsoleHeading
        title={t('chatbotAdmin.console.sections.capabilities')}
        description={t('chatbotAdmin.console.descriptions.capabilities')}
        actions={<PeriodSelect days={days} onDays={choose} />}
      />
      {issues.length > 0 ? (
        <Alert
          variant="error"
          title={t('chatbotAdmin.console.saveRefused')}
          description={issues.map((issue) => issue.message).join('\n')}
        />
      ) : null}
      {list.error ? (
        <CrudLoadError
          error={list.error}
          entity={t('chatbotAdmin.console.sections.capabilities')}
          onRetry={() => list.refetch()}
        />
      ) : null}
      {data ? (
        <>
          {rows.length === 0 ? <Text variant="muted">{t('chatbotAdmin.empty')}</Text> : null}
          {groups.tables.length > 0 ? (
            <Stack gap="medium">
              <Text as="h3" level="h5" weight="semibold">
                {t('chatbotAdmin.console.capabilities.groups.tables')}
              </Text>
              <DataTable<CapabilityTableLine>
                data={groups.tables}
                columns={tableColumns}
                getRowId={(line) => line.table}
                pagination={false}
                searchable={false}
              />
            </Stack>
          ) : null}
          {lists.map((group) =>
            group.rows.length > 0 ? (
              <Stack key={group.key} gap="medium">
                <Text as="h3" level="h5" weight="semibold">
                  {t(`chatbotAdmin.console.capabilities.groups.${group.key}`)}
                </Text>
                <DataTable<BotCapabilityRow>
                  data={[...group.rows]}
                  columns={actionColumns}
                  getRowId={(row) => row.name}
                  pagination={false}
                />
              </Stack>
            ) : null
          )}
          {data.hasMore && !list.error ? (
            <Stack direction="row">
              <Button variant="outline" loading={list.isPlaceholderData} onClick={() => setPages((n) => n + 1)}>
                {t('chatbotAdmin.more')}
              </Button>
            </Stack>
          ) : null}
        </>
      ) : null}
      {open ? (
        <Sheet open onOpenChange={(next) => (next ? undefined : setOpenName(null))} title={open.title}>
          <CapabilityDetail row={open} personas={personas} approval={approvalOf(open)} />
        </Sheet>
      ) : null}
    </Stack>
  );
}

/** Who a line is for: the personas it holds for or may hold for as badges, then its conditions in words. */
function Audiences({ summary, personas }: { summary: AudienceSummary; personas: PersonaLabels }) {
  const { t } = useTranslation('ai');
  const ids = [...summary.audiences, ...summary.undecided];
  if (ids.length === 0 && summary.conditions.length === 0) {
    return (
      <Text as="span" variant="muted" level="small">
        {summary.everyone ? t('chatbotAdmin.console.everyone') : t('chatbotAdmin.console.none')}
      </Text>
    );
  }
  return (
    <Stack direction="row" gap="tight" wrap="wrap" align="center">
      {ids.map((id) => (
        <Badge key={id} as="span" variant="secondary">
          {personas.get(id) ?? id}
        </Badge>
      ))}
      {summary.conditions.length > 0 ? (
        <Text as="span" variant="muted" level="small">
          {summary.conditions.join(', ')}
        </Text>
      ) : null}
    </Stack>
  );
}

/** Where a capability is offered, one outline badge per place. */
function OfferedOn({ row }: { row: BotCapabilityRow }) {
  const { t } = useTranslation('ai');
  return (
    <Stack direction="row" gap="tight" wrap="wrap" align="center">
      {row.offeredOn.map((place) => (
        <Badge key={place} as="span" variant="outline">
          {t(`chatbotAdmin.console.capabilities.offeredOn.${place}`)}
        </Badge>
      ))}
    </Stack>
  );
}

/**
 * A capability's detail: who it is for, where it is set (the app's AI definition: a code change),
 * its approval mode, then folded the technical details (names, kind, where it is offered, schemas), and its texts.
 */
function CapabilityDetail({
  row,
  personas,
  approval,
}: {
  row: BotCapabilityRow;
  personas: PersonaLabels;
  /** The approval controls (null: the capability has no approval step). */
  approval: ReactNode;
}) {
  const { t } = useTranslation('ai');
  const go = useConsoleNav();
  return (
    <Stack gap="large">
      {row.description ? <Text>{row.description}</Text> : null}
      <Card title={t('chatbotAdmin.console.capabilities.detail.forWhom')} titleAs="h4">
        <Audiences summary={audienceSummary([row])} personas={personas} />
      </Card>
      <Card title={t('chatbotAdmin.console.capabilities.detail.whereSet')} titleAs="h4">
        <Stack gap="tight">
          <Text>{t('chatbotAdmin.console.capabilities.detail.whereSetText', { name: row.name })}</Text>
          <Text as="code" level="small">
            {row.when ?? t('chatbotAdmin.console.everyone')}
          </Text>
          <Text variant="muted" level="small">
            {t('chatbotAdmin.console.capabilities.detail.whereSetChange')}
          </Text>
        </Stack>
      </Card>
      <Card title={t('chatbotAdmin.console.capabilities.columns.approval')} titleAs="h4">
        {approval ?? <Text variant="muted">{t('chatbotAdmin.console.capabilities.approval.none')}</Text>}
      </Card>
      <Collapsible
        trigger={t('chatbotAdmin.console.capabilities.detail.technical')}
        showIcon
        iconStyle="chevron"
      >
        <Stack gap="medium">
          <DescriptionList
            orientation="rows"
            items={[
              {
                label: t('chatbotAdmin.console.capabilities.detail.name'),
                value: (
                  <Text as="code" level="small">
                    {row.verb ?? row.name}
                  </Text>
                ),
              },
              {
                label: t('chatbotAdmin.console.capabilities.detail.path'),
                value: (
                  <Text as="code" level="small">
                    {row.verb ? `POST ai/${row.verb} { "table": "${row.table}" }` : `POST ai/${row.name}`}
                  </Text>
                ),
              },
              {
                label: t('chatbotAdmin.console.capabilities.columns.kind'),
                value: (
                  <Stack direction="row" gap="tight" wrap="wrap">
                    <Badge as="span" variant={KIND_BADGE[capabilityKind(row)]}>
                      {t(`chatbotAdmin.console.capabilities.kind.${capabilityKind(row)}`)}
                    </Badge>
                    {row.browser ? (
                      <Badge as="span" variant="outline">
                        {t('chatbotAdmin.console.capabilities.kind.browser')}
                      </Badge>
                    ) : null}
                    {row.openWorld ? (
                      <Badge as="span" variant="outline">
                        {t('chatbotAdmin.console.capabilities.kind.openWorld')}
                      </Badge>
                    ) : null}
                  </Stack>
                ),
              },
              {
                label: t('chatbotAdmin.console.capabilities.columns.where'),
                value: <OfferedOn row={row} />,
              },
              ...(row.dependsOn.length > 0
                ? [
                    {
                      label: t('chatbotAdmin.console.capabilities.detail.dependsOn'),
                      value: row.dependsOn.join(', '),
                    },
                  ]
                : []),
            ]}
          />
          <Text as="h4" level="h6" weight="semibold">
            {t('chatbotAdmin.console.capabilities.detail.input')}
          </Text>
          <JsonViewer data={row.inputSchema} defaultDepth={2} />
          {row.outputSchema ? (
            <>
              <Text as="h4" level="h6" weight="semibold">
                {t('chatbotAdmin.console.capabilities.detail.output')}
              </Text>
              <JsonViewer data={row.outputSchema} defaultDepth={1} />
            </>
          ) : null}
        </Stack>
      </Collapsible>
      {go?.href('texts') !== undefined ? (
        <Stack direction="row">
          <Button variant="outline" intent="edit" onClick={() => go('texts', { capability: row.name })}>
            {t('chatbotAdmin.console.capabilities.detail.editTexts')}
          </Button>
        </Stack>
      ) : null}
    </Stack>
  );
}
