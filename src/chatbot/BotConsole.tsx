'use client';

/**
 * @fileoverview The bot console's shared state: the bot's settings row, the admin function, the capabilities
 * @description The console is an admin app on the framework's data layer, never a client of its
 * own:
 * - the `ai_*` rows through their generated CRUD (`@donotdev/ai/entities`): the bot's settings
 *   row (`ai_bots`) is read here once for every section: its `draft`, edited, then
 *   published. An edit is merged into the whole draft ({@link applyDraftEdits}) and saved as a CRUD
 *   update with the row's `updatedAt` (the CRUD's stale-write check: saving over somebody's newer
 *   edit is refused, the current one shown); the CRUD checks it whole (`BotSettingsSchema`). Who
 *   may change the wording only (a tenant's admin) has no right on the row: the admin function
 *   merges and publishes their texts (`botTextsSave`, `botTextsPublish`);
 * - what is not a row (publish, restore, approve / refuse, report reply, stats, texts, script,
 *   capabilities) through the admin function (`AI_ADMIN_FUNCTION`, `POST ai-admin/<operation>`)
 *   with the app's callable provider (`getProvider('callable')`, as the app's other admin
 *   functions), read with {@link useAIAdmin} (`useQuery`, key `['ai-admin', operation, ...]`) and
 *   written with {@link useAIAdminWrite} (`useMutation`, `retry: false`, one idempotency key per
 *   press), which then invalidates the admin function's reads and the CRUD collections it changed.
 * What the caller may do is read on the entities (`callerMay`), for the UX only:
 * the server decides.
 * One provider for the page (`ChatbotConsoleTemplate`).
 *
 * @version 0.2.0
 * @since 0.5.0
 * @author AMBROISE PARK Consulting
 */

import { createContext, useContext } from 'react';
import type { ReactNode } from 'react';
import * as v from 'valibot';

import { Alert } from '@donotdev/components';
import {
  AI_ADMIN_FUNCTION,
  AI_ROUTE,
  BotSettingsSchema,
  DEFAULT_BOT_SETTINGS,
  generateUUID,
  getProvider,
  membershipEntity,
  useMutation,
  useQuery,
  useQueryClient,
  useTranslation,
} from '@donotdev/core';
import type {
  AIAdminCall,
  AIAdminOperationName,
  BotCapabilitiesPage,
  BotCapabilityRow,
  BotDraftEdits,
  BotSettings,
  CapabilityIssue,
  CapabilityResult,
  PersonaLabel,
  BotTextsSaveInput,
  PublishResult,
  SavedResult,
} from '@donotdev/core';
import { useCaller, useCrudListSafe, useCrudSafe } from '@donotdev/ui';

import { aiConsoleEntities, aiConversationView } from './aiImports';
import type { AIConsoleEntities } from './aiImports';
import { applyDraftEdits } from './consoleModel';
import { callerMay, getCrudService } from '../crud/crudImports';

/** A write the server refused (an `isError` result, a stale edit): its issues, each with its path. */
export class ConsoleRefusal extends Error {
  /** The server's issues. */
  readonly issues: readonly CapabilityIssue[];

  constructor(issues: readonly CapabilityIssue[]) {
    super(issues.map((issue) => issue.message).join('\n'));
    this.name = 'ConsoleRefusal';
    this.issues = issues;
  }
}

/** First segment of every admin-function query key (`['ai-admin', adminFunction, operation, args, language]`). */
export const AI_ADMIN_QUERY = 'ai-admin';

/** The server side the console talks to: the app's own bot, or one tenant's. */
export interface ConsoleTarget {
  /** The admin function: `ai-admin`, or a tenant's `ai-admin/<tenantId>`. */
  adminFunction: string;
  /** The `ai_*` entities read and written. */
  entities: AIConsoleEntities;
}

const ConsoleTargetContext = createContext<ConsoleTarget>({
  adminFunction: AI_ADMIN_FUNCTION,
  entities: aiConsoleEntities,
});

/**
 * The admin function and the entities of the console above, or the app's own outside a console.
 *
 * @returns The target
 */
export function useConsoleTarget(): ConsoleTarget {
  return useContext(ConsoleTargetContext);
}

/**
 * Calls one operation of the admin function and returns its structured content.
 *
 * @param adminFunction - The admin function (`useConsoleTarget`)
 * @param operation - The operation (`AI_ADMIN_OPERATIONS`)
 * @param args - Its arguments
 * @param language - The language its texts are rendered in
 * @param idempotencyKey - A write's key (one per press)
 * @returns The structured content (its wire type, the server checked it)
 * @throws {ConsoleRefusal} When the server refused it with issues
 * @throws {Error} When it did not complete otherwise
 */
export async function callAIAdmin<T>(
  adminFunction: string,
  operation: AIAdminOperationName,
  args: Readonly<Record<string, unknown>>,
  language: string,
  idempotencyKey?: string
): Promise<T> {
  const answer = await getProvider('callable').call<
    AIAdminCall,
    CapabilityResult
  >(
    `${adminFunction}/${operation}`,
    { language, arguments: { ...args } },
    idempotencyKey === undefined ? undefined : { idempotencyKey }
  );
  if (answer.resultType === 'complete' && 'isError' in answer)
    throw new ConsoleRefusal(answer.issues);
  if (answer.resultType !== 'complete')
    throw new Error(
      `[templates] ${adminFunction}/${operation} did not complete`
    );
  // why: the server validated the content against the operation's output schema
  return answer.structuredContent as T;
}

/**
 * Reads one operation of the admin function through the query layer: cached under
 * `['ai-admin', adminFunction, operation, args, language]`, read again after any console write.
 *
 * @param operation - A read operation
 * @param args - Its arguments (part of the key)
 * @param options - `enabled` (false: no read); `keepPrevious`: while new arguments load, the
 *   previous answer stays on screen (a filter change)
 * @returns The query (`data`, `isLoading`, `isFetching`, `error`, `refetch`)
 */
export function useAIAdmin<T>(
  operation: AIAdminOperationName,
  args: Readonly<Record<string, unknown>> = {},
  options: { enabled?: boolean; keepPrevious?: boolean } = {}
) {
  const { language } = useTranslation('ai');
  const { adminFunction } = useConsoleTarget();
  return useQuery<T>({
    queryKey: [AI_ADMIN_QUERY, adminFunction, operation, args, language],
    queryFn: () => callAIAdmin<T>(adminFunction, operation, args, language),
    enabled: options.enabled ?? true,
    placeholderData: (previous) =>
      options.keepPrevious ? previous : undefined,
  });
}

/**
 * Reads the admin function's answers, the conversations view and the CRUD collections again after
 * a write.
 *
 * @returns The invalidation, for the given CRUD collections
 */
export function useConsoleInvalidate(): (
  collections?: readonly string[]
) => Promise<void> {
  const queryClient = useQueryClient();
  return async (collections = []) => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: [AI_ADMIN_QUERY] }),
      ...collections.map((collection) =>
        getCrudService().invalidateCollection(collection)
      ),
      queryClient.invalidateQueries({
        queryKey: ['report', aiConversationView.metadata.collection],
      }),
    ]);
  };
}

/**
 * A write of the admin function through the query layer: one idempotency key per press,
 * never retried (`retry: false`: a repeated write is the server's to refuse, never the client's
 * to send), then the admin function's reads and the given CRUD collections read again.
 *
 * @param operation - A write operation
 * @param collections - The `ai_*` collections it changes
 * @returns The mutation (`mutateAsync`, `isPending`, `error`)
 */
export function useAIAdminWrite<TArgs extends object, T>(
  operation: AIAdminOperationName,
  collections: readonly string[] = []
) {
  const { language } = useTranslation('ai');
  const { adminFunction } = useConsoleTarget();
  const invalidate = useConsoleInvalidate();
  return useMutation<T, Error, TArgs>({
    mutationFn: (args) =>
      callAIAdmin<T>(
        adminFunction,
        operation,
        Object.fromEntries(Object.entries(args)),
        language,
        generateUUID()
      ),
    retry: false,
    onSuccess: () => invalidate(collections),
  });
}

/** The bot's settings as the console shows them: the `ai_bots` row, or none yet. */
export interface BotSettingsState {
  /** The draft (the empty settings before the first save). */
  draft: BotSettings;
  /** The settings the server applies; null until the first publish. */
  published: BotSettings | null;
  /** When they were published; null until the first publish. */
  publishedAt: string | null;
}

/** What the console's sections read from {@link BotConsoleProvider}. */
export interface BotConsoleValue {
  /** The bot (`AIDefinition.bot`): its `ai_*` rows. */
  bot: string;
  /** The `ai` function of this bot (`ai`, or a tenant's `ai/<tenantId>`): the test pane's own transport. */
  functionName: string;
  /** Whether the caller may change the bot's words (the `update` audience of its answers' entity). */
  editsWords: boolean;
  /** Whether the caller may change what the bot can do (the `update` audience of the bot's entity). */
  setsUp: boolean;
  /** The draft and the published settings; null until read. */
  settings: BotSettingsState | null;
  /** The settings' first read. */
  loading: boolean;
  /** The settings could not be read. */
  error: Error | null;
  /** Reads the settings again. */
  refresh(): Promise<void>;
  /**
   * Merges edits into the draft and saves it whole (the `ai_bots` CRUD; creates the row the
   * first time); for who changes the wording only, their `textEdits` through `botTextsSave`. The
   * admin function's reads follow.
   *
   * @param edits - The changes (a null removes the override)
   * @throws {ConsoleRefusal} When the draft changed since it was read (the current one is read
   *   again) or the CRUD refused it
   */
  save(edits: BotDraftEdits): Promise<void>;
  /**
   * Publishes the draft (for who changes the wording only: its texts) as a new version, with its note (« What changed? », required, at most
   * `AI_LIMITS.VERSION_NOTE_MAX` characters).
   *
   * @param note - What changed
   * @returns When it was published
   * @throws {ConsoleRefusal} With the reasons the draft cannot be published
   */
  publish(note: string): Promise<string>;
}

/** Props of `ChatbotConsoleTemplate`. */
export interface ChatbotConsoleTemplateProps {
  /** The bot (`AIDefinition.bot`): its `ai_*` rows. */
  bot: string;
  /** The deployed `ai` function. Default: `AI_ROUTE.FUNCTION`. */
  functionName?: string;
  /**
   * The `ai_*` entities. Default: the framework's own (one bot, the app's admins). An app with one
   * bot per tenant gives its `tenantAIEntities`: the page then calls that tenant's functions
   * (`ai/<bot>`, `ai-admin/<bot>`) and the tenant's members may use it on their own bot.
   */
  entities?: AIConsoleEntities;
}

const BotConsoleContext = createContext<BotConsoleValue | null>(null);

/**
 * The console's state, inside a {@link BotConsoleProvider}.
 *
 * @returns The console's value
 * @throws {Error} Outside a provider
 */
export function useBotConsole(): BotConsoleValue {
  const value = useContext(BotConsoleContext);
  if (!value)
    throw new Error(
      '[templates] A bot console section renders inside <BotConsoleProvider>'
    );
  return value;
}

/**
 * The console's state for the sections under it (see the file description). Entities with a scope
 * (`tenantAIEntities`) are a tenant app's: its functions are reached under the bot's id.
 *
 * @param props - The bot, the deployed `ai` function's name, without a tenant
 *   (default `AI_ROUTE.FUNCTION`), the entities
 *   (default: the framework's own), the sections
 * @returns The provider
 */
export function BotConsoleProvider({
  bot,
  functionName = AI_ROUTE.FUNCTION,
  entities = aiConsoleEntities,
  children,
}: ChatbotConsoleTemplateProps & { children: ReactNode }) {
  const path = entities.aiBotEntity.scope ? `/${bot}` : '';
  return (
    <ConsoleTargetContext.Provider
      value={{ adminFunction: `${AI_ADMIN_FUNCTION}${path}`, entities }}
    >
      <BotConsoleState bot={bot} functionName={`${functionName}${path}`}>
        {children}
      </BotConsoleState>
    </ConsoleTargetContext.Provider>
  );
}

/** The bot's settings and their writes, for the sections under it. */
function BotConsoleState({
  bot,
  functionName,
  children,
}: {
  bot: string;
  functionName: string;
  children: ReactNode;
}) {
  const { t } = useTranslation('crud');
  const { aiBotEntity, aiBotVersionEntity, aiFaqEntryEntity } =
    useConsoleTarget().entities;
  const rows = useCrudListSafe(aiBotEntity, {
    queryOptions: { where: [{ field: 'bot', operator: '==', value: bot }] },
    pagination: 'client',
  });
  const session = useCaller();
  const memberships = useCrudListSafe(membershipEntity, {
    enabled: aiBotEntity.scope !== undefined && session.uid !== null,
    queryOptions: {
      where: [
        { field: 'userId', operator: '==', value: session.uid },
        { field: 'tenantId', operator: '==', value: bot },
      ],
    },
    pagination: 'client',
  });
  const caller = {
    ...session,
    memberships: memberships.items.map(({ tenantId, role }) => ({
      tenantId: String(tenantId),
      role: String(role),
    })),
  };
  const editsWords = callerMay(aiFaqEntryEntity, 'update', caller, { bot });
  const setsUp = callerMay(aiBotEntity, 'update', caller, { bot });
  const { add, bulk } = useCrudSafe(aiBotEntity);
  const invalidate = useConsoleInvalidate();
  const publishWrite = useAIAdminWrite<{ note: string }, PublishResult>(
    setsUp ? 'botSettingsPublish' : 'botTextsPublish',
    [aiBotEntity.collection, aiBotVersionEntity.collection]
  );
  const textsWrite = useAIAdminWrite<BotTextsSaveInput, SavedResult>(
    'botTextsSave',
    [aiBotEntity.collection]
  );
  const row = rows.items[0] ?? null;
  const settings: BotSettingsState | null =
    rows.loading || rows.error
      ? null
      : row === null
        ? {
            draft: DEFAULT_BOT_SETTINGS,
            published: null,
            publishedAt: null,
          }
        : {
            draft:
              row.draft == null
                ? DEFAULT_BOT_SETTINGS
                : v.parse(BotSettingsSchema, row.draft),
            published:
              row.published == null
                ? null
                : v.parse(BotSettingsSchema, row.published),
            publishedAt:
              typeof row.publishedAt === 'string' ? row.publishedAt : null,
          };

  /** Saves the draft whole, or creates the row with it. */
  const write = async (draft: BotSettings) => {
    if (row === null) {
      await add({ bot, draft });
    } else {
      const version = row.updatedAt;
      const result = await bulk({
        updates: [
          {
            id: row.id,
            patch: { draft },
            ...(typeof version === 'string'
              ? { expectedUpdatedAt: version }
              : {}),
          },
        ],
      });
      const failure = result.failed[0];
      if (failure) {
        await rows.refresh();
        throw new ConsoleRefusal([
          {
            path: 'draft',
            message: failure.i18nKey ? t(failure.i18nKey) : failure.error,
          },
        ]);
      }
    }
    await invalidate();
  };

  const value: BotConsoleValue = {
    bot,
    functionName,
    editsWords,
    setsUp,
    settings,
    loading: rows.loading || memberships.loading,
    error: rows.error ?? memberships.error,
    refresh: async () => {
      await Promise.all([rows.refresh(), memberships.refresh()]);
    },
    save: async (edits) => {
      if (settings === null)
        throw new Error('[templates] The bot settings are not read yet');
      if (setsUp) await write(applyDraftEdits(settings.draft, edits));
      else await textsWrite.mutateAsync({ textEdits: edits.textEdits ?? [] });
    },
    publish: async (note) =>
      (await publishWrite.mutateAsync({ note })).publishedAt,
  };
  if (rows.status === 'degraded') return null;
  return (
    <BotConsoleContext.Provider value={value}>
      {children}
    </BotConsoleContext.Provider>
  );
}

/** Longest `botCapabilities` page (the server's page maximum). */
const CAPABILITIES_PAGE = 100;

/** Every `botCapabilities` page, read in one query, joined. */
export interface BotCapabilityList {
  /** The capabilities, in the definition's order. */
  capabilities: readonly BotCapabilityRow[];
  /** The personas `audiences` and `undecided` name. */
  personas: readonly PersonaLabel[];
  /** Whether the caller may test the bot. */
  canTest: boolean;
  /** Whether the app configured `reportReply` (« Reply »). */
  canReply: boolean;
  /** Whether the app configured `faqSync` (« Refresh from the site »). */
  canSyncFaq: boolean;
}

/**
 * Every capability of the app (every `botCapabilities` page), its use over `days`, the personas
 * and whether the caller may test: one query of the admin function, read again after any console
 * write. A new period keeps the rows on screen while it loads.
 *
 * @param days - The period of the use counts (default: one day, shared by the button targets, the
 *   texts' capability filter and the test chat)
 * @returns The query (`data`: {@link BotCapabilityList})
 */
export function useBotCapabilityList(days: number = 1) {
  const { language } = useTranslation('ai');
  const { adminFunction } = useConsoleTarget();
  return useQuery<BotCapabilityList>({
    queryKey: [
      AI_ADMIN_QUERY,
      adminFunction,
      'botCapabilities',
      { days },
      language,
    ],
    queryFn: async () => {
      const capabilities: BotCapabilityRow[] = [];
      let after: string | null = null;
      for (;;) {
        const page: BotCapabilitiesPage =
          await callAIAdmin<BotCapabilitiesPage>(
            adminFunction,
            'botCapabilities',
            {
              days,
              limit: CAPABILITIES_PAGE,
              ...(after ? { startAfter: after } : {}),
            },
            language
          );
        capabilities.push(...page.capabilities);
        if (!page.hasMore || page.lastVisible === null)
          return {
            capabilities,
            personas: page.personas,
            canTest: page.canTest,
            canReply: page.canReply,
            canSyncFaq: page.canSyncFaq,
          };
        after = page.lastVisible;
      }
    },
    placeholderData: (previous: BotCapabilityList | undefined) => previous,
  });
}

/**
 * Whether the caller may test the bot, and as whom: `botCapabilities`' `canTest` (the server's
 * `testers` over the caller's own facts) and its `personas`.
 *
 * @returns The personas to test as when the caller may test; null when it may not and until read
 */
export function useTestPersonas(): readonly PersonaLabel[] | null {
  const { data } = useBotCapabilityList();
  return data?.canTest ? data.personas : null;
}

/**
 * Why a write failed: the server's reasons, else that the change was not saved. Nothing without
 * an error.
 *
 * @param props - The write's error (its mutation's `error`)
 * @returns The alert
 */
export function ConsoleWriteError({ error }: { error: Error | null }) {
  const { t } = useTranslation('ai');
  if (error === null) return null;
  return (
    <Alert
      variant="error"
      title={
        error instanceof ConsoleRefusal
          ? error.message
          : t('chatbotAdmin.console.saveFailed')
      }
    />
  );
}
