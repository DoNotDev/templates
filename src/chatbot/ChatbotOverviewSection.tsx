'use client';
// packages/templates/src/chatbot/ChatbotOverviewSection.tsx

/**
 * @fileoverview The console's overview: KPIs with their trend, unanswered questions, top actions
 * @description One `stats` read of the admin function per period (7, 30 or 90 days,
 * `useAIAdmin`; a new period keeps the overview on screen while it loads). A KPI row (as
 * `DashboardTemplate`): conversations, calls, errors, the 👎 rate and the open reports, each but
 * the last with its change from the previous period of equal length (an arrow, green when good
 * news). Each tile is a link to what it counts, with the period: the inbox (conversations, 👎
 * rate: rated 👎, open reports: with a report) or the capabilities (actions, errors). Then the
 * unanswered questions (the visitor's texts the router answered « unclear » or « off topic »,
 * most frequent first), one line each: the text (it opens the conversation in a sheet over the
 * overview, `ConversationSheet`), how often, when last, then short buttons, one click each:
 * « Hide » (an eye-off icon and its wording: marks it handled, `unansweredHandled`: it leaves the list until a
 * visitor asks it again), « + Lesson » (a FAQ entry, the `ai_faq_entries` CRUD form, prefilled
 * with the question in its language for this bot; once saved, the question is marked handled
 * too), « Replies » (the router's replies in texts) and « Buttons » (the scope buttons in
 * script), the full wording of the last three in the tooltip and the accessible name. A mark reads the period
 * again (the admin function's reads follow every console write), the overview kept on screen
 * meanwhile. Then the most called actions with their errors, and a link to the capabilities.
 *
 * @version 0.4.0
 * @since 0.5.0
 * @author AMBROISE PARK Consulting
 */

import { ArrowDownRight, ArrowUpRight, EyeOff, Minus, Pencil } from 'lucide-react';
import { useState } from 'react';

import {
  Alert,
  Badge,
  Button,
  Card,
  DataTable,
  Grid,
  Select,
  Sheet,
  Spinner,
  Stack,
  Text,
} from '@donotdev/components';
import type { TableColumn } from '@donotdev/components';
import { formatDate, useTranslation } from '@donotdev/core';
import type { BotStats, UnansweredHandledInput, UnansweredHandledResult, UnansweredRow } from '@donotdev/core';
import { CrudLoadError, EntityFormRenderer } from '@donotdev/ui';

import {
  ConsoleHeading,
  ConsoleRefusal,
  useAIAdmin,
  useAIAdminWrite,
  useBotConsole,
  useConsoleNav,
  useConsoleTarget,
} from './BotConsole';
import { ConversationSheet, useOpenConversation } from './ChatbotInboxSection';
import { kpiTarget, statsKpis, topCapabilities } from './consoleModel';
import type { Kpi } from './consoleModel';
import { ConsoleScope } from './ConsoleScope';
import type { ChatbotSectionProps } from './ConsoleScope';

/** The periods offered, in days. */
export const CONSOLE_PERIODS = [7, 30, 90] as const;

/** The period read first, in days. */
const DEFAULT_PERIOD = 30;

/** The router's replies, as the texts grid searches them. */
const ROUTER_TEXTS = 'capability.router';

/** The fields of a lesson made from an unanswered question (a FAQ entry; its bot is the console's). */
const LESSON_FIELDS = ['language', 'key', 'question', 'answer', 'permission'] as const;

/**
 * The period picker of the overview and the capabilities (7, 30 or 90 days).
 *
 * @param props - The period, its change
 * @returns The select
 */
export function PeriodSelect({ days, onDays }: { days: number; onDays: (days: number) => void }) {
  const { t } = useTranslation('ai');
  return (
    <Select
      label={t('chatbotAdmin.console.period.label')}
      value={String(days)}
      onValueChange={(value) => onDays(Number(value))}
      options={CONSOLE_PERIODS.map((period) => ({
        value: String(period),
        label: t('chatbotAdmin.console.period.days', { days: period }),
      }))}
    />
  );
}

/**
 * The bot's statistics over a period. In `ChatbotConsoleTemplate`, or alone on an admin page.
 *
 * @param props - When alone: the bot, the `ai` function, the entities, the sections' pages
 * @returns The section
 */
export function ChatbotOverviewSection(props: ChatbotSectionProps) {
  return (
    <ConsoleScope {...props}>
      <Overview />
    </ConsoleScope>
  );
}

function Overview() {
  const { t } = useTranslation('ai');
  const [days, setDays] = useState<number>(DEFAULT_PERIOD);
  const stats = useAIAdmin<BotStats>('stats', { days }, { keepPrevious: true });

  if (stats.isLoading) return <Spinner overlay />;

  return (
    <Stack gap="large">
      <ConsoleHeading
        title={t('chatbotAdmin.console.sections.overview')}
        description={t('chatbotAdmin.console.descriptions.overview')}
        actions={<PeriodSelect days={days} onDays={setDays} />}
      />
      {stats.data ? (
        <>
          <Kpis stats={stats.data} />
          <Unanswered rows={stats.data.unanswered} />
          <TopCapabilities stats={stats.data} />
        </>
      ) : (
        <CrudLoadError
          error={stats.error}
          entity={t('chatbotAdmin.console.sections.overview')}
          onRetry={() => stats.refetch()}
        />
      )}
    </Stack>
  );
}

/** The KPI row. */
function Kpis({ stats }: { stats: BotStats }) {
  const { t, language } = useTranslation('ai');
  const go = useConsoleNav();
  const value = (kpi: Kpi) =>
    kpi.value === null
      ? t('chatbotAdmin.console.none')
      : kpi.unit === 'percent'
        ? t('chatbotAdmin.console.overview.percent', { value: kpi.value })
        : kpi.value.toLocaleString(language);
  return (
    <Grid cols={[1, 2, 3, 5]} gap="medium">
      {statsKpis(stats).map((kpi) => {
        const target = kpiTarget(kpi.key, stats);
        return (
          <Card
            key={kpi.key}
            title={t(`chatbotAdmin.console.overview.kpis.${kpi.key}`)}
            href={go?.href(target.section, target.params)}
          >
            <Stack direction="row" align="center" gap="tight" wrap="wrap">
              <Text as="span" level="h3" weight="bold">
                {value(kpi)}
              </Text>
              <TrendBadge kpi={kpi} />
            </Stack>
          </Card>
        );
      })}
    </Grid>
  );
}

/** A KPI's change from the previous period: arrow and change, green when good news. */
function TrendBadge({ kpi }: { kpi: Kpi }) {
  const { t } = useTranslation('ai');
  const trend = kpi.trend;
  if (!trend) return null;
  const sign = trend.delta > 0 ? '+' : '';
  const label =
    trend.direction === 'flat'
      ? t('chatbotAdmin.console.overview.trend.flat')
      : kpi.unit === 'percent'
        ? t('chatbotAdmin.console.overview.trend.points', { value: `${sign}${trend.delta}` })
        : trend.percent === null
          ? t('chatbotAdmin.console.overview.trend.count', { value: `${sign}${trend.delta}` })
          : t('chatbotAdmin.console.overview.trend.percent', { value: `${sign}${trend.percent}` });
  const Icon = trend.direction === 'up' ? ArrowUpRight : trend.direction === 'down' ? ArrowDownRight : Minus;
  return (
    <Badge
      variant={trend.good === null ? 'muted' : trend.good ? 'success' : 'destructive'}
      tooltip={t('chatbotAdmin.console.overview.trend.tooltip')}
    >
      <Icon size={12} aria-hidden />
      {label}
    </Badge>
  );
}

/**
 * The questions the bot did not answer, with their fixes. A question marked handled (« Hide »,
 * or a lesson saved from it) leaves the list when the period is read again.
 */
function Unanswered({ rows }: { rows: readonly UnansweredRow[] }) {
  const { t, language } = useTranslation('ai');
  const { bot } = useBotConsole();
  const { aiFaqEntryEntity, aiTurnEntity } = useConsoleTarget().entities;
  const go = useConsoleNav();
  const [fixing, setFixing] = useState<UnansweredRow | null>(null);
  const [openId, open] = useOpenConversation();
  // it flags the question's turns handled
  const handled = useAIAdminWrite<UnansweredHandledInput, UnansweredHandledResult>(
    'unansweredHandled',
    [aiTurnEntity.collection]
  );
  const issues =
    handled.error === null
      ? []
      : handled.error instanceof ConsoleRefusal
        ? handled.error.issues
        : [{ message: t('chatbotAdmin.console.saveFailed') }];

  /** Marks the question handled: its turns leave the list until it is asked again. */
  const markHandled = (row: UnansweredRow) => handled.mutate({ text: row.text, language: row.language });
  const marking = (row: UnansweredRow) =>
    handled.isPending && handled.variables?.text === row.text && handled.variables.language === row.language;

  const columns: TableColumn<UnansweredRow>[] = [
    {
      key: 'text',
      title: t('capability.stats.output.unanswered.fields.text.title'),
      dataIndex: 'text',
      lines: 2,
      minWidth: '14rem',
      // the text opens the conversation it was typed in
      render: (_value, row) => (
        <Button variant="link" onClick={() => open(row.contextId)}>
          {row.text}
        </Button>
      ),
    },
    {
      key: 'count',
      title: t('capability.stats.output.unanswered.fields.count.title'),
      dataIndex: 'count',
      align: 'end',
    },
    {
      key: 'lastAt',
      title: t('capability.stats.output.unanswered.fields.lastAt.title'),
      sortValue: (row) => row.lastAt,
      hideOnPhone: true,
      render: (_value, row) => formatDate(row.lastAt, language, 'datetime'),
    },
    {
      key: 'fix',
      title: t('chatbotAdmin.console.overview.fix'),
      sortable: false,
      // one line of short buttons, one click each; the full wording is the tooltip and the name
      render: (_value, row) => (
        <Stack direction="row" gap="tight" align="center" nowrap>
          <Button
            variant="outline"
            icon={EyeOff}
            tooltip={t('chatbotAdmin.console.overview.hide')}
            aria-label={t('chatbotAdmin.console.overview.hide')}
            disabled={marking(row)}
            onClick={() => markHandled(row)}
          >
            {t('chatbotAdmin.console.overview.hide')}
          </Button>
          <Button
            variant="outline"
            intent="add"
            tooltip={t('chatbotAdmin.console.overview.addLesson')}
            aria-label={t('chatbotAdmin.console.overview.addLesson')}
            onClick={() => setFixing(row)}
          >
            {t('chatbotAdmin.console.overview.lessonShort')}
          </Button>
          {go?.href('texts') !== undefined ? (
            <Button
              variant="outline"
              icon={Pencil}
              tooltip={t('chatbotAdmin.console.overview.editReplies')}
              aria-label={t('chatbotAdmin.console.overview.editReplies')}
              onClick={() => go('texts', { q: ROUTER_TEXTS })}
            >
              {t('chatbotAdmin.console.overview.repliesShort')}
            </Button>
          ) : null}
          {go?.href('script') !== undefined ? (
            <Button
              variant="outline"
              icon={Pencil}
              tooltip={t('chatbotAdmin.console.overview.editScope')}
              aria-label={t('chatbotAdmin.console.overview.editScope')}
              onClick={() => go('script')}
            >
              {t('chatbotAdmin.console.overview.buttonsShort')}
            </Button>
          ) : null}
        </Stack>
      ),
    },
  ];

  return (
    <Card
      title={t('capability.stats.output.unanswered.title')}
      subtitle={t('chatbotAdmin.console.overview.unansweredHelp')}
    >
      {issues.length > 0 ? <Alert variant="error" title={issues.map((issue) => issue.message).join('\n')} /> : null}
      <DataTable
        data={[...rows]}
        columns={columns}
        emptyState={<Text variant="muted">{t('chatbotAdmin.console.overview.allAnswered')}</Text>}
      />
      {fixing ? (
        <Sheet
          open
          onOpenChange={(next) => (next ? undefined : setFixing(null))}
          title={t('chatbotAdmin.console.overview.addLesson')}
          description={fixing.text}
        >
          <EntityFormRenderer
            entity={aiFaqEntryEntity}
            operation="create"
            formId="chatbot-overview-lesson"
            // the bot is this console's: held by the form, not shown
            defaultValues={{ bot, language: fixing.language, question: fixing.text }}
            fields={LESSON_FIELDS}
            successPath={null}
            stickyActions={false}
            hideVisibilityInfo
            onCancel={() => setFixing(null)}
            onSaved={() => {
              const saved = fixing;
              setFixing(null);
              // the question has its answer now
              markHandled(saved);
            }}
          />
        </Sheet>
      ) : null}
      {openId ? <ConversationSheet contextId={openId} onClose={() => open(null)} /> : null}
    </Card>
  );
}

/** The most called actions, their errors, and the capabilities link. */
function TopCapabilities({ stats }: { stats: BotStats }) {
  const { t, language } = useTranslation('ai');
  const go = useConsoleNav();
  const rows = topCapabilities(stats.capabilities);
  type Row = (typeof rows)[number];
  const columns: TableColumn<Row>[] = [
    {
      key: 'capability',
      title: t('capability.stats.output.capabilities.fields.capability.title'),
      dataIndex: 'capability',
    },
    {
      key: 'calls',
      title: t('capability.stats.output.capabilities.fields.calls.title'),
      align: 'end',
      render: (_value, row) => row.calls.toLocaleString(language),
    },
    {
      key: 'errors',
      title: t('capability.stats.output.capabilities.fields.errors.title'),
      align: 'end',
      render: (_value, row) =>
        row.errors > 0 ? (
          <Text as="span" variant="destructive">
            {row.errors.toLocaleString(language)}
          </Text>
        ) : (
          row.errors.toLocaleString(language)
        ),
    },
  ];
  return (
    <Card
      title={t('chatbotAdmin.console.overview.topCapabilities')}
      footer={
        go?.href('capabilities') !== undefined ? (
          <Button variant="link" onClick={() => go('capabilities')}>
            {t('chatbotAdmin.console.overview.allCapabilities')}
          </Button>
        ) : undefined
      }
    >
      <DataTable
        data={rows}
        columns={columns}
        emptyState={<Text variant="muted">{t('chatbotAdmin.console.overview.noCalls')}</Text>}
      />
    </Card>
  );
}
