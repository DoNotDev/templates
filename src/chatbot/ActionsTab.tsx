'use client';

/**
 * @fileoverview The Edit page's Actions tab (who sets the bot up): what the bot and the API can do, for whom, on or off
 * @description The actions run and their errors over a period, then `botCapabilities` in three
 * short lists: the tables (a matrix, one line per table, one column per verb: browse, search, get,
 * update; in each cell the table offers, a green check or a red cross button that flips the verb
 * in the draft, beside an eye that opens its detail, and « — » where the table does not offer the
 * verb), the app's own actions and the framework's conversation capabilities (one line each:
 * its title (a link that opens its detail), what starts it (text, button, call), who it is for,
 * calls with errors in red below, the check / cross). Who it is for: the personas as badges, then the
 * conditions they depend on in words. A check or cross is saved in the draft at once
 * (`save({ capabilityEdits })`: that row only, the `ai_bots` CRUD); the published state shows
 * beside it while they differ. The eye or the title opens a side panel: who it is
 * for, where it is set (the app's AI definition, in code: the rule is read there, not changed
 * here), the approval mode where the capability has an approval step, then, folded, the
 * technical details (MCP name, HTTP API, kind, schemas), and a link to its texts. The period and
 * the open action are the URL's (`EDIT_QUERY`).
 *
 * @version 0.5.3
 * @since 0.5.3
 * @author AMBROISE PARK Consulting
 */

import {
  ArrowDownRight,
  ArrowUpRight,
  Check,
  Eye,
  Minus,
  X,
} from 'lucide-react';
import type { ReactNode } from 'react';


import {
  Badge,
  Button,
  Card,
  Collapsible,
  DataTable,
  DescriptionList,
  Grid,
  JsonViewer,
  Select,
  Sheet,
  Spinner,
  Stack,
  Text,
  ToggleGroup,
} from '@donotdev/components';
import type { TableColumn } from '@donotdev/components';
import { AI_APPROVAL_MODES, useMutation, useTranslation } from '@donotdev/core';
import type { BotCapabilityRow, BotDraftEdits, BotStats } from '@donotdev/core';
import { CrudLoadError, useQueryParams } from '@donotdev/ui';

import {
  ConsoleWriteError,
  useAIAdmin,
  useBotCapabilityList,
  useBotConsole,
} from './BotConsole';
import {
  audienceSummary,
  capabilityGroups,
  capabilityKind,
  CAPABILITY_VERBS,
  EDIT_QUERY,
  statsKpis,
} from './consoleModel';
import type {
  AudienceSummary,
  CapabilityTableLine,
  EditTab,
  Kpi,
} from './consoleModel';

/** The periods offered, in days. */
const PERIODS = [7, 30, 90] as const;

/** The period read first, in days. */
const DEFAULT_PERIOD = 30;

/** A persona's label by id (`botCapabilities` `personas`). */
type PersonaLabels = ReadonlyMap<string, string>;

/** The badge of each kind of capability. */
const KIND_BADGE = {
  read: 'muted',
  write: 'warning',
  destructive: 'destructive',
} as const;

/**
 * What the bot and the API can do, switched in the draft.
 *
 * @returns The tab
 */
export function ActionsTab() {
  const { t } = useTranslation('ai');
  const { save } = useBotConsole();
  const { query, setQueries } = useQueryParams();
  const days =
    PERIODS.find((period) => String(period) === query.get(EDIT_QUERY.days)) ??
    DEFAULT_PERIOD;
  const list = useBotCapabilityList(days);
  const stats = useAIAdmin<BotStats>('stats', { days }, { keepPrevious: true });
  /** Saves one capability's switch or approval mode in the draft. */
  const change = useMutation({
    mutationFn: (edit: NonNullable<BotDraftEdits['capabilityEdits']>[number]) =>
      save({ capabilityEdits: [edit] }),
  });
  const { data } = list;
  const rows = data?.capabilities ?? [];
  const personas: PersonaLabels = new Map(
    (data?.personas ?? []).map((persona) => [persona.id, persona.label])
  );

  const show = (name: string | null) =>
    setQueries({ [EDIT_QUERY.action]: name }, { preserveScroll: true });

  const published = (differs: boolean, text: string) =>
    differs ? (
      <Text as="span" variant="muted" level="small">
        {t('chatbotAdmin.console.capabilities.publishedIs', { state: text })}
      </Text>
    ) : null;

  const onOff = (on: boolean) =>
    on
      ? t('chatbotAdmin.console.capabilities.on')
      : t('chatbotAdmin.console.capabilities.off');

  /** Who a line is for, as the tooltip of its check: the personas, then the conditions. */
  const audienceTitle = (rows: readonly BotCapabilityRow[]) => {
    const summary = audienceSummary(rows);
    const names = [...summary.audiences, ...summary.undecided].map(
      (id) => personas.get(id) ?? id
    );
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
        disabled={change.isPending}
        tooltip={audienceTitle([row])}
        aria-label={t('chatbotAdmin.console.capabilities.toggle', {
          title: label,
          state: onOff(on),
        })}
        onClick={() => change.mutate({ name: row.name, enabled: !on })}
      />
    );
  };

  /** « Published: … » under a check or cross while the draft differs from the published state. */
  const publishedEnabled = (row: BotCapabilityRow) =>
    published(
      row.enabled.draft !== row.enabled.published,
      onOff(row.enabled.published)
    );

  /** The eye: opens a capability's detail. */
  const eye = (row: BotCapabilityRow, label: string) => (
    <Button
      variant="ghost"
      display="compact"
      icon={Eye}
      aria-label={t('chatbotAdmin.console.capabilities.open', { title: label })}
      onClick={() => show(row.name)}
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
          aria-label={t('chatbotAdmin.console.capabilities.approvalOf', {
            title: row.title,
          })}
          value={row.approval.draft}
          disabled={change.isPending}
          onValueChange={(value: string) => {
            const mode = AI_APPROVAL_MODES.find(
              (candidate) => candidate === value
            );
            if (mode && mode !== row.approval.draft)
              change.mutate({ name: row.name, approval: mode });
          }}
          items={AI_APPROVAL_MODES.map((mode) => ({
            value: mode,
            label: t(`chatbotAdmin.console.capabilities.approval.${mode}`),
          }))}
        />
        <Text as="span" variant="muted" level="small">
          {t(
            `chatbotAdmin.console.capabilities.approvalSource.${row.approval.draftSource}`
          )}
        </Text>
        {row.approval.draftSource === 'editor' ? (
          <Button
            variant="link"
            disabled={change.isPending}
            onClick={() => change.mutate({ name: row.name, approval: null })}
          >
            {t('chatbotAdmin.console.capabilities.useCode', {
              mode: t(
                `chatbotAdmin.console.capabilities.approval.${row.approval.code}`
              ),
            })}
          </Button>
        ) : null}
        {published(
          row.approval.draft !== row.approval.published ||
            row.approval.draftSource !== row.approval.publishedSource,
          t(
            `chatbotAdmin.console.capabilities.approvalPublished.${row.approval.publishedSource}`,
            {
              mode: t(
                `chatbotAdmin.console.capabilities.approval.${row.approval.published}`
              ),
            }
          )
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
      render: (_value, line) => (
        <Audiences summary={audienceSummary(line.rows)} personas={personas} />
      ),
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
          aria-label={t('chatbotAdmin.console.capabilities.open', {
            title: row.title,
          })}
          onClick={() => show(row.name)}
        >
          {row.title}
        </Button>
      ),
    },
    {
      key: 'where',
      title: t('chatbotAdmin.console.capabilities.columns.startedBy'),
      sortable: false,
      render: (_value, row) => <StartedBy row={row} />,
    },
    {
      key: 'audiences',
      title: t('chatbotAdmin.console.capabilities.columns.audiences'),
      hideOnPhone: true,
      sortable: false,
      render: (_value, row) => (
        <Audiences summary={audienceSummary([row])} personas={personas} />
      ),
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

  const open = rows.find((row) => row.name === query.get(EDIT_QUERY.action));

  if (list.isLoading) return <Spinner overlay />;

  return (
    <Stack gap="large">
      <Stack direction="row" justify="end">
        <Select
          label={t('chatbotAdmin.console.period.label')}
          value={String(days)}
          onValueChange={(value) =>
            setQueries(
              { [EDIT_QUERY.days]: value },
              { replace: true, preserveScroll: true }
            )
          }
          options={PERIODS.map((period) => ({
            value: String(period),
            label: t('chatbotAdmin.console.period.days', { days: period }),
          }))}
        />
      </Stack>
      {stats.error ? (
        <CrudLoadError
          error={stats.error}
          entity={t('chatbotAdmin.console.overview.kpis.calls')}
          onRetry={() => stats.refetch()}
        />
      ) : null}
      {stats.data ? <Kpis stats={stats.data} /> : null}
      <ConsoleWriteError error={change.error} />
      {list.error ? (
        <CrudLoadError
          error={list.error}
          entity={t('chatbotAdmin.console.tabs.actions')}
          onRetry={() => list.refetch()}
        />
      ) : null}
      {data ? (
        <>
          {rows.length === 0 ? (
            <Text variant="muted">{t('chatbotAdmin.empty')}</Text>
          ) : null}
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
        </>
      ) : null}
      {open ? (
        <Sheet
          open
          onOpenChange={(next) => (next ? undefined : show(null))}
          title={open.title}
        >
          <CapabilityDetail
            row={open}
            personas={personas}
            approval={approvalOf(open)}
          />
        </Sheet>
      ) : null}
    </Stack>
  );
}

/** The actions run and their errors over the period, each with its change. */
function Kpis({ stats }: { stats: BotStats }) {
  const { t, language } = useTranslation('ai');
  return (
    <Grid cols={[1, 2, 2, 2]} gap="medium">
      {statsKpis(stats).map((kpi) => (
        <Card
          key={kpi.key}
          title={t(`chatbotAdmin.console.overview.kpis.${kpi.key}`)}
        >
          <Stack direction="row" align="center" gap="tight" wrap="wrap">
            <Text as="span" level="h3" weight="bold">
              {kpi.value.toLocaleString(language)}
            </Text>
            <TrendBadge trend={kpi.trend} />
          </Stack>
        </Card>
      ))}
    </Grid>
  );
}

/** A figure's change from the previous period: arrow and change, green when good news. */
function TrendBadge({ trend }: { trend: Kpi['trend'] }) {
  const { t } = useTranslation('ai');
  if (!trend) return null;
  const sign = trend.delta > 0 ? '+' : '';
  const label =
    trend.direction === 'flat'
      ? t('chatbotAdmin.console.overview.trend.flat')
      : trend.percent === null
        ? t('chatbotAdmin.console.overview.trend.count', {
            value: `${sign}${trend.delta}`,
          })
        : t('chatbotAdmin.console.overview.trend.percent', {
            value: `${sign}${trend.percent}`,
          });
  const Icon =
    trend.direction === 'up'
      ? ArrowUpRight
      : trend.direction === 'down'
        ? ArrowDownRight
        : Minus;
  return (
    <Badge
      variant={
        trend.good === null ? 'muted' : trend.good ? 'success' : 'destructive'
      }
      tooltip={t('chatbotAdmin.console.overview.trend.tooltip')}
    >
      <Icon size={12} aria-hidden />
      {label}
    </Badge>
  );
}

/** Who a line is for: the personas it holds for or may hold for as badges, then its conditions in words. */
function Audiences({
  summary,
  personas,
}: {
  summary: AudienceSummary;
  personas: PersonaLabels;
}) {
  const { t } = useTranslation('ai');
  const ids = [...summary.audiences, ...summary.undecided];
  if (ids.length === 0 && summary.conditions.length === 0) {
    return (
      <Text as="span" variant="muted" level="small">
        {summary.everyone
          ? t('chatbotAdmin.console.everyone')
          : t('chatbotAdmin.console.none')}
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

/** What starts a capability, one outline badge each. */
function StartedBy({ row }: { row: BotCapabilityRow }) {
  const { t } = useTranslation('ai');
  return (
    <Stack direction="row" gap="tight" wrap="wrap" align="center">
      {row.startedBy.map((start) => (
        <Badge key={start} as="span" variant="outline">
          {t(`chatbotAdmin.console.capabilities.startedBy.${start}`)}
        </Badge>
      ))}
    </Stack>
  );
}

/**
 * A capability's detail: who it is for, where it is set (the app's AI definition: a code change),
 * its approval mode, then folded the technical details (names, kind, what starts it, schemas), and its texts.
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
  const { setQueries } = useQueryParams();
  return (
    <Stack gap="large">
      {row.description ? <Text>{row.description}</Text> : null}
      <Card
        title={t('chatbotAdmin.console.capabilities.detail.forWhom')}
        titleAs="h4"
      >
        <Audiences summary={audienceSummary([row])} personas={personas} />
      </Card>
      <Card
        title={t('chatbotAdmin.console.capabilities.detail.whereSet')}
        titleAs="h4"
      >
        <Stack gap="tight">
          <Text>
            {t('chatbotAdmin.console.capabilities.detail.whereSetText', {
              name: row.name,
            })}
          </Text>
          <Text as="code" level="small">
            {row.when ?? t('chatbotAdmin.console.everyone')}
          </Text>
          <Text variant="muted" level="small">
            {t('chatbotAdmin.console.capabilities.detail.whereSetChange')}
          </Text>
        </Stack>
      </Card>
      <Card
        title={t('chatbotAdmin.console.capabilities.columns.approval')}
        titleAs="h4"
      >
        {approval ?? (
          <Text variant="muted">
            {t('chatbotAdmin.console.capabilities.approval.none')}
          </Text>
        )}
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
                    {row.verb
                      ? `POST ai/${row.verb} { "table": "${row.table}" }`
                      : `POST ai/${row.name}`}
                  </Text>
                ),
              },
              {
                label: t('chatbotAdmin.console.capabilities.columns.kind'),
                value: (
                  <Stack direction="row" gap="tight" wrap="wrap">
                    <Badge as="span" variant={KIND_BADGE[capabilityKind(row)]}>
                      {t(
                        `chatbotAdmin.console.capabilities.kind.${capabilityKind(row)}`
                      )}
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
                label: t('chatbotAdmin.console.capabilities.columns.startedBy'),
                value: <StartedBy row={row} />,
              },
              ...(row.dependsOn.length > 0
                ? [
                    {
                      label: t(
                        'chatbotAdmin.console.capabilities.detail.dependsOn'
                      ),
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
      <Stack direction="row">
        <Button
          variant="outline"
          intent="edit"
          onClick={() =>
            setQueries({
              [EDIT_QUERY.tab]: 'texts' satisfies EditTab,
              [EDIT_QUERY.capability]: row.name,
              [EDIT_QUERY.action]: null,
            })
          }
        >
          {t('chatbotAdmin.console.capabilities.detail.editTexts')}
        </Button>
      </Stack>
    </Stack>
  );
}
