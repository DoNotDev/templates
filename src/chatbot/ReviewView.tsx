'use client';

/**
 * @fileoverview The console's Review view: what did the bot do?
 * @description The figures, then the conversations they count, for the app's admins and a tenant's members
 * alike.
 * - Tiles (`REVIEW_TILES`): every conversation, then those off topic, rated 👎, with a report. Each
 *   is a count of the list's own read with that filter, the others kept: a tile and the list it
 *   opens always agree.
 * - The requests waiting for approval, when there are any ({@link Approvals}).
 * - The buttons used most over {@link BUTTONS_DAYS} days (`stats`), each filtering the list on
 *   the conversations that used it.
 * - The list: the `ai_conversations` view through `useReport`, newest first (`'auto'` pages). Who
 *   it is with comes last. A conversation where nothing was typed shows only when a filter asks
 *   for it (`typedOnly`).
 * - Every filter, the page and the open conversation are the URL's (`INBOX_QUERY`): shareable, and
 *   the back button closes the conversation ({@link ConversationSheet}).
 *
 * @version 0.5.3
 * @since 0.5.3
 * @author AMBROISE PARK Consulting
 */

import { ListFilter } from 'lucide-react';
import { useRef } from 'react';
import type { InferOutput } from 'valibot';

import {
  Alert,
  Badge,
  Button,
  Card,
  DataTable,
  Grid,
  Input,
  Select,
  Sheet,
  Stack,
  Switch,
  Text,
} from '@donotdev/components';
import type { TableColumn } from '@donotdev/components';
import {
  AI_ROUTER_OUTCOMES,
  debounce,
  formatDate,
  useTranslation,
} from '@donotdev/core';
import type { BotStats } from '@donotdev/core';
import {
  CrudLoadError,
  useAuthSafe,
  useQueryParams,
} from '@donotdev/ui';

import { aiConversationView } from './aiImports';
import {
  useAIAdmin,
  useBotCapabilityList,
  useBotConsole,
  useConsoleTarget,
} from './BotConsole';
import {
  activeFilters,
  conversationsQuery,
  INBOX_QUERY,
  inboxFiltersOf,
  NO_INBOX_FILTERS,
  rangeInverted,
  REVIEW_TILES,
  topCapabilities,
} from './consoleModel';
import { Account, Approvals, ConversationSheet, useTitleOf } from './Conversation';
import {
  getCrudService,
  useCrudPageSize,
  useReport,
} from '../crud/crudImports';

/** The filters: a toolbar of compact fields (a date field's width), as many per row as fit, wrapping. */
const FILTER_COLS = 'repeat(auto-fit, minmax(min(100%, 10rem), 1fr))';

/** The tiles: as many per row as fit. */
const TILE_COLS = 'repeat(auto-fit, minmax(min(100%, 9rem), 1fr))';

/** Wait after the last keystroke before searching, in ms. */
const SEARCH_DELAY = 300;

/** Runs the last search typed once the visitor stops typing. */
const searchLater = debounce((search: () => void) => search(), SEARCH_DELAY);

/** The period the most used buttons are counted over, in days. */
const BUTTONS_DAYS = 30;

/** A select's « any » option (a select value cannot be empty). */
const ANY = '*';

/** The three-way « has a report » filter. */
const REPORTED = ['yes', 'no'] as const;

/** The filters behind « Filters ». */
const MORE_FILTERS = [
  'rating',
  'capability',
  'outcome',
  'reported',
  'clicks',
] as const;

/** One row of the `ai_conversations` view. */
type ConversationViewRow = InferOutput<typeof aiConversationView>;

/**
 * What the bot did: the figures, the requests waiting, the conversations and, in each one, its
 * answers to fix, its report to reply to, its request to approve. Inside a `BotConsoleProvider`.
 *
 * @returns The view
 */
export function ReviewView() {
  const { query, setQueries } = useQueryParams();
  const openId = query.get(INBOX_QUERY.conversation);
  return (
    <Stack gap="large">
      <Tiles />
      <Approvals />
      <TopButtons />
      <Conversations />
      {openId ? (
        <ConversationSheet
          contextId={openId}
          onClose={() =>
            setQueries(
              { [INBOX_QUERY.conversation]: null, [INBOX_QUERY.fix]: null },
              { preserveScroll: true }
            )
          }
        />
      ) : null}
    </Stack>
  );
}

/**
 * The list's filters, the URL's.
 *
 * @returns The filters; `setFilters`: some of them changed, the first page shown again
 */
function useInboxFilters() {
  const { query, setQueries } = useQueryParams();
  const filters = inboxFiltersOf((name) => query.get(name));
  const setFilters = (
    changes: Readonly<Partial<Record<keyof typeof INBOX_QUERY, string>>>
  ) =>
    setQueries(
      {
        ...Object.fromEntries(
          Object.entries(changes).map(([key, value]) => [
            key,
            value === '' ? null : value,
          ])
        ),
        [INBOX_QUERY.page]: null,
      },
      { replace: true, preserveScroll: true }
    );
  return { filters, setFilters };
}

/** Every conversation, then those that may need someone. */
function Tiles() {
  const { t } = useTranslation('ai');
  return (
    <Grid cols={TILE_COLS} gap="medium">
      {REVIEW_TILES.map((filter) => (
        <Tile
          key={Object.values(filter).join()}
          filter={filter}
          title={
            filter.rating
              ? t(
                  `capability.conversations.input.rating.options.${filter.rating}`
                )
              : filter.outcome
                ? t(
                    `capability.conversations.input.outcome.options.${filter.outcome}`
                  )
                : filter.reported
                  ? t(`chatbotAdmin.console.inbox.reported.${filter.reported}`)
                  : t('capability.conversations.title')
          }
        />
      ))}
    </Grid>
  );
}

/** How many conversations the list shows with this filter; pressed, the list shows them. */
function Tile({
  filter,
  title,
}: {
  filter: (typeof REVIEW_TILES)[number];
  title: string;
}) {
  const { t, language } = useTranslation('ai');
  const { bot } = useBotConsole();
  const { filters, setFilters } = useInboxFilters();
  const count = useReport<ConversationViewRow>(
    aiConversationView.metadata.collection,
    {
      schema: aiConversationView,
      queryOptions: conversationsQuery(bot, { ...filters, ...filter }),
      enabled: !rangeInverted(filters),
      pagination: 'server',
      pageSize: 1,
    }
  );
  const active =
    filters.rating === filter.rating &&
    filters.outcome === filter.outcome &&
    filters.reported === filter.reported;
  return (
    <Card
      title={title}
      variant={active ? 'primary' : undefined}
      aria-pressed={active}
      onClick={() => setFilters(filter)}
    >
      <Text as="span" level="h3" weight="bold">
        {count.total === undefined
          ? t('chatbotAdmin.console.none')
          : count.total.toLocaleString(language)}
      </Text>
    </Card>
  );
}

/** The buttons used most, each filtering the list on the conversations that used it. */
function TopButtons() {
  const { t, language } = useTranslation('ai');
  const titleOf = useTitleOf();
  const { filters, setFilters } = useInboxFilters();
  const stats = useAIAdmin<BotStats>('stats', { days: BUTTONS_DAYS });
  if (stats.error) {
    return (
      <CrudLoadError
        error={stats.error}
        entity={t('chatbotAdmin.console.review.topButtons', {
          days: BUTTONS_DAYS,
        })}
        onRetry={() => stats.refetch()}
      />
    );
  }
  const top = topCapabilities(stats.data?.capabilities ?? []);
  if (top.length === 0) return null;
  return (
    <Stack direction="row" align="center" gap="tight" wrap="wrap">
      <Text variant="muted" level="small">
        {t('chatbotAdmin.console.review.topButtons', { days: BUTTONS_DAYS })}
      </Text>
      {top.map(({ capability, calls }) => {
        const active = filters.capability === capability;
        return (
          <Button
            key={capability}
            variant={active ? 'primary' : 'outline'}
            aria-pressed={active}
            onClick={() => setFilters({ capability: active ? '' : capability })}
          >
            {t('chatbotAdmin.console.review.button', {
              title: titleOf(capability),
              calls: calls.toLocaleString(language),
            })}
          </Button>
        );
      })}
    </Stack>
  );
}

/** The conversations, their filters, the open one's row marked. */
function Conversations() {
  const { t, language } = useTranslation(['ai', 'crud']);
  const { bot } = useBotConsole();
  const { aiBotEntity } = useConsoleTarget().entities;
  const accounts = useAuthSafe('users');
  const titleOf = useTitleOf();
  const { query, setQueries } = useQueryParams();
  const { filters, setFilters } = useInboxFilters();
  const { pageSize, setPageSize } = useCrudPageSize({
    collection: aiConversationView.metadata.collection,
  });
  const openId = query.get(INBOX_QUERY.conversation);
  const page = Math.max(1, Number(query.get(INBOX_QUERY.page)) || 1);
  const inverted = rangeInverted(filters);
  const view = useReport<ConversationViewRow>(
    aiConversationView.metadata.collection,
    {
      schema: aiConversationView,
      queryOptions: conversationsQuery(bot, filters),
      enabled: !inverted,
      page,
      pageSize,
    }
  );

  const columns: TableColumn<ConversationViewRow>[] = [
    {
      key: 'lastAt',
      title: t(
        'capability.conversations.output.conversations.fields.lastAt.title'
      ),
      sticky: true,
      width: '11rem',
      sortValue: (row) => row.lastAt,
      render: (_value, row) => (
        <Text
          as="span"
          weight={row.contextId === openId ? 'semibold' : undefined}
        >
          {formatDate(row.lastAt, language, 'datetime')}
        </Text>
      ),
    },
    {
      key: 'capabilities',
      title: t('capability.conversations.input.capability.title'),
      sortable: false,
      lines: 2,
      minWidth: '14rem',
      render: (_value, row) =>
        (row.capabilities ?? []).map((name) => titleOf(name)).join(' · '),
    },
    {
      key: 'turns',
      title: t(
        'capability.conversations.output.conversations.fields.turns.title'
      ),
      dataIndex: 'turns',
      width: '6rem',
      align: 'end',
    },
    {
      key: 'ratings',
      title: t('capability.conversations.input.rating.title'),
      sortable: false,
      width: '8rem',
      render: (_value, row) =>
        row.ratingsUp || row.ratingsDown
          ? t('chatbotAdmin.console.inbox.ratings', {
              up: row.ratingsUp,
              down: row.ratingsDown,
            })
          : null,
    },
    {
      key: 'reports',
      title: t(
        'capability.conversations.output.conversations.fields.reports.title'
      ),
      width: '7rem',
      align: 'end',
      render: (_value, row) =>
        row.reports ? <Badge variant="warning">{row.reports}</Badge> : null,
    },
    {
      key: 'account',
      title: t(
        'capability.conversations.output.conversations.fields.sub.title'
      ),
      width: '12rem',
      hideOnPhone: true,
      render: (_value, row) => <Account accountId={row.createdById} />,
    },
  ];

  return (
    <Stack gap="medium">
      <Filters filters={filters} setFilters={setFilters} />
      {inverted ? (
        <Alert variant="warning" title={t('capability.conversations.range')} />
      ) : null}
      {accounts.status === 'error' && !aiBotEntity.scope ? (
        <CrudLoadError
          error={accounts.error}
          entity={t(
            'capability.conversations.output.conversations.fields.sub.title'
          )}
          onRetry={() => void accounts.reload()}
        />
      ) : null}
      {view.error ? (
        <CrudLoadError
          error={view.error}
          entity={t('capability.conversations.title')}
          onRetry={view.refresh}
        />
      ) : (
        <DataTable<ConversationViewRow>
          data={view.rows}
          columns={columns}
          getRowId={(row) => row.contextId}
          searchable={false}
          loading={view.loading && !inverted}
          pageSize={pageSize}
          onPageSizeChange={setPageSize}
          {...(view.effectiveMode === 'server' && {
            currentPage: page,
            total: view.total,
            onPageChange: (next: number) =>
              setQueries(
                { [INBOX_QUERY.page]: String(next) },
                { replace: true }
              ),
          })}
          emptyState={t('chatbotAdmin.console.inbox.empty')}
          onRowOpen={(row) =>
            setQueries(
              { [INBOX_QUERY.conversation]: row.contextId },
              { preserveScroll: true }
            )
          }
        />
      )}
    </Stack>
  );
}

/** The list's filters: the search and the days in the toolbar, the others behind « Filters ». */
function Filters({ filters, setFilters }: ReturnType<typeof useInboxFilters>) {
  const { t } = useTranslation(['ai', 'crud']);
  const capabilities = useBotCapabilityList().data?.capabilities ?? [];
  const search = useRef<HTMLInputElement>(null);
  const any = { value: ANY, label: t('chatbotAdmin.console.inbox.any') };
  const more = MORE_FILTERS.filter((key) => filters[key] !== '').length;
  const picked = (value: string) => (value === ANY ? '' : value);

  return (
    <Grid cols={FILTER_COLS} gap="tight" align="end">
      {getCrudService().supportsContains() ? (
        <Input
          ref={search}
          type="search"
          aria-label={t('capability.conversations.input.search.title')}
          placeholder={t('capability.conversations.input.search.title')}
          defaultValue={filters.search}
          onChange={(event) => {
            const value = event.currentTarget.value;
            searchLater(() => setFilters({ search: value }));
          }}
        />
      ) : null}
      <Input
        type="date"
        label={t('capability.conversations.input.from.title')}
        value={filters.from}
        onChange={(event) => setFilters({ from: event.currentTarget.value })}
      />
      <Input
        type="date"
        label={t('capability.conversations.input.to.title')}
        value={filters.to}
        onChange={(event) => setFilters({ until: event.currentTarget.value })}
      />
      <Sheet
        size="narrow"
        title={t('crud:filters.title')}
        closeLabel={t('crud:actions.close')}
        trigger={
          <Button
            variant="outline"
            icon={ListFilter}
            badge={more}
            aria-label={
              more > 0
                ? t('crud:filters.buttonActive', { count: more })
                : t('crud:filters.button')
            }
          >
            {t('crud:filters.button')}
          </Button>
        }
      >
        <Stack gap="medium">
          <Switch
            label={t('chatbotAdmin.console.review.clicks')}
            checked={filters.clicks === 'yes'}
            onCheckedChange={(checked) =>
              setFilters({ clicks: checked ? 'yes' : '' })
            }
          />
          <Select
            label={t('capability.conversations.input.rating.title')}
            value={filters.rating || ANY}
            onValueChange={(value) => setFilters({ rating: picked(value) })}
            options={[
              any,
              ...(['down', 'up'] as const).map((rating) => ({
                value: rating,
                label: t(
                  `capability.conversations.input.rating.options.${rating}`
                ),
              })),
            ]}
          />
          {capabilities.length > 0 ? (
            <Select
              label={t('capability.conversations.input.capability.title')}
              value={filters.capability || ANY}
              onValueChange={(value) =>
                setFilters({ capability: picked(value) })
              }
              options={[
                any,
                ...capabilities.map((cap) => ({
                  value: cap.name,
                  label: cap.title,
                })),
              ]}
            />
          ) : null}
          <Select
            label={t('capability.conversations.input.outcome.title')}
            value={filters.outcome || ANY}
            onValueChange={(value) => setFilters({ outcome: picked(value) })}
            options={[
              any,
              ...AI_ROUTER_OUTCOMES.map((outcome) => ({
                value: outcome,
                label: t(
                  `capability.conversations.input.outcome.options.${outcome}`
                ),
              })),
            ]}
          />
          <Select
            label={t('capability.conversations.input.reported.title')}
            value={filters.reported || ANY}
            onValueChange={(value) => setFilters({ reported: picked(value) })}
            options={[
              any,
              ...REPORTED.map((choice) => ({
                value: choice,
                label: t(`chatbotAdmin.console.inbox.reported.${choice}`),
              })),
            ]}
          />
        </Stack>
      </Sheet>
      {activeFilters(filters) > 0 ? (
        <Button
          variant="ghost"
          intent="cancel"
          onClick={() => {
            if (search.current) search.current.value = '';
            const { to: until, ...none } = NO_INBOX_FILTERS;
            setFilters({ ...none, until });
          }}
        >
          {t('chatbotAdmin.console.inbox.clear')}
        </Button>
      ) : null}
    </Grid>
  );
}
