'use client';
// packages/templates/src/chatbot/ChatbotInboxSection.tsx

/**
 * @fileoverview The console's inbox: the conversations, each as the visitor saw it
 * @description One inbox on the framework's data layer. The requests waiting for approval first
 * (the `ai_tasks` CRUD: `working`, not expired; approve or refuse inline through the admin
 * function, a link to their conversation). Then the conversations (the `ai_conversations` view
 * through `useReport`, newest first, paged as EntityList: `'auto'` (the default), the page size kept per
 * view by `useCrudPageSize`, server pages past `AUTO_CLIENT_LIMIT` rows, skeleton rows
 * while a page loads) with their filters in one toolbar row that
 * wraps: text search, days, rating, action, router outcome, has a report. Each is a where clause
 * on the view's columns (`lastAt`, `ratingsUp` / `ratingsDown`, `capabilities`, `outcomes`,
 * `reports`, also the list's reports column; the text search: a part of what the visitor typed
 * or the bot replied, any case, `texts` `contains`), over every conversation, in the one read.
 * Who each is with: the account's e-mail (`useAuthSafe('users')`), in the « Account » column and at the
 * top of the open conversation; « signed in » when it is not known, nothing for a guest.
 * The text search shows only when the CRUD adapter runs `contains` (`supportsContains`:
 * Supabase). A filter change shows page 1. The list takes the full width;
 * a row opens its conversation in a sheet on the end side ({@link ConversationSheet}, shared
 * with the overview), its id in the URL (`?conversation=`: shareable, the back button closes
 * it). The filters are in the URL too (`from`, `until`, `rating`, `outcome`, `reported`,
 * `capability`: the overview's tiles set them, a change writes them back). The transcript is its
 * `ai_turns` rows drawn by the widget's own message view with the app's card renderers
 * (`ChatTranscript` of `@donotdev/ai`, its own chunk, loaded when a conversation opens; a card the
 * console cannot draw shows its labels), its buttons titled from the app's capabilities as the
 * admin reads them (`useBotCapabilityList`), « Improve answer » under a 👎 answer (a new
 * `ai_faq_entries` row prefilled with the visitor's text), its reports (`ai_reports`) with
 * « Reply » inline (`reportReply`), and its requests waiting for approval.
 *
 * @version 0.4.0
 * @since 0.5.0
 * @author AMBROISE PARK Consulting
 */

import { Suspense, useEffect, useId, useRef, useState } from 'react';

import type { InferOutput } from 'valibot';

import {
  ActionButton,
  Alert,
  Badge,
  Button,
  Card,
  DataTable,
  DescriptionList,
  Grid,
  Input,
  JsonViewer,
  Label,
  Select,
  Sheet,
  Spinner,
  Stack,
  Text,
  Textarea,
} from '@donotdev/components';
import type { TableColumn } from '@donotdev/components';
import { AI_LIMITS, AI_ROUTER_OUTCOMES, formatDate, useTranslation } from '@donotdev/core';
import type {
  ApprovalSettled,
  CapabilityIssue,
  InferEntityRow,
  QueryWhereClause,
  ReportReplied,
} from '@donotdev/core';
import { CrudLoadError, EntityFormRenderer, useAuthSafe, useCrudDocSafe, useCrudListSafe, useCrudSafe, useLocation, useNavigate, useSearchParams } from '@donotdev/ui';

import { formatValue, getCrudService, useCrudPageSize, useReport } from '../crud/crudImports';
import { aiConversationView, ChatTranscript } from './aiImports';
import type { AIConsoleEntities } from './aiImports';
import {
  ConsoleHeading,
  ConsoleRefusal,
  useAIAdminWrite,
  useBotCapabilityList,
  useBotConsole,
  useConsoleInvalidate,
  useConsoleTarget,
} from './BotConsole';
import {
  activeFilters,
  conversationCards,
  conversationsQuery,
  INBOX_QUERY,
  inboxFiltersOf,
  inboxUrlParams,
  NO_INBOX_FILTERS,
  rangeInverted,
  reasonTitle,
  transcriptTurns,
} from './consoleModel';
import type { InboxFilters } from './consoleModel';
import { ConsoleScope } from './ConsoleScope';
import type { ChatbotSectionProps } from './ConsoleScope';

/** The filters: a toolbar of compact fields (a date field's width), as many per row as fit, wrapping. */
const FILTER_COLS = 'repeat(auto-fit, minmax(min(100%, 10rem), 1fr))';

/** Wait after the last keystroke before searching, in ms. */
const SEARCH_DELAY = 300;

/** A select's « any » option (a select value cannot be empty). */
const ANY = '*';

/** The three-way « has a report » filter. */
const REPORTED = ['yes', 'no'] as const;

/** The fields of a FAQ entry made from a 👎 answer (its bot is the console's). */
const IMPROVE_FIELDS = ['language', 'key', 'question', 'answer', 'permission'] as const;

/** One row of the `ai_conversations` view. */
type ConversationViewRow = InferOutput<typeof aiConversationView>;

/** A capability's title by name (its name when the app has no such capability). */
type TitleOf = (name: string | null) => string;

/**
 * The capability titles of the app, as the admin reads them.
 *
 * @returns The title lookup
 */
function useTitleOf(): TitleOf {
  const capabilities = useBotCapabilityList();
  return (name) => (name ? (capabilities.data?.capabilities.find((cap) => cap.name === name)?.title ?? name) : '');
}

/**
 * The bot's requests waiting for approval (`ai_tasks`: `working`, not expired at the list's
 * first read), newest first.
 *
 * @param contextId - Only those of this conversation; absent: every one
 * @returns The list (`items`, `loading`, `error`, `refresh`); approve and refuse read it again
 */
function useWaitingTasks(contextId?: string) {
  const { bot } = useBotConsole();
  const { aiTaskEntity } = useConsoleTarget().entities;
  // one instant per mount: the query stays the same key while shown (a request expiring meanwhile is the server's to refuse)
  const [now] = useState(() => new Date().toISOString());
  const where: QueryWhereClause[] = [
    { field: 'bot', operator: '==', value: bot },
    { field: 'taskStatus', operator: '==', value: 'working' },
    { field: 'expiresAt', operator: '>', value: now },
  ];
  if (contextId) where.push({ field: 'contextId', operator: '==', value: contextId });
  return useCrudListSafe(aiTaskEntity, {
    queryOptions: { where, orderBy: [{ field: 'createdAt', direction: 'desc' }] },
    pagination: 'client',
    clientSort: null,
  });
}

/**
 * The bot's conversations, each as the visitor saw it, with its reports and approvals. In
 * `ChatbotConsoleTemplate`, or alone on an admin page.
 *
 * @param props - When alone: the bot, the `ai` function, the entities, the sections' pages
 * @returns The section
 */
export function ChatbotInboxSection(props: ChatbotSectionProps) {
  return (
    <ConsoleScope {...props}>
      <Inbox />
    </ConsoleScope>
  );
}

/**
 * The open conversation of the URL (`?conversation=`) and how to open or close it: a history
 * entry each, so the back button closes the sheet. Any section can use it: the URL's other
 * parameters stay.
 *
 * @returns The open conversation's id (null: none), and the function opening one (null: closes)
 */
export function useOpenConversation(): [string | null, (contextId: string | null) => void] {
  const query = useSearchParams();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const open = (contextId: string | null) => {
    const next = new URLSearchParams(query.toString());
    if (contextId) next.set(INBOX_QUERY.conversation, contextId);
    else next.delete(INBOX_QUERY.conversation);
    navigate(`${pathname}?${next.toString()}`);
  };
  return [query.get(INBOX_QUERY.conversation), open];
}

/**
 * A conversation in a sheet on the end side: the transcript, its reports and the requests
 * waiting for approval. Closing it (or the back button) returns to the page it opened over.
 *
 * @param props - The conversation, what to do when one of its requests was settled, closing
 * @returns The sheet
 */
export function ConversationSheet({
  contextId,
  onSettled,
  onClose,
}: {
  contextId: string;
  /** A request of this conversation was approved or refused. */
  onSettled?: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation('ai');
  return (
    <Sheet open onOpenChange={(next) => (next ? undefined : onClose())} title={t('capability.conversation.title')}>
      <ConversationPane key={contextId} contextId={contextId} onSettled={onSettled} />
    </Sheet>
  );
}

function Inbox() {
  const { t, language } = useTranslation('ai');
  const { bot } = useBotConsole();
  const accounts = useAuthSafe('users');
  const { aiBotEntity } = useConsoleTarget().entities;
  const crudReady = useCrudSafe('status') === 'ready';
  const capabilities = useBotCapabilityList();
  const titleOf = useTitleOf();
  const approvals = useWaitingTasks();
  const [openId, open] = useOpenConversation();
  const query = useSearchParams();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [filters, setFilters] = useState<InboxFilters>(() => inboxFiltersOf((name) => query.get(name)));
  /** The page shown; a filter change shows the first again. */
  const [page, setPage] = useState(1);
  const { pageSize, setPageSize } = useCrudPageSize({ collection: aiConversationView.metadata.collection });
  /** Bumped by « Clear »: the uncontrolled fields start again empty. */
  const [cleared, setCleared] = useState(0);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // the text search is a `contains` where: only on an adapter that runs it (Supabase)
  const searchable = crudReady && getCrudService().supportsContains();

  useEffect(() => () => clearTimeout(searchTimer.current), []);

  // the filters in the URL (shareable): a change replaces the entry, the other parameters stay
  useEffect(() => {
    const next = new URLSearchParams(query.toString());
    const urlParams = inboxUrlParams(filters);
    for (const key of Object.keys(urlParams)) next.delete(key);
    for (const [key, value] of Object.entries(urlParams)) if (value) next.set(key, value);
    if (next.toString() !== query.toString()) navigate(`${pathname}?${next.toString()}`, { replace: true });
    // why: only a change of the filters writes; the URL's own changes are read once, at mount
  }, [filters]);

  const inverted = rangeInverted(filters);
  const view = useReport<ConversationViewRow>(aiConversationView.metadata.collection, {
    schema: aiConversationView,
    queryOptions: conversationsQuery(bot, filters),
    enabled: crudReady && !inverted,
    page,
    pageSize,
  });

  // the section's first data: the requests waiting (the conversations: skeleton rows)
  if (!crudReady || capabilities.isLoading || approvals.loading) return <Spinner overlay />;

  /** A filter change: the first page again. */
  const set = <K extends keyof InboxFilters>(key: K, value: InboxFilters[K]) => {
    setFilters((previous) => ({ ...previous, [key]: value }));
    setPage(1);
  };
  const capabilityRows = capabilities.data?.capabilities ?? [];

  const filtersBar = (
    <Grid key={cleared} cols={FILTER_COLS} gap="tight" align="end">
      {searchable ? (
        <Input
          type="search"
          aria-label={t('capability.conversations.input.search.title')}
          placeholder={t('capability.conversations.input.search.title')}
          defaultValue={filters.search}
          onChange={(event) => {
            const text = event.currentTarget.value;
            clearTimeout(searchTimer.current);
            searchTimer.current = setTimeout(() => set('search', text), SEARCH_DELAY);
          }}
        />
      ) : null}
      <Input
        type="date"
        label={t('capability.conversations.input.from.title')}
        defaultValue={filters.from}
        onChange={(event) => set('from', event.currentTarget.value)}
      />
      <Input
        type="date"
        label={t('capability.conversations.input.to.title')}
        defaultValue={filters.to}
        onChange={(event) => set('to', event.currentTarget.value)}
      />
      <Select
        label={t('capability.conversations.input.rating.title')}
        value={filters.rating || ANY}
        onValueChange={(value) => set('rating', value === 'up' || value === 'down' ? value : '')}
        options={[
          { value: ANY, label: t('chatbotAdmin.console.inbox.any') },
          ...(['down', 'up'] as const).map((rating) => ({
            value: rating,
            label: t(`capability.conversations.input.rating.options.${rating}`),
          })),
        ]}
      />
      {capabilityRows.length > 0 ? (
        <Select
          label={t('capability.conversations.input.capability.title')}
          value={filters.capability || ANY}
          onValueChange={(value) => set('capability', value === ANY ? '' : value)}
          options={[
            { value: ANY, label: t('chatbotAdmin.console.inbox.any') },
            ...capabilityRows.map((cap) => ({ value: cap.name, label: cap.title })),
          ]}
        />
      ) : null}
      <Select
        label={t('capability.conversations.input.outcome.title')}
        value={filters.outcome || ANY}
        onValueChange={(value) => set('outcome', AI_ROUTER_OUTCOMES.find((outcome) => outcome === value) ?? '')}
        options={[
          { value: ANY, label: t('chatbotAdmin.console.inbox.any') },
          ...AI_ROUTER_OUTCOMES.map((outcome) => ({
            value: outcome,
            label: t(`capability.conversations.input.outcome.options.${outcome}`),
          })),
        ]}
      />
      <Select
        label={t('capability.conversations.input.reported.title')}
        value={filters.reported || ANY}
        onValueChange={(value) => set('reported', REPORTED.find((choice) => choice === value) ?? '')}
        options={[
          { value: ANY, label: t('chatbotAdmin.console.inbox.any') },
          ...REPORTED.map((choice) => ({ value: choice, label: t(`chatbotAdmin.console.inbox.reported.${choice}`) })),
        ]}
      />
      {activeFilters(filters) > 0 ? (
        <Button
          variant="ghost"
          intent="cancel"
          onClick={() => {
            clearTimeout(searchTimer.current);
            setFilters(NO_INBOX_FILTERS);
            setPage(1);
            setCleared((n) => n + 1);
          }}
        >
          {t('chatbotAdmin.console.inbox.clear')}
        </Button>
      ) : null}
    </Grid>
  );

  const columns: TableColumn<ConversationViewRow>[] = [
    {
      key: 'lastAt',
      title: t('capability.conversations.output.conversations.fields.lastAt.title'),
      sticky: true,
      sortValue: (row) => row.lastAt,
      render: (_value, row) => (
        <Stack direction="row" align="center" gap="tight" nowrap>
          <Text as="span" weight={row.contextId === openId ? 'semibold' : undefined}>
            {formatDate(row.lastAt, language, 'datetime')}
          </Text>
        </Stack>
      ),
    },
    {
      key: 'account',
      title: t('capability.conversations.output.conversations.fields.sub.title'),
      render: (_value, row) => <Account accountId={row.createdById} />,
    },
    {
      key: 'turns',
      title: t('capability.conversations.output.conversations.fields.turns.title'),
      dataIndex: 'turns',
      align: 'end',
    },
    {
      key: 'ratings',
      title: t('capability.conversation.output.turns.fields.rating.title'),
      sortValue: (row) => row.ratingsDown,
      render: (_value, row) =>
        row.ratingsUp + row.ratingsDown === 0 ? (
          <Text as="span" variant="muted">
            {t('chatbotAdmin.console.none')}
          </Text>
        ) : (
          t('chatbotAdmin.console.inbox.ratings', { up: row.ratingsUp, down: row.ratingsDown })
        ),
    },
    {
      key: 'reports',
      title: t('capability.conversations.output.conversations.fields.reports.title'),
      sortValue: (row) => row.reports,
      render: (_value, row) => (row.reports > 0 ? <Badge variant="warning">{row.reports}</Badge> : null),
    },
  ];

  const list = view.error ? (
    <CrudLoadError error={view.error} entity={t('capability.conversations.title')} onRetry={view.refresh} />
  ) : (
    <DataTable<ConversationViewRow>
      data={view.rows}
      columns={columns}
      getRowId={(row) => row.contextId}
      // one search, the toolbar's (`filters.search`): none on the loaded rows
      searchable={false}
      // skeleton rows while a page loads, as the CRUD lists
      loading={view.loading && !inverted}
      pageSize={pageSize}
      onPageSizeChange={setPageSize}
      // server pages (past AUTO_CLIENT_LIMIT conversations), as EntityList's
      {...(view.effectiveMode === 'server' && { currentPage: page, total: view.total, onPageChange: setPage })}
      emptyState={t('chatbotAdmin.console.inbox.empty')}
      onRowOpen={(row) => open(row.contextId)}
    />
  );

  return (
    <Stack gap="large">
      <ConsoleHeading
        title={t('chatbotAdmin.console.sections.inbox')}
        description={t('chatbotAdmin.console.descriptions.inbox')}
      />
      <Approvals approvals={approvals} titleOf={titleOf} onOpen={open} />
      <Stack gap="medium">
        {filtersBar}
        {inverted ? <Alert variant="warning" title={t('capability.conversations.range')} /> : null}
        {accounts.status === 'error' && !aiBotEntity.scope ? (
          <CrudLoadError
            error={accounts.error}
            entity={t('capability.conversations.output.conversations.fields.sub.title')}
            onRetry={() => void accounts.reload()}
          />
        ) : null}
        {list}
      </Stack>
      {openId ? <ConversationSheet contextId={openId} onClose={() => open(null)} /> : null}
    </Stack>
  );
}

/** A conversation's account: its e-mail, « signed in » when it is not known; nothing for a guest. */
function Account({ accountId }: { accountId: unknown }) {
  const { t } = useTranslation('ai');
  const { byId, status } = useAuthSafe('users');
  if (typeof accountId !== 'string') return null;
  const email = byId(accountId)?.email;
  if (email) return <Text as="span">{email}</Text>;
  return status === 'loading' ? null : <Badge variant="muted">{t('chatbotAdmin.console.inbox.signedIn')}</Badge>;
}

/** A transcript turn the admin may turn into a FAQ entry: the visitor's text and its language. */
interface Improving {
  text: string;
  language: string | null;
}

/** One conversation: the transcript, its reports, its requests waiting. */
function ConversationPane({
  contextId,
  onSettled,
}: {
  contextId: string;
  /** A request of this conversation was approved or refused. */
  onSettled?: () => void;
}) {
  const { t, language } = useTranslation('ai');
  const { bot } = useBotConsole();
  const capabilities = useBotCapabilityList();
  const titleOf = useTitleOf();
  const invalidate = useConsoleInvalidate();
  const { aiFaqEntryEntity, aiReportEntity, aiTurnEntity } = useConsoleTarget().entities;
  const turns = useCrudListSafe(aiTurnEntity, {
    queryOptions: {
      where: [
        { field: 'bot', operator: '==', value: bot },
        { field: 'contextId', operator: '==', value: contextId },
      ],
      orderBy: [{ field: 'seq', direction: 'asc' }],
    },
    pagination: 'client',
    clientSort: null,
  });
  const reports = useCrudListSafe(aiReportEntity, {
    queryOptions: {
      where: [
        { field: 'bot', operator: '==', value: bot },
        { field: 'contextId', operator: '==', value: contextId },
      ],
      orderBy: [{ field: 'createdAt', direction: 'asc' }],
    },
    pagination: 'client',
    clientSort: null,
  });
  const approvals = useWaitingTasks(contextId);
  const [improving, setImproving] = useState<Improving | null>(null);

  if (turns.error) {
    return (
      <CrudLoadError error={turns.error} entity={t('capability.conversation.title')} onRetry={turns.refresh} />
    );
  }
  if (turns.loading || reports.loading || approvals.loading || capabilities.isLoading) return <Spinner overlay />;

  const rows = turns.items;
  const transcript = transcriptTurns(rows);
  const cardOf = conversationCards(capabilities.data?.capabilities ?? []);
  const first = transcript[0];
  const accountId = rows.find((row) => typeof row.createdById === 'string')?.createdById;
  const waiting = approvals.items;

  return (
    <Stack gap="medium">
      {accountId ? (
        <DescriptionList
          items={[
            {
              label: t('capability.conversations.output.conversations.fields.sub.title'),
              value: <Account accountId={accountId} />,
            },
          ]}
        />
      ) : null}
      {first ? (
        <Text variant="muted" level="small">
          {t('chatbotAdmin.console.inbox.startedAt', { date: formatDate(first.at, language, 'datetime') })}
        </Text>
      ) : null}
      <Suspense fallback={<Spinner overlay />}>
        <ChatTranscript
          turns={transcript}
          cardOf={cardOf}
          after={({ message, rating }) => {
            if (rating !== 'down') return null;
            const row = rows.find((candidate) => candidate.seq === message.seq);
            if (!row || typeof row.text !== 'string' || row.text === '') return null;
            const said: Improving = { text: row.text, language: typeof row.language === 'string' ? row.language : null };
            return (
              <Stack direction="row" justify="start">
                <Button variant="link" intent="edit" onClick={() => setImproving(said)}>
                  {t('chatbotAdmin.console.inbox.improve')}
                </Button>
              </Stack>
            );
          }}
        />
      </Suspense>
      {reports.error ? (
        <CrudLoadError error={reports.error} entity={t('capability.reports.title')} onRetry={reports.refresh} />
      ) : reports.items.length > 0 ? (
        <Stack gap="tight">
          <Text as="h4" level="h6" weight="semibold">
            {t('capability.conversation.output.reports.title')}
          </Text>
          {reports.items.map((report) => (
            <ReportCard key={report.id} report={report} />
          ))}
        </Stack>
      ) : null}
      {approvals.error ? (
        <CrudLoadError error={approvals.error} entity={t('capability.approvals.title')} onRetry={approvals.refresh} />
      ) : waiting.length > 0 ? (
        <Stack gap="tight">
          <Text as="h4" level="h6" weight="semibold">
            {t('capability.approvals.title')}
          </Text>
          {waiting.map((task) => (
            <ApprovalCard key={task.id} task={task} title={titleOf(task.capability)} onSettled={onSettled} />
          ))}
        </Stack>
      ) : null}
      {improving ? (
        <Sheet
          open
          onOpenChange={(next) => (next ? undefined : setImproving(null))}
          title={t('chatbotAdmin.console.inbox.improve')}
          description={improving.text}
        >
          <EntityFormRenderer
            entity={aiFaqEntryEntity}
            operation="create"
            formId="chatbot-inbox-improve"
            // the bot is this console's: held by the form, not shown
            defaultValues={{
              bot,
              question: improving.text,
              ...(improving.language ? { language: improving.language } : {}),
            }}
            fields={IMPROVE_FIELDS}
            successPath={null}
            stickyActions={false}
            hideVisibilityInfo
            onCancel={() => setImproving(null)}
            onSaved={() => {
              setImproving(null);
              // the bot's script (`botScript`) holds the new entry
              void invalidate();
            }}
          />
        </Sheet>
      ) : null}
    </Stack>
  );
}

/** An `ai_reports` row, as its CRUD reads it. */
type ReportItem = InferEntityRow<AIConsoleEntities['aiReportEntity']>;

/** Props of {@link ChatbotReport}. */
export interface ChatbotReportProps {
  /** The report (`ai_reports` id). */
  reportId: string;
}

/**
 * One report outside the console, on the app's own record of it (its after-sales claim): what was
 * sent, its photos, and the reply, as the Inbox shows it. Admins only (the entity's access). A
 * report that is gone shows nothing.
 *
 * @param props - The report's id
 * @returns The report's card
 */
export function ChatbotReport({ reportId }: ChatbotReportProps) {
  const { t } = useTranslation('ai');
  const { aiReportEntity } = useConsoleTarget().entities;
  const report = useCrudDocSafe(aiReportEntity, reportId);
  if (report.error) {
    return <CrudLoadError error={report.error} entity={t('capability.reports.title')} onRetry={report.refresh} />;
  }
  if (report.loading) return <Spinner />;
  return report.data ? <ReportCard report={report.data} /> : null;
}

/** A report: what was sent, and the reply (sent, or its field). */
function ReportCard({ report }: { report: ReportItem }) {
  const { t, language } = useTranslation('ai');
  const bot = useBotCapabilityList().data;
  // « Reply » only when the app configured `reportReply` (its report mail)
  const canReply = bot?.canReply === true;
  const { aiReportEntity } = useConsoleTarget().entities;
  const reply = useAIAdminWrite<{ reportId: string; text: string }, ReportReplied>('reportReply', [
    aiReportEntity.collection,
  ]);
  const field = useRef<HTMLTextAreaElement>(null);
  const [issues, setIssues] = useState<readonly CapabilityIssue[]>([]);
  const replyId = useId();
  const fields = 'capability.reports.output.reports.fields';
  const status = report.reportStatus === 'open' ? 'open' : 'replied';

  const send = async () => {
    const text = field.current?.value.trim();
    if (!text) {
      field.current?.focus();
      return;
    }
    setIssues([]);
    try {
      await reply.mutateAsync({ reportId: report.id, text });
    } catch (error) {
      setIssues(error instanceof ConsoleRefusal ? error.issues : [{ message: t('chatbotAdmin.console.saveFailed') }]);
    }
  };

  return (
    <Card>
      <Stack gap="tight">
        <Stack direction="row" align="center" gap="tight" wrap="wrap">
          <Badge variant="outline">{t(`${fields}.kind.options.${report.kind}`)}</Badge>
          <Badge variant={status === 'open' ? 'warning' : 'success'}>{t(`${fields}.status.options.${status}`)}</Badge>
          <Text variant="muted" level="small">
            {formatDate(typeof report.createdAt === 'string' ? report.createdAt : null, language, 'datetime')}
          </Text>
        </Stack>
        <Text>{report.text}</Text>
        <DescriptionList
          orientation="rows"
          items={[
            ...(report.reason
              ? [{ label: t('capability.report.field.reason'), value: reasonTitle(bot?.capabilities ?? [], report.reason) }]
              : []),
            ...(report.email ? [{ label: t(`${fields}.email.title`), value: report.email }] : []),
            ...(report.purchase
              ? [{ label: t(`${fields}.purchase.title`), value: report.purchaseTitle ?? report.purchase }]
              : []),
            ...(report.items ? [{ label: t('capability.report.field.items'), value: report.items.split('\n').join(', ') }] : []),
            ...(report.page ? [{ label: t(`${fields}.page.title`), value: report.page }] : []),
            ...(report.appVersion ? [{ label: t(`${fields}.appVersion.title`), value: report.appVersion }] : []),
            // private files: the crud display signs each link on click
            ...(report.photos?.length
              ? [{ label: t('capability.report.field.photos'), value: formatValue(report.photos, aiReportEntity.fields.photos, t) }]
              : []),
          ]}
        />
        {report.reply ? (
          <Alert
            variant="success"
            title={
              report.repliedAt
                ? t('chatbotAdmin.console.inbox.repliedAt', { date: formatDate(report.repliedAt, language, 'datetime') })
                : t(`${fields}.reply.title`)
            }
            description={report.reply}
          />
        ) : null}
        {status === 'open' && canReply ? (
          <Stack gap="tight">
            <Label htmlFor={replyId}>{t('capability.reportReply.input.text.title')}</Label>
            <Textarea id={replyId} ref={field} rows={3} maxLength={AI_LIMITS.REPORT_TEXT_MAX} />
            {issues.length > 0 ? (
              <Alert variant="error" title={issues.map((issue) => issue.message).join('\n')} />
            ) : null}
            <Stack direction="row" justify="end">
              <Button variant="primary" loading={reply.isPending} onClick={() => void send()}>
                {t('chatbotAdmin.console.inbox.send')}
              </Button>
            </Stack>
          </Stack>
        ) : null}
      </Stack>
    </Card>
  );
}

/** An `ai_tasks` row, as its CRUD reads it. */
type TaskItem = InferEntityRow<AIConsoleEntities['aiTaskEntity']>;

/** A request waiting for approval: what will run, approve or refuse. */
function ApprovalCard({
  task,
  title,
  onSettled,
  onOpen,
}: {
  task: TaskItem;
  /** The capability's title. */
  title: string;
  onSettled?: () => void;
  onOpen?: () => void;
}) {
  const { t, language } = useTranslation('ai');
  const { aiTaskEntity } = useConsoleTarget().entities;
  const approve = useAIAdminWrite<{ taskId: string }, ApprovalSettled>('approve', [aiTaskEntity.collection]);
  const refuse = useAIAdminWrite<{ taskId: string }, ApprovalSettled>('refuse', [aiTaskEntity.collection]);
  const [issues, setIssues] = useState<readonly CapabilityIssue[]>([]);

  const settle = (write: typeof approve) => async () => {
    setIssues([]);
    try {
      await write.mutateAsync({ taskId: task.id });
      onSettled?.();
    } catch (error) {
      setIssues(error instanceof ConsoleRefusal ? error.issues : [{ message: t('chatbotAdmin.console.saveFailed') }]);
    }
  };

  return (
    <Card>
      <Stack gap="tight">
        <Stack direction="row" justify="between" align="center" gap="tight" wrap="wrap">
          <Stack gap="none">
            <Text weight="semibold">{title}</Text>
            <Text variant="muted" level="small">
              {t('chatbotAdmin.console.inbox.requested', {
                date: formatDate(typeof task.createdAt === 'string' ? task.createdAt : null, language, 'datetime'),
                expires: formatDate(task.expiresAt, language, 'datetime'),
              })}
            </Text>
          </Stack>
          <Stack direction="row" gap="tight" wrap="wrap">
            {onOpen ? (
              <Button variant="link" onClick={onOpen}>
                {t('chatbotAdmin.console.overview.openConversation')}
              </Button>
            ) : null}
            <ActionButton
              variant="outline"
              intent="cancel"
              confirmTitle={t('capability.refuse.title')}
              confirmText={t('chatbotAdmin.console.inbox.refuseConfirm', { action: title })}
              confirmLabel={t('capability.refuse.title')}
              cancelLabel={t('chatbotAdmin.console.cancel')}
              action={settle(refuse)}
            >
              {t('capability.refuse.title')}
            </ActionButton>
            <ActionButton
              variant="primary"
              confirmTitle={t('capability.approve.title')}
              confirmText={t('chatbotAdmin.console.inbox.approveConfirm', { action: title })}
              confirmLabel={t('capability.approve.title')}
              cancelLabel={t('chatbotAdmin.console.cancel')}
              action={settle(approve)}
            >
              {t('capability.approve.title')}
            </ActionButton>
          </Stack>
        </Stack>
        <JsonViewer data={task.input} defaultDepth={1} />
        {issues.length > 0 ? <Alert variant="error" title={issues.map((issue) => issue.message).join('\n')} /> : null}
      </Stack>
    </Card>
  );
}

/** Every request waiting for approval, above the conversations. */
function Approvals({
  approvals,
  titleOf,
  onOpen,
}: {
  approvals: ReturnType<typeof useWaitingTasks>;
  titleOf: TitleOf;
  onOpen: (contextId: string) => void;
}) {
  const { t } = useTranslation('ai');
  if (approvals.error) {
    return <CrudLoadError error={approvals.error} entity={t('capability.approvals.title')} onRetry={approvals.refresh} />;
  }
  if (approvals.items.length === 0) return null;
  return (
    <Stack gap="tight">
      <Text as="h3" level="h5" weight="semibold">
        {t('chatbotAdmin.console.inbox.waiting', { count: approvals.items.length })}
      </Text>
      {approvals.items.map((task) => {
        const { contextId } = task;
        return (
          <ApprovalCard
            key={task.id}
            task={task}
            title={titleOf(task.capability)}
            onOpen={typeof contextId === 'string' ? () => onOpen(contextId) : undefined}
          />
        );
      })}
    </Stack>
  );
}
