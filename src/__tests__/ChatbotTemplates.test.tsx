// @vitest-environment happy-dom
/**
 * @fileoverview The bot console, one page with two tabs, Review and Edit, on the framework's data layer
 * @description Review: one overlay spinner until the capabilities are in, then the tiles (each the
 * count of the `ai_conversations` rows its filter selects, pressed: the list filtered on it, in the
 * URL), the buttons used most and the conversations with the URL's filters, the account last. A
 * conversation is drawn from its `ai_turns` rows, its approvals read by `contextId`; « Fix » opens
 * the answer's form prefilled with the visitor's words, « Done » marks the question handled.
 * Edit: who may change the words only has the answers, the buttons and the texts, saved and
 * published through the admin function; who sets the bot up has the Actions tab, the history and,
 * as a tester, the test chat too. A
 * capability's check or approval is a CRUD update of the whole draft with the row's
 * `expectedUpdatedAt` (the row created on the first save, a stale draft shows the CRUD's conflict
 * message), a text too, a guided entry's buttons one of `actions` only. A
 * capability is a button target only when offered as one. The history lists a version by its date
 * and note, never its author's id. A tenant's entities call that tenant's functions.
 *
 * Stubs: `@donotdev/core` keeps the real TanStack hooks (`useQuery`, `useMutation`,
 * `useQueryClient`), its `getProvider('callable')` records each `{ name, args }` and answers each
 * `ai-admin` operation; `@donotdev/crud` reads and writes an in-memory store through the same
 * query client (reads recorded per collection, writes per operation); `useQueryParams` reads and
 * writes `state.search` and renders again; `@donotdev/ai/entities` gives each entity its collection.
 */

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { createElement, useSyncExternalStore } from 'react';
import type { ReactElement, ReactNode, Ref } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/** A `where` clause, as the sections send it. */
interface Clause {
  field: string;
  operator: string;
  value: unknown;
}

/** Query options, as the sections send them. */
interface Query {
  where?: Clause[];
  orderBy?: unknown;
  limit?: number;
}

/** A stored row. */
type Row = Record<string, unknown> & { id?: string };

const state = vi.hoisted(() => ({
  /** The URL's query string. */
  search: '',
  /** The hooks reading it. */
  listeners: new Set<() => void>(),
  /** The caller's role. */
  role: 'super' as 'admin' | 'super',
  /** What the entities let the caller do (`callerMay` on the answers, on the bot). */
  editsWords: true,
  setsUp: true,
  /** Every `ai-admin` call: its name and its arguments. */
  calls: [] as { name: string; args: unknown }[],
  /** What each `ai-admin` operation answers. */
  answers: {} as Record<string, unknown>,
  /** The app's accounts (`useAuthSafe('users')`), the state and the failure of their read. */
  users: [] as { id: string; email: string | null }[],
  usersStatus: 'ready' as 'ready' | 'error' | 'unavailable',
  usersError: null as Error | null,
  /** The CRUD's status (`degraded`: not installed, or refused by the visitor). */
  crudStatus: 'ready' as 'ready' | 'degraded',
  /** The CRUD store: collection (or view) → rows. */
  rows: {} as Record<string, Row[]>,
  /** Every CRUD list or doc read. */
  reads: [] as { collection: string; queryOptions: unknown }[],
  /** Every view read (`useReport`): its query options and page. */
  reports: [] as { view: string; queryOptions: unknown; pagination: string }[],
  /** Every CRUD write. */
  writes: [] as {
    collection: string;
    op: 'add' | 'bulk' | 'update' | 'delete';
    payload: unknown;
  }[],
  /** The failure every bulk update meets (null: written). */
  bulkFailure: null as Record<string, unknown> | null,
  /** Each write's new `updatedAt`. */
  stamp: 0,
  /** The query client of the test's render. */
  client: null as import('@tanstack/react-query').QueryClient | null,
  /** The last `ChatTranscript` props. */
  transcript: null as {
    turns: unknown[];
    cardOf: (name: string) => unknown;
  } | null,
  /** The options of every `Select` rendered, latest last. */
  selectOptions: [] as { value: string; label: string }[][],
  /** The entity forms rendered: their collection and default values. */
  forms: [] as { collection: string; defaultValues: unknown }[],
  /** Whether the CRUD adapter runs `contains` (`CrudService.supportsContains()`). */
  supportsContains: true,
  /** The app's languages (`getLanguageRouting().languages`). */
  appLanguages: ['en', 'fr'] as string[],
  /** Every `EntityList` rendered: its collection and query options. */
  lists: [] as { collection: string; queryOptions: unknown }[],
}));

vi.mock('@donotdev/core', async () => {
  const types =
    await vi.importActual<Record<string, unknown>>('@donotdev/types');
  const { useMutation, useQuery, useQueryClient } =
    await import('@tanstack/react-query');
  const RANKS = ['guest', 'user', 'admin', 'super'];
  const callable = {
    call: async (
      name: string,
      body: { arguments: Record<string, unknown> }
    ) => {
      state.calls.push({ name, args: body.arguments });
      const operation = name.slice(name.lastIndexOf('/') + 1);
      if (!(operation in state.answers))
        throw new Error(`unexpected call ${name}`);
      return {
        resultType: 'complete',
        structuredContent: state.answers[operation],
      };
    },
  };
  return {
    useTranslation: () => ({
      t: (key: string, options?: { count?: number }) =>
        options?.count !== undefined ? `${key}:${options.count}` : key,
      language: state.appLanguages[0],
    }),
    useBreakpoint: () => false,
    debounce: (run: (...args: unknown[]) => void) => run,
    hasRoleAccess: (role: string, required: string) =>
      RANKS.indexOf(role) >= RANKS.indexOf(required),
    formatDate: (date: string | null) => date ?? '',
    getLanguageRouting: () => ({
      languages: state.appLanguages,
      defaultLanguage: state.appLanguages[0],
    }),
    generateUUID: () => 'uuid',
    getProvider: (name: string) => {
      if (name !== 'callable') throw new Error(`unexpected provider ${name}`);
      return callable;
    },
    useMutation,
    useQuery,
    useQueryClient,
    AI_ADMIN_FUNCTION: types.AI_ADMIN_FUNCTION,
    AI_APPROVAL_MODES: types.AI_APPROVAL_MODES,
    AI_LIMITS: types.AI_LIMITS,
    AI_ROUTE: types.AI_ROUTE,
    AI_ROUTER_OUTCOMES: types.AI_ROUTER_OUTCOMES,
    BotSettingsSchema: types.BotSettingsSchema,
    applyTextEdits: types.applyTextEdits,
    withDraftTexts: types.withDraftTexts,
    CHAT_RATINGS: types.CHAT_RATINGS,
    DEFAULT_BOT_SETTINGS: types.DEFAULT_BOT_SETTINGS,
    membershipEntity: { collection: 'dndev_memberships' },
    FAQ_CAPABILITY: types.FAQ_CAPABILITY,
  };
});

vi.mock('@donotdev/crud', async () => {
  const { useQuery } = await import('@tanstack/react-query');
  const EMPTY: Row[] = [];
  const order = (a: unknown, b: unknown) =>
    typeof a === 'number' && typeof b === 'number'
      ? a - b
      : String(a) < String(b)
        ? -1
        : String(a) > String(b)
          ? 1
          : 0;
  const holds = (row: Row, { field, operator, value }: Clause) => {
    const cell = row[field];
    switch (operator) {
      case '==':
        return cell === value;
      case '>':
        return order(cell, value) > 0;
      case '>=':
        return order(cell, value) >= 0;
      case '<=':
        return order(cell, value) <= 0;
      case 'in':
        return Array.isArray(value) && value.includes(cell);
      case 'not-in':
        return Array.isArray(value) && !value.includes(cell);
      case 'array-contains':
        return Array.isArray(cell) && cell.includes(value);
      case 'contains':
        return (
          typeof cell === 'string' &&
          typeof value === 'string' &&
          cell.toLowerCase().includes(value.toLowerCase())
        );
      default:
        throw new Error(`unexpected operator ${operator}`);
    }
  };
  const select = (collection: string, options: Query = {}) => {
    const rows = (state.rows[collection] ?? []).filter((row) =>
      (options.where ?? []).every((clause) => holds(row, clause))
    );
    return options.limit === undefined ? rows : rows.slice(0, options.limit);
  };
  /** Optional columns a created row reads back as null (not written). */
  const NULL_COLUMNS: Record<string, Row> = {
    ai_bots: { draft: null, published: null, publishedAt: null },
  };
  const invalidate = (collection: string) =>
    state.client!.invalidateQueries({ queryKey: ['crud', collection] });
  const stamp = () => {
    state.stamp += 1;
    return new Date(Date.UTC(2026, 11, 14, 0, 0, state.stamp)).toISOString();
  };

  return {
    useCrudList: (
      entity: { collection: string },
      options: { queryOptions?: Query; enabled?: boolean } = {}
    ) => {
      const queryOptions = options.queryOptions ?? {};
      const query = useQuery({
        queryKey: ['crud', entity.collection, 'list', queryOptions],
        queryFn: async () => {
          state.reads.push({ collection: entity.collection, queryOptions });
          return select(entity.collection, queryOptions);
        },
        enabled: options.enabled ?? true,
      });
      const items = query.data ?? EMPTY;
      return {
        status: state.crudStatus,
        items,
        processed: items,
        loading: query.isLoading,
        fetching: query.isFetching,
        error: query.error,
        refresh: async () => {
          await query.refetch();
        },
      };
    },
    useCrudDoc: (entity: { collection: string }, id: string) => {
      const query = useQuery({
        queryKey: ['crud', entity.collection, 'doc', id],
        queryFn: async () => {
          state.reads.push({
            collection: entity.collection,
            queryOptions: { id },
          });
          return (
            (state.rows[entity.collection] ?? []).find(
              (row) => row.id === id
            ) ?? null
          );
        },
      });
      return {
        data: query.data ?? null,
        loading: query.isLoading,
        error: query.error,
        refresh: async () => {
          await query.refetch();
        },
      };
    },
    useReport: (
      view: string,
      options: { queryOptions?: Query; enabled?: boolean; pagination?: string }
    ) => {
      const queryOptions = options.queryOptions ?? {};
      const pagination = options.pagination ?? 'auto';
      const query = useQuery({
        queryKey: ['report', view, queryOptions, pagination],
        queryFn: async () => {
          state.reports.push({ view, queryOptions, pagination });
          return select(view, queryOptions);
        },
        enabled: options.enabled ?? true,
      });
      return {
        rows: query.data ?? EMPTY,
        total: query.data?.length,
        effectiveMode: 'client',
        loading: query.isLoading,
        fetching: query.isFetching,
        error: query.error,
        refresh: async () => {
          await query.refetch();
        },
      };
    },
    useCrud: (entity: { collection: string } | 'status') => {
      if (entity === 'status') return state.crudStatus;
      const { collection } = entity;
      return {
        add: async (data: Row) => {
          state.writes.push({ collection, op: 'add', payload: data });
          const id = `${collection}-${state.stamp + 1}`;
          state.rows[collection] = [
            ...(state.rows[collection] ?? []),
            { ...NULL_COLUMNS[collection], ...data, id, updatedAt: stamp() },
          ];
          await invalidate(collection);
          return { id };
        },
        update: async (id: string, patch: Row) => {
          state.writes.push({
            collection,
            op: 'update',
            payload: { id, patch },
          });
          state.rows[collection] = (state.rows[collection] ?? []).map((row) =>
            row.id === id ? { ...row, ...patch } : row
          );
          await invalidate(collection);
        },
        delete: async (id: string) => {
          state.writes.push({ collection, op: 'delete', payload: { id } });
          state.rows[collection] = (state.rows[collection] ?? []).filter(
            (row) => row.id !== id
          );
          await invalidate(collection);
        },
        bulk: async ({
          updates = [],
        }: {
          updates?: { id: string; patch: Row; expectedUpdatedAt?: string }[];
        }) => {
          state.writes.push({ collection, op: 'bulk', payload: { updates } });
          const failure = state.bulkFailure;
          if (failure) {
            return {
              insertedIds: [],
              updatedIds: [],
              deletedIds: [],
              failed: updates.map((update) => ({
                op: 'update',
                id: update.id,
                ...failure,
              })),
            };
          }
          state.rows[collection] = (state.rows[collection] ?? []).map((row) => {
            const update = updates.find((candidate) => candidate.id === row.id);
            return update
              ? { ...row, ...update.patch, updatedAt: stamp() }
              : row;
          });
          await invalidate(collection);
          return {
            insertedIds: [],
            updatedIds: updates.map((update) => update.id),
            deletedIds: [],
            failed: [],
          };
        },
      };
    },
    useCrudPageSize: () => ({ pageSize: 25, setPageSize: () => {} }),
    formatValue: (value: unknown) => String(value),
    callerMay: (entity: { collection: string }) =>
      entity.collection === 'ai_bots' ? state.setsUp : state.editsWords,
    getCrudService: () => ({
      invalidateCollection: invalidate,
      supportsContains: () => state.supportsContains,
    }),
  };
});

vi.mock('@donotdev/ai/entities', () => ({
  aiConsoleEntities: {
    aiBotEntity: { collection: 'ai_bots' },
    aiBotVersionEntity: { collection: 'ai_bot_versions' },
    aiFaqEntryEntity: { collection: 'ai_faq_entries' },
    aiReportEntity: { collection: 'ai_reports' },
    aiTaskEntity: { collection: 'ai_tasks' },
    aiTurnEntity: { collection: 'ai_turns' },
  },
  aiConversationView: { metadata: { collection: 'ai_conversations' } },
}));

vi.mock('@donotdev/ai', () => ({
  ChatTranscript: (p: {
    turns: { seq: number; rating: string | null }[];
    cardOf: (name: string) => unknown;
    after: (at: {
      message: { seq: number };
      rating: string | null;
    }) => ReactNode;
  }) => {
    state.transcript = p;
    return createElement(
      'div',
      null,
      ...p.turns.map((turn) =>
        createElement(
          'div',
          { key: turn.seq, 'data-turn': turn.seq },
          p.after({ message: turn, rating: turn.rating })
        )
      )
    );
  },
}));

vi.mock('@donotdev/components', () => {
  const part = (node: ReactNode) =>
    node === undefined || node === null
      ? null
      : createElement('span', null, node);
  const box = (p: {
    title?: ReactNode;
    label?: ReactNode;
    description?: ReactNode;
    children?: ReactNode;
  }) =>
    createElement(
      'div',
      null,
      part(p.title),
      part(p.label),
      part(p.description),
      p.children ?? null
    );
  const Tabs = (p: {
    value: string;
    onValueChange: (value: string) => void;
    items: { value: string; label: string; content: ReactNode }[];
  }) =>
    createElement(
      'div',
      null,
      ...p.items.map((item) =>
        createElement(
          'button',
          {
            key: item.value,
            role: 'tab',
            'aria-selected': item.value === p.value,
            onClick: () => p.onValueChange(item.value),
          },
          item.label
        )
      ),
      p.items.find((item) => item.value === p.value)?.content ?? null
    );
  const DataTable = (p: {
    data: Record<string, unknown>[];
    onRowOpen?: (row: unknown) => void;
    columns: {
      key: string;
      dataIndex?: string;
      render?: (value: unknown, row: unknown) => ReactNode;
    }[];
    toolbarStart?: ReactNode;
  }) =>
    createElement(
      'div',
      null,
      p.toolbarStart ?? null,
      ...p.data.flatMap((row, i) =>
        p.columns.map((col) => {
          const value = col.dataIndex ? row[col.dataIndex] : undefined;
          return createElement(
            'div',
            {
              key: `${i}:${col.key}`,
              'data-column': col.key,
              onClick: () => p.onRowOpen?.(row),
            },
            col.render ? col.render(value, row) : String(value ?? '')
          );
        })
      )
    );
  const Button = (p: {
    children?: ReactNode;
    onClick?: () => void;
    disabled?: boolean;
    loading?: boolean;
    tooltip?: string;
    'aria-label'?: string;
  }) =>
    createElement(
      'button',
      {
        onClick: p.onClick,
        disabled: p.disabled || p.loading,
        title: p.tooltip,
        'aria-label': p['aria-label'],
      },
      p.children ?? null
    );
  const Card = (p: {
    title?: ReactNode;
    onClick?: () => void;
    'aria-pressed'?: boolean;
    children?: ReactNode;
  }) =>
    p.onClick
      ? createElement(
          'button',
          {
            'data-tile': true,
            'aria-pressed': p['aria-pressed'],
            onClick: p.onClick,
          },
          part(p.title),
          p.children ?? null
        )
      : createElement('div', null, part(p.title), p.children ?? null);
  const List = (p: { items?: ReactNode[] }) =>
    createElement('div', null, ...(p.items ?? []));
  const Input = (p: {
    type?: string;
    label?: ReactNode;
    'aria-label'?: string;
    onChange?: (event: { currentTarget: { value: string } }) => void;
  }) =>
    p.type === 'search'
      ? createElement('input', {
          type: 'search',
          'aria-label': p['aria-label'],
          onChange: (event: { currentTarget: { value: string } }) =>
            p.onChange?.(event),
        })
      : box(p);
  const Select = (p: {
    label?: ReactNode;
    options: { value: string; label: string }[];
  }) => {
    state.selectOptions.push(p.options);
    return box(p);
  };
  const Spinner = (p: { overlay?: boolean }) =>
    createElement('div', {
      'data-testid': 'spinner',
      'data-overlay': p.overlay ? 'true' : 'false',
    });
  const Collapsible = (p: {
    trigger?: ReactNode;
    defaultOpen?: boolean;
    open?: boolean;
    children?: ReactNode;
  }) =>
    createElement(
      'div',
      {
        'data-testid': 'collapsible',
        'data-open': String(Boolean(p.open ?? p.defaultOpen)),
      },
      p.trigger ?? null,
      p.children ?? null
    );
  type OutlineNode = {
    id: string;
    label: ReactNode;
    icon?: { displayName?: string };
    children?: OutlineNode[];
  };
  const outline = (nodes: OutlineNode[]): ReactNode =>
    createElement(
      'ul',
      null,
      ...nodes.map((node) =>
        createElement(
          'li',
          {
            key: node.id,
            'data-node': node.id,
            'data-icon': node.icon?.displayName,
          },
          node.label,
          node.children ? outline(node.children) : null
        )
      )
    );
  const TreeView = (p: { nodes: OutlineNode[] }) => outline(p.nodes);
  const DescriptionList = (p: {
    items: { label: ReactNode; value: ReactNode }[];
  }) =>
    createElement(
      'dl',
      null,
      ...p.items.map((item, i) =>
        createElement('div', { key: i }, part(item.label), part(item.value))
      )
    );
  const ActionButton = (p: {
    action: () => Promise<unknown>;
    children?: ReactNode;
  }) => createElement('button', { onClick: () => void p.action() }, p.children);
  const Textarea = (p: {
    id?: string;
    ref?: Ref<HTMLTextAreaElement>;
    defaultValue?: string;
  }) =>
    createElement('textarea', {
      id: p.id,
      ref: p.ref,
      defaultValue: p.defaultValue,
    });
  const names = [
    'Alert',
    'Badge',
    'Grid',
    'JsonViewer',
    'Label',
    'Section',
    'Sheet',
    'Skeleton',
    'Stack',
    'Switch',
    'Text',
    'ToggleGroup',
  ];
  return {
    ...Object.fromEntries(names.map((name) => [name, box])),
    ActionButton,
    Button,
    Card,
    Collapsible,
    DataTable,
    DescriptionList,
    Input,
    List,
    Select,
    Spinner,
    Tabs,
    Textarea,
    TreeView,
  };
});

vi.mock('@donotdev/ui', async () => {
  const crud = await import('@donotdev/crud');
  return {
    useCrudSafe: crud.useCrud,
    useCrudListSafe: crud.useCrudList,
    useCrudDocSafe: crud.useCrudDoc,
    CrudLoadError: (p: { entity: string; error: Error | null }) =>
      createElement(
        'div',
        { role: 'alert' },
        `${p.entity}: ${p.error?.message ?? ''}`
      ),
    EntityFormRenderer: (p: {
      entity: { collection: string };
      defaultValues?: unknown;
      onSaved?: () => void;
    }) => {
      state.forms.push({
        collection: p.entity.collection,
        defaultValues: p.defaultValues,
      });
      return createElement(
        'button',
        { onClick: () => p.onSaved?.() },
        `form:${p.entity.collection}`
      );
    },
    EntityList: (p: {
      entity: { collection: string };
      queryOptions?: unknown;
      actions?: ReactNode;
    }) => {
      state.lists.push({
        collection: p.entity.collection,
        queryOptions: p.queryOptions,
      });
      return createElement(
        'div',
        null,
        `list:${p.entity.collection}`,
        p.actions
      );
    },
    useAuthSafe: () => ({
      items: state.users,
      byId: (id: string) => state.users.find((user) => user.id === id),
      status: state.usersStatus,
      error: state.usersError,
      reload: async () => {},
    }),
    useCaller: () => ({
      uid: 'u1',
      role: state.role,
      tier: 'free',
      memberships: [],
    }),
    useQueryParams: () => {
      const search = useSyncExternalStore(
        (listener) => {
          state.listeners.add(listener);
          return () => state.listeners.delete(listener);
        },
        () => state.search
      );
      return {
        query: new URLSearchParams(search),
        setQueries: (changes: Record<string, string | null>) => {
          const next = new URLSearchParams(state.search);
          for (const [key, value] of Object.entries(changes)) {
            if (value === null) next.delete(key);
            else next.set(key, value);
          }
          state.search = next.toString();
          for (const listener of state.listeners) listener();
        },
      };
    },
  };
});

vi.mock('../chatbot/ChatbotTestPane', () => ({
  default: () => createElement('div', null, 'test-pane'),
}));

const BOT = 'shop';
const CONTEXT = '11111111-1111-4111-8111-111111111111';
const OTHER_CONTEXT = '33333333-3333-4333-8333-333333333333';
const PUBLISHED_AT = '2026-12-10T10:00:00.000Z';
/** The `ai_bots` row's version, as read. */
const ROW_VERSION = '2026-12-12T09:00:00.000Z';
/** Far after the tests run: a request still waiting. */
const LATER = '2099-01-01T00:00:00.000Z';

const COUNTS = {
  conversations: 10,
  calls: 20,
  routes: 5,
  errors: 1,
  ratingsUp: 3,
  ratingsDown: 1,
};

/** `stats` over the default period. */
const stats = (over: Record<string, unknown> = {}) => ({
  since: '2026-11-14T00:00:00.000Z',
  until: '2026-12-14T00:00:00.000Z',
  ...COUNTS,
  openReports: 2,
  previous: {
    since: '2026-10-15T00:00:00.000Z',
    until: '2026-11-14T00:00:00.000Z',
    ...COUNTS,
    conversations: 8,
  },
  capabilities: [],
  outcomes: [],
  unanswered: [],
  ...over,
});

/** The accessible names of a capability's check or cross and of its eye (the mock's `t` returns the key). */
const TOGGLE = 'chatbotAdmin.console.capabilities.toggle';
const OPEN = 'chatbotAdmin.console.capabilities.open';

/** `refund`: manual approval set here, for professionals. */
const REFUND = {
  name: 'refund',
  title: 'Refund',
  description: null,
  verb: null,
  table: null,
  tableTitle: null,
  origin: 'app',
  browser: false,
  startedBy: ['text', 'button', 'call'],
  readOnly: false,
  destructive: false,
  openWorld: false,
  when: 'can:refund',
  audiences: ['pro'],
  undecided: [],
  conditions: [],
  dependsOn: [],
  enabled: { draft: true, published: true },
  approval: {
    draft: 'manual',
    published: 'auto',
    draftSource: 'editor',
    publishedSource: 'code',
    code: 'auto',
    manual: true,
  },
  calls: 0,
  errors: 0,
  inputSchema: { type: 'object' },
  outputSchema: null,
};

/** The draft of the `ai_bots` row: `faq` off, `refund` manual. */
const DRAFT = {
  disabled: ['faq'],
  approval: { refund: 'manual' },
  texts: { fr: { a: 'A' } },
  retentionDays: null,
};

/** An empty script. */
const SCRIPT = {
  personas: [],
  welcome: [],
  scope: { code: [], draft: null, published: null },
  cards: [],
  entries: [] as unknown[],
  checks: { brokenButtons: [] as unknown[], unknownWelcome: [] },
};

/** A row of the `ai_conversations` view: two typed messages, nothing needed. */
const conversation = (over: Row): Row => ({
  bot: BOT,
  contextId: CONTEXT,
  createdById: null,
  lastAt: '2026-12-11T00:17:01.000Z',
  turns: 2,
  routes: 2,
  capabilities: [],
  outcomes: [],
  ratingsUp: 0,
  ratingsDown: 0,
  reports: 0,
  texts: '',
  ...over,
});

/** What each `ai-admin` operation answers, fresh for each test. */
const answers = (): Record<string, unknown> => ({
  stats: stats(),
  botCapabilities: {
    personas: [{ id: 'pro', label: 'Professional' }],
    capabilities: [REFUND],
    canTest: false,
    canReply: true,
    canSyncFaq: false,
    hasMore: false,
    lastVisible: null,
  },
  botScript: SCRIPT,
});

/** The CRUD store, fresh for each test. */
const rows = (): Record<string, Row[]> => ({
  ai_bots: [
    {
      id: 'bot-row',
      bot: BOT,
      draft: DRAFT,
      published: {
        disabled: [],
        approval: {},
        texts: { fr: { a: 'A' } },
        retentionDays: null,
      },
      publishedAt: PUBLISHED_AT,
      updatedAt: ROW_VERSION,
    },
  ],
  ai_bot_versions: [
    {
      id: '22222222-2222-4222-8222-222222222222',
      bot: BOT,
      note: 'Refunds need approval',
      author: 'uid-123',
      publishedAt: PUBLISHED_AT,
      settings: {
        disabled: [],
        approval: { refund: 'manual' },
        texts: {},
        retentionDays: null,
      },
    },
  ],
  ai_faq_entries: [],
  ai_reports: [],
  ai_tasks: [],
  ai_turns: [],
  ai_conversations: [],
});

/** Renders under a fresh query client (no retry: a failed read shows at once). */
function show(element: ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  state.client = client;
  return render(createElement(QueryClientProvider, { client }, element));
}

/** The `ai-admin` calls of one operation. */
const callsOf = (operation: string) =>
  state.calls.filter((call) => call.name === `ai-admin/${operation}`);

/** The CRUD writes on one collection. */
const writesOf = (collection: string) =>
  state.writes.filter((write) => write.collection === collection);

beforeEach(() => {
  state.search = '';
  state.listeners.clear();
  state.role = 'super';
  state.editsWords = true;
  state.setsUp = true;
  state.calls = [];
  state.answers = answers();
  state.users = [];
  state.usersStatus = 'ready';
  state.usersError = null;
  state.rows = rows();
  state.reads = [];
  state.reports = [];
  state.writes = [];
  state.bulkFailure = null;
  state.stamp = 0;
  state.transcript = null;
  state.selectOptions = [];
  state.forms = [];
  state.supportsContains = true;
  state.appLanguages = ['en', 'fr'];
  state.lists = [];
  state.crudStatus = 'ready';
});

describe('ChatbotConsoleTemplate: Review', () => {
  it('shows one overlay spinner until the capabilities are in, then the page', async () => {
    const { ChatbotConsoleTemplate } = await import('../chatbot');
    show(createElement(ChatbotConsoleTemplate, { bot: BOT }));
    expect(screen.getByTestId('spinner').getAttribute('data-overlay')).toBe(
      'true'
    );
    expect(
      await screen.findByText('capability.conversations.title')
    ).toBeTruthy();
    expect(screen.queryByTestId('spinner')).toBeNull();
  });

  it('renders nothing without CRUD: no spinner that never ends, no save that writes nothing', async () => {
    state.crudStatus = 'degraded';
    const { ChatbotConsoleTemplate } = await import('../chatbot');
    const { container } = show(
      createElement(ChatbotConsoleTemplate, { bot: BOT })
    );
    expect(container.textContent).toBe('');
    expect(screen.queryByTestId('spinner')).toBeNull();
  });

  it('is the same page for an admin and for the super role', async () => {
    state.rows.ai_conversations = [conversation({ lastAt: 'a date' })];
    const { ChatbotConsoleTemplate } = await import('../chatbot');
    const seen: string[] = [];
    for (const role of ['admin', 'super'] as const) {
      state.role = role;
      const view = show(createElement(ChatbotConsoleTemplate, { bot: BOT }));
      await screen.findByText('a date');
      seen.push(view.container.textContent ?? '');
      view.unmount();
    }
    expect(seen[0]).toBe(seen[1]);
  });

  /** A tile, by its title. */
  const tile = (title: string) =>
    [...document.querySelectorAll<HTMLButtonElement>('[data-tile]')].find(
      (el) => el.textContent?.startsWith(title)
    );
  const ALL = 'capability.conversations.title';
  const OFFTOPIC = 'capability.conversations.input.outcome.options.offtopic';
  const DOWN = 'capability.conversations.input.rating.options.down';

  it('counts what may need someone, and a tile pressed filters the list on the same page', async () => {
    state.rows.ai_conversations = [
      conversation({ contextId: 'c1', lastAt: 'fine' }),
      conversation({ contextId: 'c2', lastAt: 'lost', outcomes: ['offtopic'] }),
      conversation({ contextId: 'c3', lastAt: 'lost too', outcomes: ['offtopic'] }),
      conversation({ contextId: 'c4', lastAt: 'clicked', routes: 0 }),
    ];
    const { ChatbotConsoleTemplate } = await import('../chatbot');
    show(createElement(ChatbotConsoleTemplate, { bot: BOT }));
    expect(await screen.findByText('fine')).toBeTruthy();
    expect(screen.queryByText('clicked')).toBeNull();
    await vi.waitFor(() => expect(tile(ALL)?.textContent).toMatch(/3$/));
    expect(tile(OFFTOPIC)?.textContent).toMatch(/2$/);
    expect(tile(DOWN)?.textContent).toMatch(/0$/);
    expect(tile(ALL)?.getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(tile(OFFTOPIC)!);
    await vi.waitFor(() => expect(screen.queryByText('fine')).toBeNull());
    expect(await screen.findByText('lost')).toBeTruthy();
    expect(screen.getByText('lost too')).toBeTruthy();
    expect(new URLSearchParams(state.search).get('outcome')).toBe('offtopic');
    expect(tile(OFFTOPIC)?.getAttribute('aria-pressed')).toBe('true');
    expect(tile(ALL)?.getAttribute('aria-pressed')).toBe('false');
  });

  it('lists the requests waiting above the conversations, each opening its own; an expired one is out', async () => {
    const task = (id: string, expiresAt: string) => ({
      id,
      bot: BOT,
      contextId: CONTEXT,
      capability: 'refund',
      taskStatus: 'working',
      expiresAt,
      createdAt: '2026-12-11T00:17:02.000Z',
      input: {},
    });
    state.rows.ai_tasks = [
      task('task-1', LATER),
      task('task-2', '2026-01-01T00:00:00.000Z'),
    ];
    const { ChatbotConsoleTemplate } = await import('../chatbot');
    show(createElement(ChatbotConsoleTemplate, { bot: BOT }));
    expect(
      await screen.findByText('chatbotAdmin.console.inbox.waiting:1')
    ).toBeTruthy();
    screen
      .getByText('chatbotAdmin.console.overview.openConversation')
      .click();
    expect(new URLSearchParams(state.search).get('conversation')).toBe(CONTEXT);
  });

  it('is one page with two tabs, Review first; the other tab drops the parameters of the one left', async () => {
    state.search = 'rating=down&capability=refund';
    const { ChatbotConsoleTemplate } = await import('../chatbot');
    show(createElement(ChatbotConsoleTemplate, { bot: BOT }));
    await screen.findByText('capability.conversations.title');
    expect(
      screen.getAllByRole('tab').map((item) => item.textContent)
    ).toEqual([
      'chatbotAdmin.console.views.review',
      'chatbotAdmin.console.views.edit',
    ]);
    screen
      .getByRole('tab', { name: 'chatbotAdmin.console.views.edit' })
      .click();
    expect(await screen.findByText(/^list:ai_faq_entries/)).toBeTruthy();
    expect(state.search).toBe('view=edit');
  });

  it('gives a caller who may not change the words Review alone, without tabs, whatever the URL', async () => {
    state.setsUp = false;
    state.editsWords = false;
    state.search = 'view=edit';
    const { ChatbotConsoleTemplate } = await import('../chatbot');
    show(createElement(ChatbotConsoleTemplate, { bot: BOT }));
    expect(
      await screen.findByText('capability.conversations.title')
    ).toBeTruthy();
    expect(screen.queryAllByRole('tab')).toEqual([]);
  });

  it('filters the list on the conversations that used a button', async () => {
    state.answers.stats = stats({
      capabilities: [{ capability: 'refund', calls: 4, errors: 0 }],
    });
    state.rows.ai_conversations = [
      conversation({ contextId: 'c1', lastAt: 'fine' }),
      conversation({
        contextId: 'c2',
        lastAt: 'refund asked',
        capabilities: ['refund'],
        routes: 0,
      }),
    ];
    const { ChatbotConsoleTemplate } = await import('../chatbot');
    show(createElement(ChatbotConsoleTemplate, { bot: BOT }));
    await screen.findByText('fine');
    (await screen.findByText('chatbotAdmin.console.review.button')).click();
    expect(await screen.findByText('refund asked')).toBeTruthy();
    expect(screen.queryByText('fine')).toBeNull();
    expect(callsOf('stats')).toEqual([
      { name: 'ai-admin/stats', args: { days: 30 } },
    ]);
  });

  it('shows the date first and the account last', async () => {
    state.rows.ai_conversations = [conversation({})];
    const { ChatbotConsoleTemplate } = await import('../chatbot');
    const { container } = show(
      createElement(ChatbotConsoleTemplate, { bot: BOT })
    );
    await vi.waitFor(() =>
      expect(container.querySelector('[data-column]')).not.toBeNull()
    );
    expect(
      [...container.querySelectorAll('[data-column]')].map((cell) =>
        cell.getAttribute('data-column')
      )
    ).toEqual([
      'lastAt',
      'capabilities',
      'turns',
      'ratings',
      'reports',
      'account',
    ]);
  });

  it("with a tenant app's entities, calls that tenant's admin function and shares no read with another tenant", async () => {
    const { ChatbotConsoleTemplate } = await import('../chatbot');
    const { aiConsoleEntities } = await import('@donotdev/ai/entities');
    const entities = {
      ...aiConsoleEntities,
      aiBotEntity: {
        ...aiConsoleEntities.aiBotEntity,
        scope: { field: 'bot', provider: 'tenant' },
      },
    };
    const view = show(
      createElement(ChatbotConsoleTemplate, { bot: BOT, entities })
    );
    await screen.findByText('capability.conversations.title');
    expect(state.calls.length).toBeGreaterThan(0);
    for (const { name } of state.calls)
      expect(name.startsWith(`ai-admin/${BOT}/`), name).toBe(true);
    const keys = state
      .client!.getQueryCache()
      .getAll()
      .map((query) => query.queryKey)
      .filter(([first]) => first === 'ai-admin');
    expect(keys.length).toBeGreaterThan(0);
    for (const key of keys) expect(key[1]).toBe(`ai-admin/${BOT}`);
    view.unmount();
  });

  it('reads the list with the filters the URL carries, each a where clause on the view', async () => {
    state.search =
      'from=2026-11-14&until=2026-12-14&rating=down&capability=refund&outcome=offtopic&reported=yes';
    const { ChatbotConsoleTemplate } = await import('../chatbot');
    show(createElement(ChatbotConsoleTemplate, { bot: BOT }));
    await vi.waitFor(() =>
      expect(state.reports).toContainEqual({
        view: 'ai_conversations',
        queryOptions: {
          where: [
            { field: 'bot', operator: '==', value: BOT },
            {
              field: 'lastAt',
              operator: '>=',
              value: new Date(2026, 10, 14).toISOString(),
            },
            {
              field: 'lastAt',
              operator: '<=',
              value: new Date(2026, 11, 14, 23, 59, 59, 999).toISOString(),
            },
            { field: 'ratingsDown', operator: '>', value: 0 },
            {
              field: 'capabilities',
              operator: 'array-contains',
              value: 'refund',
            },
            {
              field: 'outcomes',
              operator: 'array-contains',
              value: 'offtopic',
            },
            { field: 'reports', operator: '>', value: 0 },
          ],
          orderBy: [{ field: 'lastAt', direction: 'desc' }],
        },
        pagination: 'auto',
      })
    );
  });

  it("searches the conversations' texts in the one view read (`texts` contains), only where the adapter runs it", async () => {
    state.rows.ai_conversations = [
      conversation({ texts: 'Where is my REFUND?' }),
      conversation({ contextId: OTHER_CONTEXT, texts: 'hello' }),
    ];
    const { ChatbotConsoleTemplate } = await import('../chatbot');
    show(createElement(ChatbotConsoleTemplate, { bot: BOT }));
    const field = await screen.findByLabelText(
      'capability.conversations.input.search.title'
    );
    fireEvent.change(field, { target: { value: ' refund ' } });
    await vi.waitFor(() =>
      expect(state.reports).toContainEqual({
        view: 'ai_conversations',
        queryOptions: {
          where: [
            { field: 'bot', operator: '==', value: BOT },
            { field: 'routes', operator: '>', value: 0 },
            { field: 'texts', operator: 'contains', value: 'refund' },
          ],
          orderBy: [{ field: 'lastAt', direction: 'desc' }],
        },
        pagination: 'auto',
      })
    );
    expect(
      state.reads.filter((read) => read.collection === 'ai_turns')
    ).toEqual([]);
  });

  it("shows each conversation's e-mail, « signed in » for an account without one, nothing for a guest", async () => {
    state.users = [{ id: 'user-1', email: 'jane@shop.test' }];
    state.rows.ai_conversations = [
      conversation({
        contextId: CONTEXT,
        createdById: 'user-1',
        lastAt: '2026-12-11T00:17:01.000Z',
      }),
      conversation({
        contextId: OTHER_CONTEXT,
        createdById: null,
        lastAt: '2026-12-11T00:18:00.000Z',
      }),
      conversation({
        contextId: 'c3',
        createdById: 'user-2',
        lastAt: '2026-12-11T00:19:00.000Z',
      }),
      conversation({
        contextId: 'c4',
        createdById: 'user-1',
        lastAt: '2026-12-11T00:20:00.000Z',
      }),
    ];
    const { ChatbotConsoleTemplate } = await import('../chatbot');
    show(createElement(ChatbotConsoleTemplate, { bot: BOT }));
    expect(await screen.findAllByText('jane@shop.test')).toHaveLength(2);
    expect(
      screen.getAllByText('chatbotAdmin.console.inbox.signedIn')
    ).toHaveLength(1);
  });

  it('keeps the conversations and says so when the accounts cannot be read', async () => {
    state.usersStatus = 'error';
    state.usersError = new Error('refused');
    state.rows.ai_conversations = [conversation({ createdById: 'user-1' })];
    const { ChatbotConsoleTemplate } = await import('../chatbot');
    show(createElement(ChatbotConsoleTemplate, { bot: BOT }));
    expect(
      await screen.findByText('chatbotAdmin.console.inbox.signedIn')
    ).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('refused');
  });

  it('shows no error when the app has no account list (no auth, a provider without one)', async () => {
    state.usersStatus = 'unavailable';
    state.rows.ai_conversations = [conversation({ createdById: 'user-1' })];
    const { ChatbotConsoleTemplate } = await import('../chatbot');
    show(createElement(ChatbotConsoleTemplate, { bot: BOT }));
    expect(
      await screen.findByText('chatbotAdmin.console.inbox.signedIn')
    ).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it("heads a conversation with its account's e-mail", async () => {
    state.search = `conversation=${CONTEXT}`;
    state.users = [{ id: 'user-1', email: 'jane@shop.test' }];
    state.rows.ai_turns = [
      {
        id: 't1',
        bot: BOT,
        contextId: CONTEXT,
        createdById: 'user-1',
        seq: 1,
        at: '2026-12-11T00:17:00.000Z',
        text: 'Hi',
        capability: null,
        message: null,
        rating: null,
      },
    ];
    const { ChatbotConsoleTemplate } = await import('../chatbot');
    show(createElement(ChatbotConsoleTemplate, { bot: BOT }));
    expect(await screen.findByText('jane@shop.test')).toBeTruthy();
  });

  it('offers no text search when the CRUD adapter does not run `contains`', async () => {
    state.supportsContains = false;
    const { ChatbotConsoleTemplate } = await import('../chatbot');
    show(createElement(ChatbotConsoleTemplate, { bot: BOT }));
    await vi.waitFor(() => expect(state.reports.length).toBeGreaterThan(0));
    expect(
      screen.queryByLabelText('capability.conversations.input.search.title')
    ).toBeNull();
  });

  it("draws a conversation from its turns with the app's capabilities, and reads its approvals by context", async () => {
    state.search = `conversation=${CONTEXT}`;
    state.rows.ai_turns = [
      {
        id: 't1',
        bot: BOT,
        contextId: CONTEXT,
        seq: 1,
        at: '2026-12-11T00:17:00.000Z',
        text: 'Refund please',
        capability: null,
        message: null,
        rating: null,
      },
      {
        id: 't2',
        bot: BOT,
        contextId: CONTEXT,
        seq: 2,
        at: '2026-12-11T00:17:01.000Z',
        text: null,
        capability: 'refund',
        message: null,
        rating: 'up',
      },
      {
        id: 't3',
        bot: BOT,
        contextId: OTHER_CONTEXT,
        seq: 1,
        at: '2026-12-11T00:18:00.000Z',
        text: 'Other',
        capability: null,
        message: null,
        rating: null,
      },
    ];
    state.rows.ai_tasks = [
      {
        id: 'task-1',
        bot: BOT,
        contextId: CONTEXT,
        capability: 'refund',
        taskStatus: 'working',
        expiresAt: LATER,
        createdAt: '2026-12-11T00:17:02.000Z',
        input: {},
      },
    ];
    const { ChatbotConsoleTemplate } = await import('../chatbot');
    show(createElement(ChatbotConsoleTemplate, { bot: BOT }));
    await vi.waitFor(() => expect(state.transcript).not.toBeNull());
    expect(state.transcript?.turns).toEqual([
      {
        seq: 1,
        at: '2026-12-11T00:17:00.000Z',
        text: 'Refund please',
        capability: null,
        message: null,
        rating: null,
      },
      {
        seq: 2,
        at: '2026-12-11T00:17:01.000Z',
        text: null,
        capability: 'refund',
        message: null,
        rating: 'up',
      },
    ]);
    expect(state.transcript?.cardOf('refund')).toEqual({
      title: 'Refund',
      annotations: { readOnlyHint: false },
    });
    expect(state.reads).toContainEqual({
      collection: 'ai_turns',
      queryOptions: {
        where: [
          { field: 'bot', operator: '==', value: BOT },
          { field: 'contextId', operator: '==', value: CONTEXT },
        ],
        orderBy: [{ field: 'seq', direction: 'asc' }],
      },
    });
    const taskReads = state.reads.filter(
      (read) => read.collection === 'ai_tasks'
    );
    expect(
      taskReads.some((read) =>
        (read.queryOptions as Query).where?.some(
          (clause) =>
            clause.field === 'contextId' &&
            clause.operator === '==' &&
            clause.value === CONTEXT
        )
      )
    ).toBe(true);
    expect(await screen.findByText('capability.approvals.title')).toBeTruthy();
  });

  it('opens the answer form prefilled with the question the bot missed, and marks it handled once saved', async () => {
    state.answers.unansweredHandled = { handled: 1 };
    state.search = `conversation=${CONTEXT}`;
    state.rows.ai_turns = [
      {
        id: 't1',
        bot: BOT,
        contextId: CONTEXT,
        seq: 1,
        at: '2026-12-11T00:17:00.000Z',
        text: 'toto',
        language: 'fr',
        capability: null,
        message: null,
        rating: null,
        outcome: 'offtopic',
        handled: null,
      },
      {
        id: 't2',
        bot: BOT,
        contextId: CONTEXT,
        seq: 2,
        at: '2026-12-11T00:17:01.000Z',
        text: 'Hours?',
        language: 'fr',
        capability: null,
        message: null,
        rating: 'up',
        outcome: 'matched',
        handled: null,
      },
    ];
    const { ChatbotConsoleTemplate } = await import('../chatbot');
    const { container } = show(
      createElement(ChatbotConsoleTemplate, { bot: BOT })
    );
    const fix = await screen.findByText('chatbotAdmin.console.review.fix');
    expect(container.querySelector('[data-turn="2"]')?.textContent).toBe('');
    fix.click();
    const form = await screen.findByText('form:ai_faq_entries');
    expect(state.forms.at(-1)?.defaultValues).toEqual({
      bot: BOT,
      question: 'toto',
      language: 'fr',
    });
    expect(new URLSearchParams(state.search).get('fix')).toBe('t1');
    form.click();
    await vi.waitFor(() =>
      expect(callsOf('unansweredHandled')).toEqual([
        {
          name: 'ai-admin/unansweredHandled',
          args: { text: 'toto', language: 'fr' },
        },
      ])
    );
    expect(writesOf('ai_turns')).toEqual([]);
    expect(new URLSearchParams(state.search).get('fix')).toBeNull();
  });

  it('shows one report alone, outside the console: its text and items, read by its id', async () => {
    state.rows.ai_reports = [
      {
        id: 'r1',
        bot: BOT,
        kind: 'problem',
        reportStatus: 'open',
        text: 'Two jars broken',
        purchase: 'o1',
        purchaseTitle: 'CMD-1',
        items: 'Balm × 1\nSerum × 2',
        createdAt: '2026-12-11T00:17:00.000Z',
      },
      {
        id: 'r2',
        bot: BOT,
        kind: 'problem',
        reportStatus: 'open',
        text: 'Another',
        purchase: 'o2',
      },
    ];
    const { ChatbotReport } = await import('../chatbot');
    show(createElement(ChatbotReport, { reportId: 'r1' }));
    expect(await screen.findByText('Two jars broken')).toBeTruthy();
    expect(screen.getByText('Balm × 1, Serum × 2')).toBeTruthy();
    expect(screen.queryByText('Another')).toBeNull();
  });
});

describe('ChatbotConsoleTemplate: Edit', () => {
  beforeEach(() => {
    state.search = 'view=edit';
  });

  /** The Edit view's own tabs, after the console's two. */
  const tabs = () =>
    screen
      .getAllByRole('tab')
      .map((item) => item.textContent)
      .slice(2);

  it('gives who changes the words no Actions tab, no history, no test chat', async () => {
    state.setsUp = false;
    (state.answers.botCapabilities as { canTest: boolean }).canTest = true;
    state.search = 'view=edit&tab=actions';
    const { ChatbotConsoleTemplate } = await import('../chatbot');
    const { container } = show(
      createElement(ChatbotConsoleTemplate, { bot: BOT })
    );
    expect(await screen.findByText(/^list:ai_faq_entries/)).toBeTruthy();
    expect(tabs()).toEqual([
      'chatbotAdmin.console.tabs.answers',
      'chatbotAdmin.console.tabs.buttons',
      'chatbotAdmin.console.tabs.texts',
    ]);
    await vi.waitFor(() =>
      expect(callsOf('botCapabilities').length).toBeGreaterThan(0)
    );
    expect(container.textContent).not.toContain('chatbotAdmin.console.history');
    expect(screen.queryByText('test-pane')).toBeNull();
  });

  it('gives the super role every tab, the draft bar and, as a tester, the test chat', async () => {
    (state.answers.botCapabilities as { canTest: boolean }).canTest = true;
    const { ChatbotConsoleTemplate } = await import('../chatbot');
    show(createElement(ChatbotConsoleTemplate, { bot: BOT }));
    expect(await screen.findByText('test-pane')).toBeTruthy();
    expect(tabs()).toEqual([
      'chatbotAdmin.console.tabs.answers',
      'chatbotAdmin.console.tabs.buttons',
      'chatbotAdmin.console.tabs.texts',
      'chatbotAdmin.console.tabs.actions',
    ]);
    expect(screen.getByText('chatbotAdmin.console.draft.publish')).toBeTruthy();
  });

  it('offers no test chat to a super role the server does not let test', async () => {
    const { ChatbotConsoleTemplate } = await import('../chatbot');
    show(createElement(ChatbotConsoleTemplate, { bot: BOT }));
    await screen.findByText('chatbotAdmin.console.draft.publish');
    await vi.waitFor(() =>
      expect(callsOf('botCapabilities').length).toBeGreaterThan(0)
    );
    expect(screen.queryByText('test-pane')).toBeNull();
  });

  it("opens a tab in the URL, without the tab before's parameters", async () => {
    state.search = 'view=edit&tab=answers&answer=new&persona=pro';
    const { ChatbotConsoleTemplate } = await import('../chatbot');
    show(createElement(ChatbotConsoleTemplate, { bot: BOT }));
    expect(await screen.findByText('form:ai_faq_entries')).toBeTruthy();
    expect(state.forms.at(-1)?.defaultValues).toEqual({
      bot: BOT,
      language: 'en',
    });
    screen
      .getByRole('tab', { name: 'chatbotAdmin.console.tabs.buttons' })
      .click();
    expect(
      await screen.findByText('chatbotAdmin.console.script.outline')
    ).toBeTruthy();
    expect(Object.fromEntries(new URLSearchParams(state.search))).toEqual({
      view: 'edit',
      tab: 'buttons',
      persona: 'pro',
    });
  });

  it('shows what the draft changes and when it was published', async () => {
    const { ChatbotConsoleTemplate } = await import('../chatbot');
    show(createElement(ChatbotConsoleTemplate, { bot: BOT }));
    expect(
      await screen.findByText('chatbotAdmin.console.draft.pending')
    ).toBeTruthy();
    expect(
      screen.getByText(
        'chatbotAdmin.console.draft.parts.capabilities:1 · chatbotAdmin.console.draft.parts.approval:1'
      )
    ).toBeTruthy();
    expect(
      screen.getByText('chatbotAdmin.console.draft.publishedAt')
    ).toBeTruthy();
    expect(state.reads).toContainEqual({
      collection: 'ai_bots',
      queryOptions: { where: [{ field: 'bot', operator: '==', value: BOT }] },
    });
  });

  /** `botTexts` with one key, its default in both languages. */
  const greetingTexts = () => {
    const value = (language: string) => ({
      language,
      default: `${language} text`,
      draft: null,
      published: null,
    });
    return {
      texts: [
        {
          key: 'greeting',
          capability: null,
          code: null,
          orphan: false,
          overridden: false,
          values: [value('en'), value('fr')],
        },
      ],
      hasMore: false,
      lastVisible: null,
    };
  };

  /** Opens the greeting's editor, writes its French text and saves it. */
  const saveGreeting = async () => {
    state.search = 'view=edit&tab=texts&text=greeting';
    state.answers.botTexts = greetingTexts();
    const { ChatbotConsoleTemplate } = await import('../chatbot');
    const { container } = show(
      createElement(ChatbotConsoleTemplate, { bot: BOT })
    );
    const save = await screen.findByText('chatbotAdmin.console.save');
    fireEvent.change(container.querySelector('#chatbot-text-greeting-fr')!, {
      target: { value: 'Salut' },
    });
    save.click();
  };

  it('saves a text in the draft, the whole of it, on the row read', async () => {
    await saveGreeting();
    await vi.waitFor(() =>
      expect(writesOf('ai_bots')).toEqual([
        {
          collection: 'ai_bots',
          op: 'bulk',
          payload: {
            updates: [
              {
                id: 'bot-row',
                patch: {
                  draft: {
                    ...DRAFT,
                    texts: { fr: { a: 'A', greeting: 'Salut' } },
                  },
                },
                expectedUpdatedAt: ROW_VERSION,
              },
            ],
          },
        },
      ])
    );
    expect(await screen.findByText('chatbotAdmin.console.saved')).toBeTruthy();
    expect(callsOf('botTextsSave')).toEqual([]);
  });

  it('sends the text of who changes the words only to the admin function, never to the row', async () => {
    state.setsUp = false;
    state.answers.botTextsSave = { saved: true };
    await saveGreeting();
    await vi.waitFor(() =>
      expect(callsOf('botTextsSave')).toEqual([
        {
          name: 'ai-admin/botTextsSave',
          args: {
            textEdits: [{ language: 'fr', key: 'greeting', text: 'Salut' }],
          },
        },
      ])
    );
    expect(writesOf('ai_bots')).toEqual([]);
  });

  it("shows who changes the words only their texts to publish, never the rest of the draft", async () => {
    state.setsUp = false;
    const { ChatbotConsoleTemplate } = await import('../chatbot');
    const nothing = show(createElement(ChatbotConsoleTemplate, { bot: BOT }));
    await screen.findByText(/^list:ai_faq_entries/);
    expect(screen.queryByText('chatbotAdmin.console.draft.pending')).toBeNull();
    nothing.unmount();

    state.rows.ai_bots![0]!.draft = { ...DRAFT, texts: { fr: { a: 'B' } } };
    show(createElement(ChatbotConsoleTemplate, { bot: BOT }));
    expect(
      await screen.findByText('chatbotAdmin.console.draft.pending')
    ).toBeTruthy();
    expect(
      screen.getByText('chatbotAdmin.console.draft.parts.texts:1')
    ).toBeTruthy();
  });

  it('marks no button to fix or to publish for who changes the words only', async () => {
    state.setsUp = false;
    state.search = 'view=edit&tab=buttons';
    const gone = {
      name: 'gone',
      arguments: {},
      title: null,
      label: 'gone',
      entry: null,
      broken: 'capability' as const,
    };
    state.answers.botScript = {
      ...SCRIPT,
      scope: { code: [gone], draft: [], published: null },
      checks: {
        brokenButtons: [
          {
            at: 'scope.code.0',
            name: 'gone',
            entry: null,
            broken: 'capability',
          },
        ],
        unknownWelcome: [],
      },
    };
    const { ChatbotConsoleTemplate } = await import('../chatbot');
    const { container } = show(
      createElement(ChatbotConsoleTemplate, { bot: BOT })
    );
    expect(await screen.findByText('gone')).toBeTruthy();
    expect(
      container.querySelector('[data-node="scope"]')?.getAttribute('data-icon')
    ).not.toBe('TriangleAlert');
    expect(container.textContent).not.toContain(
      'chatbotAdmin.console.script.checks'
    );
    expect(container.textContent).not.toContain(
      'chatbotAdmin.console.script.unpublished'
    );
  });

  /** `botCapabilities` with a capability kept out of the chat beside `refund`. */
  const withApiCapability = () => {
    (
      state.answers.botCapabilities as { capabilities: unknown[] }
    ).capabilities = [
      REFUND,
      {
        ...REFUND,
        name: 'createParcelLabel',
        title: 'Parcel label',
        startedBy: ['call'],
      },
    ];
  };

  it('says in its panel what starts a capability', async () => {
    state.search = 'view=edit&tab=actions';
    withApiCapability();
    const { ChatbotConsoleTemplate } = await import('../chatbot');
    show(createElement(ChatbotConsoleTemplate, { bot: BOT }));
    (await screen.findAllByRole('button', { name: OPEN }))[1]?.click();
    expect(
      await screen.findByText(
        'chatbotAdmin.console.capabilities.detail.forWhom'
      )
    ).toBeTruthy();
    expect(
      screen.getAllByText('chatbotAdmin.console.capabilities.startedBy.call')
    ).toHaveLength(3);
    expect(
      screen.getAllByText('chatbotAdmin.console.capabilities.startedBy.button')
    ).toHaveLength(1);
  });

  it('says where each action is offered, its calls bare and its errors below', async () => {
    state.search = 'view=edit&tab=actions';
    (
      state.answers.botCapabilities as { capabilities: unknown[] }
    ).capabilities = [
      {
        ...REFUND,
        name: 'cart',
        title: 'Cart',
        browser: true,
        startedBy: ['text', 'button'],
      },
      {
        ...REFUND,
        name: 'createParcelLabel',
        title: 'Parcel label',
        startedBy: ['call'],
      },
      { ...REFUND, name: 'history', title: 'History', startedBy: ['button'] },
      { ...REFUND, calls: 7, errors: 2 },
    ];
    const { ChatbotConsoleTemplate } = await import('../chatbot');
    show(createElement(ChatbotConsoleTemplate, { bot: BOT }));
    await screen.findByText('Cart');
    expect(
      screen.getAllByText('chatbotAdmin.console.capabilities.startedBy.button')
    ).toHaveLength(3);
    expect(
      screen.getAllByText('chatbotAdmin.console.capabilities.startedBy.text')
    ).toHaveLength(2);
    expect(
      screen.getAllByText('chatbotAdmin.console.capabilities.startedBy.call')
    ).toHaveLength(2);
    expect(screen.getByText('7')).toBeTruthy();
    expect(
      screen.getByText('chatbotAdmin.console.capabilities.errors:2')
    ).toBeTruthy();
    expect(screen.queryByText(/capabilities\.calls/)).toBeNull();
  });

  it('writes who a line is for as badges, then its conditions in words, no « ? »', async () => {
    state.search = 'view=edit&tab=actions';
    (
      state.answers.botCapabilities as { capabilities: unknown[] }
    ).capabilities = [
      {
        ...REFUND,
        audiences: ['pro'],
        undecided: [],
        conditions: ['if they ordered before'],
      },
    ];
    const { ChatbotConsoleTemplate } = await import('../chatbot');
    show(createElement(ChatbotConsoleTemplate, { bot: BOT }));
    expect(await screen.findByText('Professional')).toBeTruthy();
    expect(screen.getByText('if they ordered before')).toBeTruthy();
    expect(screen.queryByText(/capabilities\.maybe/)).toBeNull();
  });

  it('lists a table as one line with a check and an eye per verb it allows, then the actions and the conversation', async () => {
    state.search = 'view=edit&tab=actions';
    const orders = (verb: string) => ({
      ...REFUND,
      name: `${verb}.orders`,
      title: `${verb} orders`,
      verb,
      table: 'orders',
      tableTitle: 'Orders',
      origin: 'framework',
    });
    (
      state.answers.botCapabilities as { capabilities: unknown[] }
    ).capabilities = [
      orders('browse'),
      orders('get'),
      REFUND,
      {
        ...REFUND,
        name: 'faq',
        title: 'FAQ',
        origin: 'framework',
        approval: { ...REFUND.approval, manual: false },
      },
    ];
    const { ChatbotConsoleTemplate } = await import('../chatbot');
    show(createElement(ChatbotConsoleTemplate, { bot: BOT }));
    expect(await screen.findByText('Orders')).toBeTruthy();
    for (const group of ['tables', 'actions', 'conversation'])
      expect(
        screen.getByText(`chatbotAdmin.console.capabilities.groups.${group}`)
      ).toBeTruthy();
    expect(screen.getAllByRole('button', { name: TOGGLE })).toHaveLength(4);
    expect(screen.getAllByRole('button', { name: OPEN })).toHaveLength(4);
    expect(screen.getAllByText('—')).toHaveLength(2);
    expect(screen.queryByText('browse orders')).toBeNull();
    screen.getAllByRole('button', { name: OPEN })[0]?.click();
    expect(await screen.findByText('browse orders')).toBeTruthy();
    await screen.findByText('chatbotAdmin.console.draft.pending');
    screen.getAllByRole('button', { name: TOGGLE })[0]?.click();
    await vi.waitFor(() =>
      expect(writesOf('ai_bots')[0]?.payload).toMatchObject({
        updates: [{ patch: { draft: { disabled: ['faq', 'browse.orders'] } } }],
      })
    );
  });

  /** A guided entry of the editor, with its buttons, and the script holding it. */
  const guided = (buttons: string[]) => {
    const button = (name: string) => ({
      name,
      arguments: {},
      title: null,
      label: name,
      entry: null,
      broken: null,
    });
    const entry = {
      language: 'en',
      key: 'hours',
      question: 'Hours?',
      answer: '9-5',
      permission: null,
      feeder: 'editor' as const,
      editable: true,
      buttons: buttons.map(button),
    };
    const script = {
      personas: [],
      welcome: [],
      scope: { code: [], draft: null, published: null },
      cards: [],
      entries: [entry],
      checks: { brokenButtons: [], unknownWelcome: [] },
    };
    return { entry, script };
  };

  it('folds the script checks into one count line and warns on the step and its ancestors; an entry no button reaches is no problem', async () => {
    state.search = 'view=edit&tab=buttons';
    const { entry } = guided([]);
    const lonely = (language: string) => ({
      ...entry,
      key: 'lonely',
      language,
    });
    const gone = {
      name: 'gone',
      arguments: {},
      title: null,
      label: 'gone',
      entry: null,
      broken: 'capability' as const,
    };
    state.answers.botScript = {
      personas: [],
      welcome: [],
      scope: { code: [gone], draft: null, published: null },
      cards: [],
      entries: [lonely('en'), lonely('fr')],
      checks: {
        brokenButtons: [
          {
            at: 'scope.code.0',
            name: 'gone',
            entry: null,
            broken: 'capability',
          },
        ],
        unknownWelcome: [],
      },
    };
    const { ChatbotConsoleTemplate } = await import('../chatbot');
    const { container } = show(
      createElement(ChatbotConsoleTemplate, { bot: BOT })
    );
    expect(
      await screen.findByText('chatbotAdmin.console.script.checks.count:1')
    ).toBeTruthy();
    expect(screen.getByTestId('collapsible').getAttribute('data-open')).toBe(
      'false'
    );
    expect(
      screen.getAllByText(
        'chatbotAdmin.console.script.checks.broken.capability'
      )
    ).toHaveLength(1);
    const icon = (id: string) =>
      container.querySelector(`[data-node="${id}"]`)?.getAttribute('data-icon');
    expect(icon('scope')).toBe('TriangleAlert');
    expect(icon('entries/e:lonely')).not.toBe('TriangleAlert');
    expect(icon('entries')).not.toBe('TriangleAlert');
  });

  it('shows the script only in the languages the app shows: outline and checks (the others stay behind the scenes)', async () => {
    state.search = 'view=edit&tab=buttons';
    state.appLanguages = ['fr'];
    const { entry } = guided([]);
    const guidedIn = (key: string, language: string) => ({
      ...entry,
      key,
      language,
    });
    state.answers.botScript = {
      personas: [],
      welcome: [],
      scope: { code: [], draft: null, published: null },
      cards: [],
      entries: [
        guidedIn('lonely', 'en'),
        guidedIn('lonely', 'fr'),
        guidedIn('english', 'en'),
      ],
      checks: { brokenButtons: [], unknownWelcome: [] },
    };
    const { ChatbotConsoleTemplate } = await import('../chatbot');
    const { container } = show(
      createElement(ChatbotConsoleTemplate, { bot: BOT })
    );
    expect(
      await screen.findByText('chatbotAdmin.console.script.checks.clean')
    ).toBeTruthy();
    expect(
      container.querySelector('[data-node="entries/e:lonely"]')
    ).not.toBeNull();
    expect(
      container.querySelector('[data-node="entries/e:english"]')
    ).toBeNull();
  });

  it('lists the answers in the languages the app shows only', async () => {
    state.appLanguages = ['fr'];
    const { ChatbotConsoleTemplate } = await import('../chatbot');
    show(createElement(ChatbotConsoleTemplate, { bot: BOT }));
    await vi.waitFor(() =>
      expect(state.lists).toContainEqual({
        collection: 'ai_faq_entries',
        queryOptions: {
          where: [
            { field: 'bot', operator: '==', value: BOT },
            { field: 'language', operator: 'in', value: ['fr'] },
          ],
        },
      })
    );
  });

  it('offers the texts only in the languages the app shows: one language, no picker', async () => {
    state.search = 'view=edit&tab=texts';
    const value = (language: string) => ({
      language,
      default: `${language} text`,
      draft: null,
      published: null,
    });
    state.answers.botTexts = {
      texts: [
        {
          key: 'greeting',
          capability: null,
          code: null,
          orphan: false,
          overridden: false,
          values: [value('en'), value('fr')],
        },
      ],
      hasMore: false,
      lastVisible: null,
    };
    const languagePicker = () =>
      state.selectOptions.filter((options) =>
        options.some((option) => option.value === 'fr')
      );
    const { ChatbotConsoleTemplate } = await import('../chatbot');

    state.appLanguages = ['en', 'fr'];
    const both = show(createElement(ChatbotConsoleTemplate, { bot: BOT }));
    expect(await screen.findByText('en text')).toBeTruthy();
    expect(languagePicker().at(-1)).toEqual([
      { value: 'en', label: 'EN' },
      { value: 'fr', label: 'FR' },
    ]);
    both.unmount();

    state.appLanguages = ['fr'];
    state.selectOptions = [];
    show(createElement(ChatbotConsoleTemplate, { bot: BOT }));
    expect(await screen.findByText('fr text')).toBeTruthy();
    expect(languagePicker()).toEqual([]);
    expect(screen.queryByText('en text')).toBeNull();
  });

  it('never offers a capability kept out of the chat as a button target', async () => {
    withApiCapability();
    const { BotConsoleProvider } = await import('../chatbot/BotConsole');
    const { ScriptButtons } = await import('../chatbot/ScriptButtons');
    const { entry, script } = guided([]);
    show(
      createElement(
        BotConsoleProvider,
        { bot: BOT },
        createElement(ScriptButtons, {
          owner: { kind: 'entry', entry },
          script,
        })
      )
    );
    await vi.waitFor(() =>
      expect(state.selectOptions.at(-1)?.map((o) => o.value)).toContain(
        'c:refund'
      )
    );
    expect(state.selectOptions.at(-1)?.map((o) => o.value)).not.toContain(
      'c:createParcelLabel'
    );
  });

  it('saves a capability check and approval as CRUD updates of the whole draft, each on the row read', async () => {
    state.search = 'view=edit&tab=actions';
    const { ChatbotConsoleTemplate } = await import('../chatbot');
    show(createElement(ChatbotConsoleTemplate, { bot: BOT }));
    expect(await screen.findByText('Professional')).toBeTruthy();
    screen.getByRole('button', { name: OPEN }).click();
    expect(
      await screen.findByText(
        'chatbotAdmin.console.capabilities.approvalSource.editor'
      )
    ).toBeTruthy();
    expect(callsOf('botCapabilities')).toContainEqual({
      name: 'ai-admin/botCapabilities',
      args: { days: 30, limit: 100 },
    });

    await screen.findByText('chatbotAdmin.console.draft.pending');
    screen.getByRole('button', { name: TOGGLE }).click();
    await vi.waitFor(() =>
      expect(writesOf('ai_bots')).toEqual([
        {
          collection: 'ai_bots',
          op: 'bulk',
          payload: {
            updates: [
              {
                id: 'bot-row',
                patch: { draft: { ...DRAFT, disabled: ['faq', 'refund'] } },
                expectedUpdatedAt: ROW_VERSION,
              },
            ],
          },
        },
      ])
    );

    const useCode = () =>
      screen.getByText(
        'chatbotAdmin.console.capabilities.useCode'
      ) as HTMLButtonElement;
    await vi.waitFor(() =>
      expect(callsOf('botCapabilities').length).toBeGreaterThan(1)
    );
    await vi.waitFor(() => expect(useCode().disabled).toBe(false));
    const saved = state.rows.ai_bots?.[0]?.updatedAt;
    expect(saved).not.toBe(ROW_VERSION);
    useCode().click();
    await vi.waitFor(() => expect(writesOf('ai_bots')).toHaveLength(2));
    expect(writesOf('ai_bots')[1]?.payload).toEqual({
      updates: [
        {
          id: 'bot-row',
          patch: {
            draft: { ...DRAFT, disabled: ['faq', 'refund'], approval: {} },
          },
          expectedUpdatedAt: saved,
        },
      ],
    });
  });

  it('creates the settings row on the first save', async () => {
    state.search = 'view=edit&tab=actions';
    state.rows.ai_bots = [];
    const { ChatbotConsoleTemplate } = await import('../chatbot');
    show(createElement(ChatbotConsoleTemplate, { bot: BOT }));
    await screen.findByText('Professional');
    await screen.findByText('chatbotAdmin.console.draft.pending');
    screen.getByRole('button', { name: TOGGLE }).click();
    await vi.waitFor(() =>
      expect(writesOf('ai_bots')).toEqual([
        {
          collection: 'ai_bots',
          op: 'add',
          payload: {
            bot: BOT,
            draft: {
              disabled: ['refund'],
              approval: {},
              texts: {},
              retentionDays: null,
            },
          },
        },
      ])
    );
  });

  it('shows the conflict and reads the draft again when it changed since it was read', async () => {
    state.search = 'view=edit&tab=actions';
    state.bulkFailure = {
      error: 'conflict',
      code: 'conflict',
      i18nKey: 'crud:form.conflict',
    };
    const { ChatbotConsoleTemplate } = await import('../chatbot');
    show(createElement(ChatbotConsoleTemplate, { bot: BOT }));
    await screen.findByText('Professional');
    await screen.findByText('chatbotAdmin.console.draft.pending');
    const settingsReads = () =>
      state.reads.filter((read) => read.collection === 'ai_bots').length;
    const before = settingsReads();
    screen.getByRole('button', { name: TOGGLE }).click();
    expect(await screen.findByText('crud:form.conflict')).toBeTruthy();
    expect(settingsReads()).toBeGreaterThan(before);
  });

  it("saves a guided entry's buttons as a CRUD update of its `actions` only, on the row read", async () => {
    state.rows.ai_faq_entries = [
      {
        id: 'faq-hours',
        bot: BOT,
        language: 'en',
        key: 'hours',
        question: 'Hours?',
        answer: '9-5',
        actions: [{ name: 'orders' }, { name: 'refund' }],
        updatedAt: '2026-12-01T08:00:00.000Z',
      },
    ];
    const { BotConsoleProvider } = await import('../chatbot/BotConsole');
    const { ScriptButtons } = await import('../chatbot/ScriptButtons');
    const { entry, script } = guided(['orders', 'refund']);
    show(
      createElement(
        BotConsoleProvider,
        { bot: BOT },
        createElement(ScriptButtons, {
          owner: { kind: 'entry', entry },
          script,
        })
      )
    );
    const remove = () =>
      screen.getAllByLabelText(
        'chatbotAdmin.console.script.remove'
      )[1] as HTMLButtonElement;
    await vi.waitFor(() => expect(remove().disabled).toBe(false));
    remove().click();
    await vi.waitFor(() =>
      expect(writesOf('ai_faq_entries')).toEqual([
        {
          collection: 'ai_faq_entries',
          op: 'bulk',
          payload: {
            updates: [
              {
                id: 'faq-hours',
                patch: { actions: [{ name: 'orders' }] },
                expectedUpdatedAt: '2026-12-01T08:00:00.000Z',
              },
            ],
          },
        },
      ])
    );
    expect(state.reads).toContainEqual({
      collection: 'ai_faq_entries',
      queryOptions: {
        where: [
          { field: 'bot', operator: '==', value: BOT },
          { field: 'language', operator: '==', value: 'en' },
          { field: 'key', operator: '==', value: 'hours' },
        ],
      },
    });
    expect(writesOf('ai_bots')).toHaveLength(0);
  });

  it("lists a version by its date and note, never the author's account id", async () => {
    state.search = 'view=edit&version=all';
    const { ChatbotConsoleTemplate } = await import('../chatbot');
    show(createElement(ChatbotConsoleTemplate, { bot: BOT }));
    const note = await screen.findByText('Refunds need approval');
    expect(within(note.parentElement!).getByText(PUBLISHED_AT)).toBeTruthy();
    expect(screen.queryByText('uid-123')).toBeNull();
  });
});
