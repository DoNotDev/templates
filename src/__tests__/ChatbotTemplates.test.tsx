// @vitest-environment happy-dom
/**
 * @fileoverview Chatbot console template and sections, on the framework's data layer
 * @description The console shows one overlay spinner until the bot's settings (`ai_bots` CRUD)
 * and capabilities (`ai-admin/botCapabilities`) are in, then every section but Test (shown to a
 * tester only, `canTest`), in order, opening the URL's section (the overview's KPIs from
 * `ai-admin/stats`, each tile a link to what it counts; the inbox's conversations from the
 * `ai_conversations` view with the URL's filters), and the draft bar from the `ai_bots` row. The
 * sections send the server's I/O: a capability's check or approval saved as a CRUD update of
 * the whole draft with the row's `expectedUpdatedAt` (the row created on the first save; a stale
 * draft shows the CRUD's conflict message), persona labels, a conversation's transcript from its
 * `ai_turns` rows with its cards from the app's capabilities (`useBotCapabilityList`) and its
 * approvals read by `contextId` from the `ai_tasks` CRUD, a version listed by date and note
 * (never its author's id), a guided entry's buttons saved as an `ai_faq_entries` CRUD update of
 * `actions` only with `expectedUpdatedAt`. A capability shows where it is offered (`offeredOn`)
 * and is a button target only when offered as one. An unanswered question's row offers « Hide » (eye-off,
 * with its wording) first, then « + Lesson », « Replies » and « Buttons »; « Hide » (or a lesson saved
 * from the row) calls `ai-admin/unansweredHandled` and the row leaves the list once the period is
 * read again.
 *
 * Stubs: `@donotdev/core` keeps the real TanStack hooks (`useQuery`, `useMutation`,
 * `useQueryClient`), its `getProvider('callable')` records each `{ name, args }` and answers each
 * `ai-admin` operation; `@donotdev/crud` reads and writes an in-memory store through the same
 * query client (reads recorded per collection, writes per `add` / `bulk`); `@donotdev/ai/entities`
 * gives each entity its collection.
 */

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import type { ReactElement, ReactNode } from 'react';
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
  writes: [] as { collection: string; op: 'add' | 'bulk'; payload: unknown }[],
  /** The failure every bulk update meets (null: written). */
  bulkFailure: null as Record<string, unknown> | null,
  /** Each write's new `updatedAt`. */
  stamp: 0,
  /** The query client of the test's render. */
  client: null as import('@tanstack/react-query').QueryClient | null,
  /** The last `ChatTranscript` props. */
  transcript: null as { turns: unknown[]; cardOf: (name: string) => unknown } | null,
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
  const types = await vi.importActual<Record<string, unknown>>('@donotdev/types');
  const { useMutation, useQuery, useQueryClient } = await import('@tanstack/react-query');
  const callable = {
    call: async (name: string, body: { arguments: Record<string, unknown> }) => {
      state.calls.push({ name, args: body.arguments });
      const operation = name.slice(name.lastIndexOf('/') + 1);
      if (!(operation in state.answers)) throw new Error(`unexpected call ${name}`);
      return { resultType: 'complete', structuredContent: state.answers[operation] };
    },
  };
  return {
    useTranslation: () => ({
      t: (key: string, options?: { count?: number }) => (options?.count !== undefined ? `${key}:${options.count}` : key),
      language: 'en',
    }),
    useBreakpoint: () => false,
    formatDate: (date: string | null) => date ?? '',
    // the app's languages (`i18n.only`): the console lists only these
    getLanguageRouting: () => ({ languages: state.appLanguages, defaultLanguage: state.appLanguages[0] }),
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
    CHAT_RATINGS: types.CHAT_RATINGS,
    DEFAULT_BOT_SETTINGS: types.DEFAULT_BOT_SETTINGS,
    FAQ_CAPABILITY: types.FAQ_CAPABILITY,
  };
});

vi.mock('@donotdev/crud', async () => {
  const { useQuery } = await import('@tanstack/react-query');
  const EMPTY: Row[] = [];
  const order = (a: unknown, b: unknown) =>
    typeof a === 'number' && typeof b === 'number' ? a - b : String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0;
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
        return typeof cell === 'string' && typeof value === 'string' && cell.toLowerCase().includes(value.toLowerCase());
      default:
        throw new Error(`unexpected operator ${operator}`);
    }
  };
  const select = (collection: string, options: Query = {}) => {
    const rows = (state.rows[collection] ?? []).filter((row) => (options.where ?? []).every((clause) => holds(row, clause)));
    return options.limit === undefined ? rows : rows.slice(0, options.limit);
  };
  /** Optional columns a created row reads back as null (not written). */
  const NULL_COLUMNS: Record<string, Row> = { ai_bots: { published: null, publishedAt: null } };
  const invalidate = (collection: string) => state.client!.invalidateQueries({ queryKey: ['crud', collection] });
  const stamp = () => {
    state.stamp += 1;
    return new Date(Date.UTC(2026, 11, 14, 0, 0, state.stamp)).toISOString();
  };

  return {
    useCrudList: (entity: { collection: string }, options: { queryOptions?: Query; enabled?: boolean } = {}) => {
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
          state.reads.push({ collection: entity.collection, queryOptions: { id } });
          return (state.rows[entity.collection] ?? []).find((row) => row.id === id) ?? null;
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
    // every row in the browser (`'auto'` under its limit, or `'client'`)
    useReport: (view: string, options: { queryOptions?: Query; enabled?: boolean; pagination?: string }) => {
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
        bulk: async ({ updates = [] }: { updates?: { id: string; patch: Row; expectedUpdatedAt?: string }[] }) => {
          state.writes.push({ collection, op: 'bulk', payload: { updates } });
          const failure = state.bulkFailure;
          if (failure) {
            return {
              insertedIds: [],
              updatedIds: [],
              deletedIds: [],
              failed: updates.map((update) => ({ op: 'update', id: update.id, ...failure })),
            };
          }
          state.rows[collection] = (state.rows[collection] ?? []).map((row) => {
            const update = updates.find((candidate) => candidate.id === row.id);
            return update ? { ...row, ...update.patch, updatedAt: stamp() } : row;
          });
          await invalidate(collection);
          return { insertedIds: [], updatedIds: updates.map((update) => update.id), deletedIds: [], failed: [] };
        },
      };
    },
    useCrudPageSize: () => ({ pageSize: 25, setPageSize: () => {} }),
    getCrudService: () => ({ invalidateCollection: invalidate, supportsContains: () => state.supportsContains }),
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
  ChatTranscript: (p: { turns: unknown[]; cardOf: (name: string) => unknown }) => {
    state.transcript = p;
    return null;
  },
}));

vi.mock('@donotdev/components', () => {
  // each text prop in its own element: found by its own text
  const part = (node: ReactNode) => (node === undefined || node === null ? null : createElement('span', null, node));
  const box = (p: { title?: ReactNode; label?: ReactNode; description?: ReactNode; children?: ReactNode }) =>
    createElement('div', null, part(p.title), part(p.label), part(p.description), p.children ?? null);
  const NavigationMenu = (p: { items: { label: string; path: string; active?: boolean }[] }) =>
    createElement('nav', null, ...p.items.map((item) =>
      createElement('a', { key: item.label, href: item.path }, `${item.label}${item.active ? ':active' : ''}`)));
  // its toolbar, then rows as their columns render them
  const DataTable = (p: {
    data: Record<string, unknown>[];
    columns: { key: string; dataIndex?: string; render?: (value: unknown, row: unknown) => ReactNode }[];
    toolbarStart?: ReactNode;
  }) =>
    createElement('div', null, p.toolbarStart ?? null, ...p.data.flatMap((row, i) =>
      p.columns.map((col) => {
        const value = col.dataIndex ? row[col.dataIndex] : undefined;
        return createElement('div', { key: `${i}:${col.key}` }, col.render ? col.render(value, row) : String(value ?? ''));
      })));
  // a loading button is not pressable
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
      { onClick: p.onClick, disabled: p.disabled || p.loading, title: p.tooltip, 'aria-label': p['aria-label'] },
      p.children ?? null
    );
  // a tile with its link: the title, then where it leads
  const Card = (p: { title?: ReactNode; href?: string; children?: ReactNode }) =>
    createElement('div', { 'data-href': p.href }, p.title ?? null, p.children ?? null);
  // its items, as the real List renders them
  const List = (p: { items?: ReactNode[] }) => createElement('div', null, ...(p.items ?? []));
  // the search field as a native one (typed into); every other field as its label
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
          onChange: (event: { currentTarget: { value: string } }) => p.onChange?.(event),
        })
      : box(p);
  const Select = (p: { label?: ReactNode; options: { value: string; label: string }[] }) => {
    state.selectOptions.push(p.options);
    return box(p);
  };
  const Spinner = (p: { overlay?: boolean }) =>
    createElement('div', { 'data-testid': 'spinner', 'data-overlay': p.overlay ? 'true' : 'false' });
  // its content always mounted (the real one hides it when closed): `data-open` says which state it starts in
  const Collapsible = (p: { trigger?: ReactNode; defaultOpen?: boolean; open?: boolean; children?: ReactNode }) =>
    createElement(
      'div',
      { 'data-testid': 'collapsible', 'data-open': String(Boolean(p.open ?? p.defaultOpen)) },
      p.trigger ?? null,
      p.children ?? null
    );
  // every node, each with its icon's name
  type OutlineNode = { id: string; label: ReactNode; icon?: { displayName?: string }; children?: OutlineNode[] };
  const outline = (nodes: OutlineNode[]): ReactNode =>
    createElement(
      'ul',
      null,
      ...nodes.map((node) =>
        createElement(
          'li',
          { key: node.id, 'data-node': node.id, 'data-icon': node.icon?.displayName },
          node.label,
          node.children ? outline(node.children) : null
        )
      )
    );
  const TreeView = (p: { nodes: OutlineNode[] }) => outline(p.nodes);
  // each item's label and value (a capability's detail panel holds its kind badges)
  const DescriptionList = (p: { items: { label: ReactNode; value: ReactNode }[] }) =>
    createElement('dl', null, ...p.items.map((item, i) => createElement('div', { key: i }, part(item.label), part(item.value))));
  const names = [
    'ActionButton', 'Alert', 'Badge', 'Checkbox', 'Dialog', 'Grid', 'GridArea',
    'JsonViewer', 'Label', 'Section', 'Separator', 'Sheet', 'Skeleton', 'Stack',
    'Text', 'Textarea', 'ToggleGroup',
  ];
  return {
    ...Object.fromEntries(names.map((name) => [name, box])),
    Button, Card, Collapsible, DataTable, DescriptionList, Input, List, NavigationMenu, Select, Spinner, TreeView,
  };
});

// the safe CRUD hooks are the real ones when crud is installed
vi.mock('@donotdev/ui', async () => {
  const crud = await import('@donotdev/crud');
  return {
    useCrudSafe: crud.useCrud,
    useCrudListSafe: crud.useCrudList,
    useCrudDocSafe: crud.useCrudDoc,
    CrudLoadError: (p: { entity: string; error: Error | null }) =>
      createElement('div', { role: 'alert' }, `${p.entity}: ${p.error?.message ?? ''}`),
    // a form's submit: its button saves
    EntityFormRenderer: (p: { entity: { collection: string }; defaultValues?: unknown; onSaved?: () => void }) => {
      state.forms.push({ collection: p.entity.collection, defaultValues: p.defaultValues });
      return createElement('button', { onClick: () => p.onSaved?.() }, `form:${p.entity.collection}`);
    },
    EntityList: (p: { entity: { collection: string }; queryOptions?: unknown }) => {
      state.lists.push({ collection: p.entity.collection, queryOptions: p.queryOptions });
      return null;
    },
    Link: (p: { children?: ReactNode }) => createElement('a', null, p.children),
    useAuthSafe: () => ({
      items: state.users,
      byId: (id: string) => state.users.find((user) => user.id === id),
      status: state.usersStatus,
      error: state.usersError,
      reload: async () => {},
    }),
    useLocation: () => ({ pathname: '/assistant' }),
    useNavigate: () => () => {},
    useSearchParams: () => new URLSearchParams(state.search),
  };
});

const BOT = 'shop';
const CONTEXT = '11111111-1111-4111-8111-111111111111';
const OTHER_CONTEXT = '33333333-3333-4333-8333-333333333333';
const PUBLISHED_AT = '2026-12-10T10:00:00.000Z';
/** The `ai_bots` row's version, as read. */
const ROW_VERSION = '2026-12-12T09:00:00.000Z';
/** Far after the tests run: a request still waiting. */
const LATER = '2099-01-01T00:00:00.000Z';

const COUNTS = { conversations: 10, calls: 20, routes: 5, errors: 1, ratingsUp: 3, ratingsDown: 1 };

/** `stats` over the default period. */
const stats = (over: Record<string, unknown> = {}) => ({
  since: '2026-11-14T00:00:00.000Z',
  until: '2026-12-14T00:00:00.000Z',
  ...COUNTS,
  openReports: 2,
  previous: { since: '2026-10-15T00:00:00.000Z', until: '2026-11-14T00:00:00.000Z', ...COUNTS, conversations: 8 },
  capabilities: [],
  outcomes: [],
  unanswered: [],
  ...over,
});

/** An unanswered question of the period. */
const unanswered = (text: string) => ({ text, count: 2, lastAt: '2026-12-11T00:17:00.000Z', contextId: CONTEXT, language: 'fr' });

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
  offeredOn: ['chat', 'button', 'api', 'mcp'],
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

/** The draft of the `ai_bots` row: a text, `faq` off, `refund` manual. */
const DRAFT = { disabled: ['faq'], approval: { refund: 'manual' }, texts: { fr: { a: 'A' } }, retentionDays: null };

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
  unansweredHandled: { handled: 1 },
});

/** The CRUD store, fresh for each test. */
const rows = (): Record<string, Row[]> => ({
  ai_bots: [
    {
      id: 'bot-row',
      bot: BOT,
      draft: DRAFT,
      published: { disabled: [], approval: {}, texts: {}, retentionDays: null },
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
      settings: { disabled: [], approval: { refund: 'manual' }, texts: {}, retentionDays: null },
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
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  state.client = client;
  return render(createElement(QueryClientProvider, { client }, element));
}

/** The `ai-admin` calls of one operation. */
const callsOf = (operation: string) => state.calls.filter((call) => call.name === `ai-admin/${operation}`);

/** The CRUD writes on one collection. */
const writesOf = (collection: string) => state.writes.filter((write) => write.collection === collection);

beforeEach(() => {
  state.search = '';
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

describe('ChatbotConsoleTemplate', () => {
  it('shows one overlay spinner until the settings and the capabilities are in, then the whole console', async () => {
    const { ChatbotConsoleTemplate } = await import('../chatbot');
    show(createElement(ChatbotConsoleTemplate, { bot: BOT }));
    expect(screen.getByTestId('spinner').getAttribute('data-overlay')).toBe('true');
    expect(screen.queryAllByRole('link')).toHaveLength(0);
    expect(await screen.findByText('chatbotAdmin.console.overview.kpis.conversations')).toBeTruthy();
    expect(screen.queryByTestId('spinner')).toBeNull();
    expect(screen.getAllByRole('link').length).toBeGreaterThan(0);
  });

  it('renders nothing without CRUD: no spinner that never ends, no save that writes nothing', async () => {
    state.crudStatus = 'degraded';
    const { ChatbotConsoleTemplate } = await import('../chatbot');
    const { container } = show(createElement(ChatbotConsoleTemplate, { bot: BOT }));
    expect(container.textContent).toBe('');
    expect(screen.queryByTestId('spinner')).toBeNull();
  });

  it('shows every section but Test, in order, and opens the URL one', async () => {
    state.search = 'section=inbox';
    const { ChatbotConsoleTemplate } = await import('../chatbot');
    show(createElement(ChatbotConsoleTemplate, { bot: BOT }));
    expect(await screen.findByText('chatbotAdmin.console.descriptions.inbox')).toBeTruthy();
    expect(screen.getAllByRole('link').map((link) => link.textContent)).toEqual([
      'chatbotAdmin.console.sections.overview',
      'chatbotAdmin.console.sections.inbox:active',
      'chatbotAdmin.console.sections.script',
      'chatbotAdmin.console.sections.texts',
      'chatbotAdmin.console.sections.capabilities',
      'chatbotAdmin.console.sections.history',
    ]);
    // the bot's conversations, newest first, paged as EntityList (`'auto'`)
    expect(state.reports).toContainEqual({
      view: 'ai_conversations',
      queryOptions: {
        where: [{ field: 'bot', operator: '==', value: BOT }],
        orderBy: [{ field: 'lastAt', direction: 'desc' }],
      },
      pagination: 'auto',
    });
    // the console's capabilities: every page, over one day
    expect(callsOf('botCapabilities').length).toBeGreaterThan(0);
    for (const call of callsOf('botCapabilities')) expect(call.args).toEqual({ days: 1, limit: 100 });
  });

  it("with a tenant app's entities, calls that tenant's admin function and shares no read with another tenant", async () => {
    const { ChatbotConsoleTemplate } = await import('../chatbot');
    const { aiConsoleEntities } = await import('@donotdev/ai/entities');
    const entities = {
      ...aiConsoleEntities,
      aiBotEntity: { ...aiConsoleEntities.aiBotEntity, scope: { field: 'bot', provider: 'tenant' } },
    };
    const view = show(createElement(ChatbotConsoleTemplate, { bot: BOT, entities }));
    await screen.findByText('chatbotAdmin.console.overview.kpis.conversations');
    expect(state.calls.length).toBeGreaterThan(0);
    for (const { name } of state.calls) expect(name.startsWith(`ai-admin/${BOT}/`), name).toBe(true);
    const keys = state.client!.getQueryCache().getAll().map((query) => query.queryKey).filter(([first]) => first === 'ai-admin');
    expect(keys.length).toBeGreaterThan(0);
    for (const key of keys) expect(key[1]).toBe(`ai-admin/${BOT}`);
    view.unmount();
  });

  it('shows Test to a tester, before the history', async () => {
    (state.answers.botCapabilities as { canTest: boolean }).canTest = true;
    const { ChatbotConsoleTemplate } = await import('../chatbot');
    show(createElement(ChatbotConsoleTemplate, { bot: BOT }));
    await screen.findByText('chatbotAdmin.console.sections.overview:active');
    expect(screen.getAllByRole('link').map((link) => link.textContent)).toEqual([
      'chatbotAdmin.console.sections.overview:active',
      'chatbotAdmin.console.sections.inbox',
      'chatbotAdmin.console.sections.script',
      'chatbotAdmin.console.sections.texts',
      'chatbotAdmin.console.sections.capabilities',
      'chatbotAdmin.console.sections.test',
      'chatbotAdmin.console.sections.history',
    ]);
  });

  it('opens the first section when the URL names one it does not show', async () => {
    state.search = 'section=test';
    const { ChatbotConsoleTemplate } = await import('../chatbot');
    show(createElement(ChatbotConsoleTemplate, { bot: BOT }));
    expect(await screen.findByText('chatbotAdmin.console.sections.overview:active')).toBeTruthy();
    expect(await screen.findByText('chatbotAdmin.console.overview.kpis.conversations')).toBeTruthy();
    expect(callsOf('stats')).toEqual([{ name: 'ai-admin/stats', args: { days: 30 } }]);
  });

  it('says no section is available when none it asks for is shown', async () => {
    const { ChatbotConsoleTemplate } = await import('../chatbot');
    show(createElement(ChatbotConsoleTemplate, { bot: BOT, sections: ['test'] }));
    expect(await screen.findByText('chatbotAdmin.console.empty')).toBeTruthy();
    expect(screen.queryAllByRole('link')).toHaveLength(0);
  });

  it('makes each KPI tile a link to what it counts, with the period', async () => {
    const { ChatbotConsoleTemplate } = await import('../chatbot');
    const { container } = show(createElement(ChatbotConsoleTemplate, { bot: BOT }));
    await screen.findByText('chatbotAdmin.console.overview.kpis.conversations');
    const hrefOf = (key: string) => {
      const tile = [...container.querySelectorAll('[data-href]')].find((el) =>
        el.textContent?.startsWith(`chatbotAdmin.console.overview.kpis.${key}`)
      );
      return new URL(tile?.getAttribute('data-href') ?? '', 'http://x');
    };
    const conversations = hrefOf('conversations');
    expect(conversations.searchParams.get('section')).toBe('inbox');
    expect(conversations.searchParams.get('from')).toBe('2026-11-14');
    expect(hrefOf('downRate').searchParams.get('rating')).toBe('down');
    expect(hrefOf('openReports').searchParams.get('reported')).toBe('yes');
    expect(hrefOf('errors').searchParams.get('section')).toBe('capabilities');
  });

  it('reads the inbox with the filters the URL carries, each a where clause on the view', async () => {
    state.search = 'section=inbox&from=2026-11-14&until=2026-12-14&rating=down&capability=refund&outcome=offtopic&reported=yes';
    const { ChatbotConsoleTemplate } = await import('../chatbot');
    show(createElement(ChatbotConsoleTemplate, { bot: BOT }));
    await vi.waitFor(() =>
      expect(state.reports).toContainEqual({
        view: 'ai_conversations',
        queryOptions: {
          where: [
            { field: 'bot', operator: '==', value: BOT },
            { field: 'lastAt', operator: '>=', value: new Date(2026, 10, 14).toISOString() },
            { field: 'lastAt', operator: '<=', value: new Date(2026, 11, 14, 23, 59, 59, 999).toISOString() },
            { field: 'ratingsDown', operator: '>', value: 0 },
            { field: 'capabilities', operator: 'array-contains', value: 'refund' },
            { field: 'outcomes', operator: 'array-contains', value: 'offtopic' },
            { field: 'reports', operator: '>', value: 0 },
          ],
          orderBy: [{ field: 'lastAt', direction: 'desc' }],
        },
        pagination: 'auto',
      })
    );
  });

  it('searches the conversations\' texts in the one view read (`texts` contains), only where the adapter runs it', async () => {
    state.search = 'section=inbox';
    state.rows.ai_conversations = [
      { contextId: CONTEXT, bot: BOT, createdById: null, lastAt: '2026-12-11T00:17:01.000Z', turns: 2, ratingsUp: 0, ratingsDown: 0, reports: 0, texts: 'Where is my REFUND?' },
      { contextId: OTHER_CONTEXT, bot: BOT, createdById: null, lastAt: '2026-12-11T00:18:00.000Z', turns: 1, ratingsUp: 0, ratingsDown: 0, reports: 0, texts: 'hello' },
    ];
    const { ChatbotInboxSection } = await import('../chatbot');
    show(createElement(ChatbotInboxSection, { bot: BOT }));
    const field = await screen.findByLabelText('capability.conversations.input.search.title');
    fireEvent.change(field, { target: { value: ' refund ' } });
    await vi.waitFor(() =>
      expect(state.reports).toContainEqual({
        view: 'ai_conversations',
        queryOptions: {
          where: [
            { field: 'bot', operator: '==', value: BOT },
            { field: 'texts', operator: 'contains', value: 'refund' },
          ],
          orderBy: [{ field: 'lastAt', direction: 'desc' }],
        },
        pagination: 'auto',
      })
    );
    // no turn is read for the search: the view answers it
    expect(state.reads.filter((read) => read.collection === 'ai_turns')).toEqual([]);
  });

  it("shows each conversation's e-mail, « signed in » for an account without one, nothing for a guest", async () => {
    state.search = 'section=inbox';
    state.users = [{ id: 'user-1', email: 'jane@shop.test' }];
    const row = { bot: BOT, turns: 1, ratingsUp: 0, ratingsDown: 0, reports: 0, texts: '' };
    state.rows.ai_conversations = [
      { ...row, contextId: CONTEXT, createdById: 'user-1', lastAt: '2026-12-11T00:17:01.000Z' },
      { ...row, contextId: OTHER_CONTEXT, createdById: null, lastAt: '2026-12-11T00:18:00.000Z' },
      { ...row, contextId: 'c3', createdById: 'user-2', lastAt: '2026-12-11T00:19:00.000Z' },
      { ...row, contextId: 'c4', createdById: 'user-1', lastAt: '2026-12-11T00:20:00.000Z' },
    ];
    const { ChatbotInboxSection } = await import('../chatbot');
    show(createElement(ChatbotInboxSection, { bot: BOT }));
    expect(await screen.findAllByText('jane@shop.test')).toHaveLength(2);
    expect(screen.getAllByText('chatbotAdmin.console.inbox.signedIn')).toHaveLength(1);
  });

  it('keeps the conversations and says so when the accounts cannot be read', async () => {
    state.search = 'section=inbox';
    state.usersStatus = 'error';
    state.usersError = new Error('refused');
    state.rows.ai_conversations = [
      { contextId: CONTEXT, bot: BOT, createdById: 'user-1', lastAt: '2026-12-11T00:17:01.000Z', turns: 1, ratingsUp: 0, ratingsDown: 0, reports: 0, texts: '' },
    ];
    const { ChatbotInboxSection } = await import('../chatbot');
    show(createElement(ChatbotInboxSection, { bot: BOT }));
    expect(await screen.findByText('chatbotAdmin.console.inbox.signedIn')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('refused');
  });

  it('shows no error when the app has no account list (no auth, a provider without one)', async () => {
    state.search = 'section=inbox';
    state.usersStatus = 'unavailable';
    state.rows.ai_conversations = [
      { contextId: CONTEXT, bot: BOT, createdById: 'user-1', lastAt: '2026-12-11T00:17:01.000Z', turns: 1, ratingsUp: 0, ratingsDown: 0, reports: 0, texts: '' },
    ];
    const { ChatbotInboxSection } = await import('../chatbot');
    show(createElement(ChatbotInboxSection, { bot: BOT }));
    expect(await screen.findByText('chatbotAdmin.console.inbox.signedIn')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it("heads a conversation opened from the overview with its account's e-mail", async () => {
    state.search = `section=overview&conversation=${CONTEXT}`;
    state.users = [{ id: 'user-1', email: 'jane@shop.test' }];
    state.rows.ai_turns = [
      { id: 't1', bot: BOT, contextId: CONTEXT, createdById: 'user-1', seq: 1, at: '2026-12-11T00:17:00.000Z', text: 'Hi', capability: null, message: null, rating: null },
    ];
    const { ChatbotConsoleTemplate } = await import('../chatbot');
    show(createElement(ChatbotConsoleTemplate, { bot: BOT }));
    expect(await screen.findByText('jane@shop.test')).toBeTruthy();
  });

  it('offers no text search when the CRUD adapter does not run `contains`', async () => {
    state.search = 'section=inbox';
    state.supportsContains = false;
    const { ChatbotInboxSection } = await import('../chatbot');
    show(createElement(ChatbotInboxSection, { bot: BOT }));
    await vi.waitFor(() => expect(state.reports.length).toBeGreaterThan(0));
    expect(screen.queryByLabelText('capability.conversations.input.search.title')).toBeNull();
  });

  it('shows what the draft changes and when it was published', async () => {
    const { ChatbotConsoleTemplate } = await import('../chatbot');
    show(createElement(ChatbotConsoleTemplate, { bot: BOT }));
    expect(await screen.findByText('chatbotAdmin.console.draft.pending')).toBeTruthy();
    expect(
      screen.getByText(
        'chatbotAdmin.console.draft.parts.texts:1 · chatbotAdmin.console.draft.parts.capabilities:1 · chatbotAdmin.console.draft.parts.approval:1'
      )
    ).toBeTruthy();
    expect(screen.getByText('chatbotAdmin.console.draft.publishedAt')).toBeTruthy();
    // the bot's row, read by the CRUD
    expect(state.reads).toContainEqual({
      collection: 'ai_bots',
      queryOptions: { where: [{ field: 'bot', operator: '==', value: BOT }] },
    });
  });

  it('offers an unanswered question « Hide » first (its wording shown), then three short buttons, the full wording as name and tooltip', async () => {
    state.answers.stats = stats({ unanswered: [unanswered('toto')] });
    const { ChatbotConsoleTemplate } = await import('../chatbot');
    show(createElement(ChatbotConsoleTemplate, { bot: BOT }));
    expect(await screen.findByText('toto')).toBeTruthy();
    const hide = screen.getByRole('button', { name: 'chatbotAdmin.console.overview.hide' });
    // the eye-off icon with its wording
    expect(hide.textContent).toBe('chatbotAdmin.console.overview.hide');
    expect(hide.getAttribute('title')).toBe('chatbotAdmin.console.overview.hide');
    expect([...(hide.parentElement?.children ?? [])].map((button) => button.getAttribute('aria-label'))).toEqual([
      'chatbotAdmin.console.overview.hide',
      'chatbotAdmin.console.overview.addLesson',
      'chatbotAdmin.console.overview.editReplies',
      'chatbotAdmin.console.overview.editScope',
    ]);
    for (const [short, full] of [
      ['lessonShort', 'addLesson'],
      ['repliesShort', 'editReplies'],
      ['buttonsShort', 'editScope'],
    ]) {
      const button = screen.getByRole('button', { name: `chatbotAdmin.console.overview.${full}` });
      expect(button.textContent).toBe(`chatbotAdmin.console.overview.${short}`);
      expect(button.getAttribute('title')).toBe(`chatbotAdmin.console.overview.${full}`);
    }
    expect(screen.queryByRole('menuitem')).toBeNull();
  });
});

describe('console sections', () => {
  it('hides an unanswered question: `unansweredHandled`, then the row leaves the list read again', async () => {
    state.answers.stats = stats({ unanswered: [unanswered('toto')] });
    const { ChatbotOverviewSection } = await import('../chatbot');
    show(createElement(ChatbotOverviewSection, { bot: BOT }));
    expect(await screen.findByText('toto')).toBeTruthy();
    // once handled, the period read again no longer lists it
    state.answers.stats = stats();
    screen.getByRole('button', { name: 'chatbotAdmin.console.overview.hide' }).click();
    await vi.waitFor(() =>
      expect(state.calls).toContainEqual({ name: 'ai-admin/unansweredHandled', args: { text: 'toto', language: 'fr' } })
    );
    await vi.waitFor(() => expect(screen.queryByText('toto')).toBeNull());
    expect(callsOf('stats')).toHaveLength(2);
    // the overview stayed on screen while it was read again
    expect(screen.getByText('chatbotAdmin.console.overview.kpis.conversations')).toBeTruthy();
  });

  it('marks an unanswered question handled once a lesson is saved from it', async () => {
    state.answers.stats = stats({ unanswered: [unanswered('toto')] });
    const { ChatbotOverviewSection } = await import('../chatbot');
    show(createElement(ChatbotOverviewSection, { bot: BOT }));
    expect(await screen.findByText('toto')).toBeTruthy();
    screen.getByRole('button', { name: 'chatbotAdmin.console.overview.addLesson' }).click();
    const form = await screen.findByText('form:ai_faq_entries');
    // a FAQ entry of this bot, prefilled with the question in its language
    expect(state.forms.at(-1)?.defaultValues).toEqual({ bot: BOT, language: 'fr', question: 'toto' });
    state.answers.stats = stats();
    form.click();
    await vi.waitFor(() =>
      expect(state.calls).toContainEqual({ name: 'ai-admin/unansweredHandled', args: { text: 'toto', language: 'fr' } })
    );
    await vi.waitFor(() => expect(screen.queryByText('toto')).toBeNull());
  });

  /** `botCapabilities` with a capability kept out of the chat beside `refund`. */
  const withApiCapability = () => {
    (state.answers.botCapabilities as { capabilities: unknown[] }).capabilities = [
      REFUND,
      { ...REFUND, name: 'createParcelLabel', title: 'Parcel label', offeredOn: ['api', 'mcp'] },
    ];
  };

  it('says in its panel where a capability is offered', async () => {
    withApiCapability();
    const { ChatbotCapabilitiesSection } = await import('../chatbot');
    show(createElement(ChatbotCapabilitiesSection, { bot: BOT }));
    // the eye of the second line opens its panel: its badges join those of the list
    (await screen.findAllByRole('button', { name: OPEN }))[1]?.click();
    expect(await screen.findByText('chatbotAdmin.console.capabilities.detail.forWhom')).toBeTruthy();
    expect(screen.getAllByText('chatbotAdmin.console.capabilities.offeredOn.mcp')).toHaveLength(3);
    expect(screen.getAllByText('chatbotAdmin.console.capabilities.offeredOn.button')).toHaveLength(1);
  });

  it('says where each action is offered, its calls bare and its errors below', async () => {
    (state.answers.botCapabilities as { capabilities: unknown[] }).capabilities = [
      { ...REFUND, name: 'cart', title: 'Cart', browser: true, offeredOn: ['chat', 'button'] },
      { ...REFUND, name: 'createParcelLabel', title: 'Parcel label', offeredOn: ['api', 'mcp'] },
      { ...REFUND, name: 'history', title: 'History', offeredOn: ['button'] },
      { ...REFUND, calls: 7, errors: 2 },
    ];
    const { ChatbotCapabilitiesSection } = await import('../chatbot');
    show(createElement(ChatbotCapabilitiesSection, { bot: BOT }));
    await screen.findByText('Cart');
    // cart, history and refund; cart and refund; the label and refund, twice
    expect(screen.getAllByText('chatbotAdmin.console.capabilities.offeredOn.button')).toHaveLength(3);
    expect(screen.getAllByText('chatbotAdmin.console.capabilities.offeredOn.chat')).toHaveLength(2);
    expect(screen.getAllByText('chatbotAdmin.console.capabilities.offeredOn.api')).toHaveLength(2);
    expect(screen.getAllByText('chatbotAdmin.console.capabilities.offeredOn.mcp')).toHaveLength(2);
    expect(screen.getByText('7')).toBeTruthy();
    expect(screen.getByText('chatbotAdmin.console.capabilities.errors:2')).toBeTruthy();
    expect(screen.queryByText(/capabilities\.calls/)).toBeNull();
  });

  it('writes who a line is for as badges, then its conditions in words, no « ? »', async () => {
    (state.answers.botCapabilities as { capabilities: unknown[] }).capabilities = [
      { ...REFUND, audiences: ['pro'], undecided: [], conditions: ['if they ordered before'] },
    ];
    const { ChatbotCapabilitiesSection } = await import('../chatbot');
    show(createElement(ChatbotCapabilitiesSection, { bot: BOT }));
    expect(await screen.findByText('Professional')).toBeTruthy();
    expect(screen.getByText('if they ordered before')).toBeTruthy();
    expect(screen.queryByText(/capabilities\.maybe/)).toBeNull();
  });

  it('lists a table as one line with a check and an eye per verb it allows, then the actions and the conversation', async () => {
    const orders = (verb: string) => ({
      ...REFUND,
      name: `${verb}.orders`,
      title: `${verb} orders`,
      verb,
      table: 'orders',
      tableTitle: 'Orders',
      origin: 'framework',
    });
    (state.answers.botCapabilities as { capabilities: unknown[] }).capabilities = [
      orders('browse'),
      orders('get'),
      REFUND,
      { ...REFUND, name: 'faq', title: 'FAQ', origin: 'framework', approval: { ...REFUND.approval, manual: false } },
    ];
    const { ChatbotCapabilitiesSection } = await import('../chatbot');
    show(createElement(ChatbotCapabilitiesSection, { bot: BOT }));
    expect(await screen.findByText('Orders')).toBeTruthy();
    for (const group of ['tables', 'actions', 'conversation'])
      expect(screen.getByText(`chatbotAdmin.console.capabilities.groups.${group}`)).toBeTruthy();
    // browse and get have a check and an eye, search and update a « — »; the two lines below have one each
    expect(screen.getAllByRole('button', { name: TOGGLE })).toHaveLength(4);
    expect(screen.getAllByRole('button', { name: OPEN })).toHaveLength(4);
    expect(screen.getAllByText('—')).toHaveLength(2);
    // the eye of the table's first verb opens its panel
    expect(screen.queryByText('browse orders')).toBeNull();
    screen.getAllByRole('button', { name: OPEN })[0]?.click();
    expect(await screen.findByText('browse orders')).toBeTruthy();
    // the table's check saves "<verb>.<table>" in the draft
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
    const button = (name: string) => ({ name, arguments: {}, title: null, label: name, entry: null, broken: null });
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
    const { entry } = guided([]);
    const lonely = (language: string) => ({ ...entry, key: 'lonely', language });
    const gone = { name: 'gone', arguments: {}, title: null, label: 'gone', entry: null, broken: 'capability' as const };
    state.answers.botScript = {
      personas: [],
      welcome: [],
      scope: { code: [gone], draft: null, published: null },
      cards: [],
      entries: [lonely('en'), lonely('fr')],
      checks: {
        brokenButtons: [{ at: 'scope.code.0', name: 'gone', entry: null, broken: 'capability' }],
        unknownWelcome: [],
      },
    };
    const { ChatbotScriptSection } = await import('../chatbot');
    const { container } = show(createElement(ChatbotScriptSection, { bot: BOT }));
    // one problem, the list closed until it is opened
    expect(await screen.findByText('chatbotAdmin.console.script.checks.count:1')).toBeTruthy();
    expect(screen.getByTestId('collapsible').getAttribute('data-open')).toBe('false');
    expect(screen.getAllByText('chatbotAdmin.console.script.checks.broken.capability')).toHaveLength(1);
    // the broken step's owner carries the warning; the entry no button reaches keeps its own icon
    const icon = (id: string) => container.querySelector(`[data-node="${id}"]`)?.getAttribute('data-icon');
    expect(icon('scope')).toBe('TriangleAlert');
    expect(icon('entries/e:lonely')).not.toBe('TriangleAlert');
    expect(icon('entries')).not.toBe('TriangleAlert');
  });

  it('shows the script only in the languages the app shows: outline, checks and guided entries (the others stay behind the scenes)', async () => {
    state.appLanguages = ['fr'];
    const { entry } = guided([]);
    const guidedIn = (key: string, language: string) => ({ ...entry, key, language });
    state.answers.botScript = {
      personas: [],
      welcome: [],
      scope: { code: [], draft: null, published: null },
      cards: [],
      entries: [guidedIn('lonely', 'en'), guidedIn('lonely', 'fr'), guidedIn('english', 'en')],
      checks: { brokenButtons: [], unknownWelcome: [] },
    };
    const { ChatbotScriptSection } = await import('../chatbot');
    const { container } = show(createElement(ChatbotScriptSection, { bot: BOT }));
    expect(await screen.findByText('chatbotAdmin.console.script.checks.clean')).toBeTruthy();
    // the outline does not show the entry in a hidden language
    expect(container.querySelector('[data-node="entries/e:lonely"]')).not.toBeNull();
    expect(container.querySelector('[data-node="entries/e:english"]')).toBeNull();
    expect(state.lists).toContainEqual({
      collection: 'ai_faq_entries',
      queryOptions: {
        where: [
          { field: 'bot', operator: '==', value: BOT },
          { field: 'language', operator: 'in', value: ['fr'] },
        ],
      },
    });
  });

  it('offers the texts only in the languages the app shows: one language, no picker', async () => {
    const value = (language: string) => ({ language, default: `${language} text`, draft: null, published: null });
    state.answers.botTexts = {
      texts: [{ key: 'greeting', capability: null, code: null, orphan: false, overridden: false, values: [value('en'), value('fr')] }],
      hasMore: false,
      lastVisible: null,
    };
    const languagePicker = () => state.selectOptions.filter((options) => options.some((option) => option.value === 'fr'));
    const { ChatbotTextsSection } = await import('../chatbot');

    state.appLanguages = ['en', 'fr'];
    const both = show(createElement(ChatbotTextsSection, { bot: BOT }));
    expect(await screen.findByText('greeting')).toBeTruthy();
    expect(languagePicker().at(-1)).toEqual([
      { value: 'en', label: 'EN' },
      { value: 'fr', label: 'FR' },
    ]);
    both.unmount();

    state.appLanguages = ['fr'];
    state.selectOptions = [];
    show(createElement(ChatbotTextsSection, { bot: BOT }));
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
      createElement(BotConsoleProvider, { bot: BOT }, createElement(ScriptButtons, { owner: { kind: 'entry', entry }, script }))
    );
    await vi.waitFor(() => expect(state.selectOptions.at(-1)?.map((o) => o.value)).toContain('c:refund'));
    expect(state.selectOptions.at(-1)?.map((o) => o.value)).not.toContain('c:createParcelLabel');
  });

  it('saves a capability check and approval as CRUD updates of the whole draft, each on the row read', async () => {
    const { ChatbotCapabilitiesSection } = await import('../chatbot');
    show(createElement(ChatbotCapabilitiesSection, { bot: BOT }));
    // personas by their label; the mode and its source are in the panel the eye opens
    expect(await screen.findByText('Professional')).toBeTruthy();
    screen.getByRole('button', { name: OPEN }).click();
    expect(await screen.findByText('chatbotAdmin.console.capabilities.approvalSource.editor')).toBeTruthy();
    expect(callsOf('botCapabilities')).toContainEqual({ name: 'ai-admin/botCapabilities', args: { days: 30, limit: 100 } });

    // the settings row is in (the draft bar shows it): the check can save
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

    const useCode = () => screen.getByText('chatbotAdmin.console.capabilities.useCode') as HTMLButtonElement;
    // the save done, the capabilities read again, the button enabled again
    await vi.waitFor(() => expect(callsOf('botCapabilities').length).toBeGreaterThan(1));
    await vi.waitFor(() => expect(useCode().disabled).toBe(false));
    const saved = state.rows.ai_bots?.[0]?.updatedAt;
    expect(saved).not.toBe(ROW_VERSION);
    useCode().click();
    // the second edit keeps the first, on the row as saved
    await vi.waitFor(() => expect(writesOf('ai_bots')).toHaveLength(2));
    expect(writesOf('ai_bots')[1]?.payload).toEqual({
      updates: [
        {
          id: 'bot-row',
          patch: { draft: { ...DRAFT, disabled: ['faq', 'refund'], approval: {} } },
          expectedUpdatedAt: saved,
        },
      ],
    });
  });

  it('creates the settings row on the first save', async () => {
    state.rows.ai_bots = [];
    const { ChatbotCapabilitiesSection } = await import('../chatbot');
    show(createElement(ChatbotCapabilitiesSection, { bot: BOT }));
    await screen.findByText('Professional');
    await screen.findByText('chatbotAdmin.console.draft.pending');
    screen.getByRole('button', { name: TOGGLE }).click();
    await vi.waitFor(() =>
      expect(writesOf('ai_bots')).toEqual([
        {
          collection: 'ai_bots',
          op: 'add',
          payload: { bot: BOT, draft: { disabled: ['refund'], approval: {}, texts: {}, retentionDays: null } },
        },
      ])
    );
  });

  it('shows the conflict and reads the draft again when it changed since it was read', async () => {
    state.bulkFailure = { error: 'conflict', code: 'conflict', i18nKey: 'crud:form.conflict' };
    const { ChatbotCapabilitiesSection } = await import('../chatbot');
    show(createElement(ChatbotCapabilitiesSection, { bot: BOT }));
    await screen.findByText('Professional');
    await screen.findByText('chatbotAdmin.console.draft.pending');
    const settingsReads = () => state.reads.filter((read) => read.collection === 'ai_bots').length;
    const before = settingsReads();
    screen.getByRole('button', { name: TOGGLE }).click();
    expect(await screen.findByText('crud:form.conflict')).toBeTruthy();
    expect(settingsReads()).toBeGreaterThan(before);
    expect(screen.getByText('chatbotAdmin.console.saveRefused')).toBeTruthy();
  });

  it('saves a guided entry\'s buttons as a CRUD update of its `actions` only, on the row read', async () => {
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
      createElement(BotConsoleProvider, { bot: BOT }, createElement(ScriptButtons, { owner: { kind: 'entry', entry }, script }))
    );
    screen.getAllByLabelText('chatbotAdmin.console.script.remove')[1]!.click();
    const save = () => screen.getByText('chatbotAdmin.console.script.save') as HTMLButtonElement;
    // the entry's row is read before the list can be saved on it
    await vi.waitFor(() => expect(save().disabled).toBe(false));
    save().click();
    await vi.waitFor(() =>
      expect(writesOf('ai_faq_entries')).toEqual([
        {
          collection: 'ai_faq_entries',
          op: 'bulk',
          payload: {
            updates: [{ id: 'faq-hours', patch: { actions: [{ name: 'orders' }] }, expectedUpdatedAt: '2026-12-01T08:00:00.000Z' }],
          },
        },
      ])
    );
    // the entry read by its bot, language and key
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

  it('draws a conversation from its turns with the app\'s capabilities, and reads its approvals by context', async () => {
    state.search = `section=inbox&conversation=${CONTEXT}`;
    state.rows.ai_turns = [
      { id: 't1', bot: BOT, contextId: CONTEXT, seq: 1, at: '2026-12-11T00:17:00.000Z', text: 'Refund please', capability: null, message: null, rating: null },
      { id: 't2', bot: BOT, contextId: CONTEXT, seq: 2, at: '2026-12-11T00:17:01.000Z', text: null, capability: 'refund', message: null, rating: 'up' },
      { id: 't3', bot: BOT, contextId: OTHER_CONTEXT, seq: 1, at: '2026-12-11T00:18:00.000Z', text: 'Other', capability: null, message: null, rating: null },
    ];
    state.rows.ai_tasks = [
      { id: 'task-1', bot: BOT, contextId: CONTEXT, capability: 'refund', taskStatus: 'working', expiresAt: LATER, createdAt: '2026-12-11T00:17:02.000Z', input: {} },
    ];
    const { ChatbotInboxSection } = await import('../chatbot');
    show(createElement(ChatbotInboxSection, { bot: BOT }));
    await vi.waitFor(() => expect(state.transcript).not.toBeNull());
    expect(state.transcript?.turns).toEqual([
      { seq: 1, at: '2026-12-11T00:17:00.000Z', text: 'Refund please', capability: null, message: null, rating: null },
      { seq: 2, at: '2026-12-11T00:17:01.000Z', text: null, capability: 'refund', message: null, rating: 'up' },
    ]);
    // the cards of the app's capabilities, as the admin reads them
    expect(state.transcript?.cardOf('refund')).toEqual({ title: 'Refund', annotations: { readOnlyHint: false } });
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
    const taskReads = state.reads.filter((read) => read.collection === 'ai_tasks');
    expect(
      taskReads.some((read) =>
        (read.queryOptions as Query).where?.some(
          (clause) => clause.field === 'contextId' && clause.operator === '==' && clause.value === CONTEXT
        )
      )
    ).toBe(true);
    // its request waiting, in the conversation
    expect(await screen.findByText('capability.approvals.title')).toBeTruthy();
  });

  it("alone, links a KPI to the app's page of its section with the section's parameters, and nothing where the app gave no page", async () => {
    const { ChatbotOverviewSection } = await import('../chatbot');
    const { container } = show(
      createElement(ChatbotOverviewSection, { bot: BOT, paths: { inbox: '/clients/c1/inbox' } })
    );
    await screen.findByText('chatbotAdmin.console.overview.kpis.conversations');
    const hrefOf = (key: string) =>
      [...container.querySelectorAll('[data-href]')]
        .find((el) => el.textContent?.startsWith(`chatbotAdmin.console.overview.kpis.${key}`))
        ?.getAttribute('data-href');
    const conversations = new URL(hrefOf('conversations') ?? '', 'http://x');
    expect(conversations.pathname).toBe('/clients/c1/inbox');
    expect(conversations.searchParams.get('section')).toBeNull();
    expect(conversations.searchParams.get('from')).toBe('2026-11-14');
    expect(hrefOf('errors')).toBeUndefined();
  });

  it('shows one report alone, outside the console: its text and items, read by its id', async () => {
    state.rows.ai_reports = [
      { id: 'r1', bot: BOT, kind: 'problem', reportStatus: 'open', text: 'Two jars broken', purchase: 'o1', purchaseTitle: 'CMD-1', items: 'Balm × 1\nSerum × 2', createdAt: '2026-12-11T00:17:00.000Z' },
      { id: 'r2', bot: BOT, kind: 'problem', reportStatus: 'open', text: 'Another', purchase: 'o2' },
    ];
    const { ChatbotReport } = await import('../chatbot');
    show(createElement(ChatbotReport, { reportId: 'r1' }));
    expect(await screen.findByText('Two jars broken')).toBeTruthy();
    expect(screen.getByText('Balm × 1, Serum × 2')).toBeTruthy();
    expect(screen.queryByText('Another')).toBeNull();
  });

  it('lists a version by its date and note, never the author\'s account id', async () => {
    const { ChatbotHistorySection } = await import('../chatbot');
    show(createElement(ChatbotHistorySection, { bot: BOT }));
    expect(await screen.findByText('Refunds need approval')).toBeTruthy();
    expect(screen.getByText(PUBLISHED_AT)).toBeTruthy();
    expect(screen.queryByText('uid-123')).toBeNull();
  });
});
