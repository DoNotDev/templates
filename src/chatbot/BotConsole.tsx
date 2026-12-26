'use client';
// packages/templates/src/chatbot/BotConsole.tsx

/**
 * @fileoverview The bot console's shared state: the bot's settings row, the admin function, the capabilities
 * @description The console is an admin app on the framework's data layer, never a client of its
 * own:
 * - the `ai_*` rows through their generated CRUD (`@donotdev/ai/entities`): the bot's settings
 *   row (`ai_bots`: `draft`, `published`, `publishedAt`) is read here once for every section; an
 *   edit is merged into the whole draft ({@link applyDraftEdits}) and saved as a CRUD update with
 *   the row's `updatedAt` (the CRUD's stale-write check: an admin saving over another's newer
 *   draft is refused, the current draft shown); the CRUD checks it whole (`BotSettingsSchema`);
 * - what is not a row (publish, restore, approve / refuse, report reply, stats, texts, script,
 *   capabilities) through the admin function (`AI_ADMIN_FUNCTION`, `POST ai-admin/<operation>`)
 *   with the app's callable provider (`getProvider('callable')`, as the app's other admin
 *   functions), read with {@link useAIAdmin} (`useQuery`, key `['ai-admin', operation, ...]`) and
 *   written with {@link useAIAdminWrite} (`useMutation`, `retry: false`, one idempotency key per
 *   press), which then invalidates the admin function's reads and the CRUD collections it changed.
 * Outside the console a section brings its own scope (`ConsoleScope`).
 *
 * @version 0.2.0
 * @since 0.5.0
 * @author AMBROISE PARK Consulting
 */

import { createContext, useContext } from 'react';
import type { ReactNode } from 'react';

import * as v from 'valibot';

import { Stack, Text } from '@donotdev/components';
import {
  AI_ADMIN_FUNCTION,
  AI_ROUTE,
  BotSettingsSchema,
  DEFAULT_BOT_SETTINGS,
  generateUUID,
  getProvider,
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
  PublishResult,
} from '@donotdev/core';
import { useCrudListSafe, useCrudSafe } from '@donotdev/ui';

import { getCrudService } from '../crud/crudImports';
import { aiConsoleEntities } from './aiImports';
import type { AIConsoleEntities } from './aiImports';
import { applyDraftEdits } from './consoleModel';
import type { ChatbotConsoleSection } from './consoleModel';

/** A write the server refused (an `isError` result, a stale draft): its issues, each with its path. */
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

// outside a console (`ChatbotReport`): the app's own bot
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
  const answer = await getProvider('callable').call<AIAdminCall, CapabilityResult>(
    `${adminFunction}/${operation}`,
    { language, arguments: { ...args } },
    idempotencyKey === undefined ? undefined : { idempotencyKey }
  );
  if (answer.resultType === 'complete' && 'isError' in answer) throw new ConsoleRefusal(answer.issues);
  if (answer.resultType !== 'complete') throw new Error(`[templates] ${adminFunction}/${operation} did not complete`);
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
    // keepPrevious: the previous answer stays while new arguments load; else no placeholder
    placeholderData: (previous) => (options.keepPrevious ? previous : undefined),
  });
}

/**
 * Reads the admin function's answers and the CRUD collections again after a write.
 *
 * @returns The invalidation, for the given CRUD collections
 */
export function useConsoleInvalidate(): (collections?: readonly string[]) => Promise<void> {
  const queryClient = useQueryClient();
  return async (collections = []) => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: [AI_ADMIN_QUERY] }),
      ...collections.map((collection) => getCrudService().invalidateCollection(collection)),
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
    // the input's own fields as the call's arguments (an interface has no index signature)
    mutationFn: (args) => callAIAdmin<T>(adminFunction, operation, Object.fromEntries(Object.entries(args)), language, generateUUID()),
    retry: false,
    onSuccess: () => invalidate(collections),
  });
}

/** The bot's settings as the console shows them: the `ai_bots` row, or none yet. */
export interface BotSettingsState {
  /** The draft the admin edits (the empty settings before the first save). */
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
   * first time). The admin function's reads follow.
   *
   * @param edits - The changes (a null removes the override)
   * @throws {ConsoleRefusal} When the draft changed since it was read (the current one is read
   *   again) or the CRUD refused it
   */
  save(edits: BotDraftEdits): Promise<void>;
  /**
   * Publishes the draft as a new version, with its note (« What changed? », required, at most
   * `AI_LIMITS.VERSION_NOTE_MAX` characters).
   *
   * @param note - What changed
   * @returns When it was published
   * @throws {ConsoleRefusal} With the reasons the draft cannot be published
   */
  publish(note: string): Promise<string>;
}

const BotConsoleContext = createContext<BotConsoleValue | null>(null);

/**
 * Opens a console section (with URL parameters); `href` is the section's address, for a link,
 * undefined when the section has no place (a section alone whose app gave no page for it):
 * then nothing links to it.
 */
export interface ConsoleGo {
  (section: ChatbotConsoleSection, params?: Readonly<Record<string, string>>): void;
  href(section: ChatbotConsoleSection, params?: Readonly<Record<string, string>>): string | undefined;
}

/**
 * The console navigation over an address rule: opening a section goes to its address, if it has one.
 *
 * @param href - The address of a section with its parameters, undefined when it has none
 * @param navigate - The router's navigation
 * @returns The navigation
 */
export function consoleGo(href: ConsoleGo['href'], navigate: (path: string) => void): ConsoleGo {
  return Object.assign(
    (section: ChatbotConsoleSection, params?: Readonly<Record<string, string>>) => {
      const target = href(section, params);
      if (target !== undefined) navigate(target);
    },
    { href }
  );
}

const ConsoleNavContext = createContext<ConsoleGo | null>(null);

/** The navigation between sections: the console's, or the app's pages of the sections alone. */
export const ConsoleNavProvider = ConsoleNavContext.Provider;

/**
 * Opens another console section; null outside a console or a section's scope.
 *
 * @returns The navigation, or null
 */
export function useConsoleNav(): ConsoleGo | null {
  return useContext(ConsoleNavContext);
}

/**
 * The console's state, inside a {@link BotConsoleProvider}.
 *
 * @returns The console's value
 * @throws {Error} Outside a provider
 */
export function useBotConsole(): BotConsoleValue {
  const value = useContext(BotConsoleContext);
  if (!value) throw new Error('[templates] A bot console section renders inside <BotConsoleProvider>');
  return value;
}

/**
 * Whether a console provider is above (a section alone brings its own).
 *
 * @returns True inside a provider
 */
export function useInsideBotConsole(): boolean {
  return useContext(BotConsoleContext) !== null;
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
}: {
  bot: string;
  functionName?: string;
  entities?: AIConsoleEntities;
  children: ReactNode;
}) {
  const path = entities.aiBotEntity.scope ? `/${bot}` : '';
  return (
    <ConsoleTargetContext.Provider value={{ adminFunction: `${AI_ADMIN_FUNCTION}${path}`, entities }}>
      <BotConsoleState bot={bot} functionName={`${functionName}${path}`}>
        {children}
      </BotConsoleState>
    </ConsoleTargetContext.Provider>
  );
}

/** The bot's settings and their writes, for the sections under it. */
function BotConsoleState({ bot, functionName, children }: { bot: string; functionName: string; children: ReactNode }) {
  const { t } = useTranslation('crud');
  const { aiBotEntity, aiBotVersionEntity } = useConsoleTarget().entities;
  const rows = useCrudListSafe(aiBotEntity, {
    queryOptions: { where: [{ field: 'bot', operator: '==', value: bot }] },
    pagination: 'client',
  });
  const { add, bulk } = useCrudSafe(aiBotEntity);
  const invalidate = useConsoleInvalidate();
  const publishWrite = useAIAdminWrite<{ note: string }, PublishResult>('botSettingsPublish', [
    aiBotEntity.collection,
    aiBotVersionEntity.collection,
  ]);
  const row = rows.items[0] ?? null;
  const settings: BotSettingsState | null =
    rows.loading || rows.error
      ? null
      : row === null
        ? { draft: DEFAULT_BOT_SETTINGS, published: null, publishedAt: null }
        : {
            // fail loud: the CRUD checked the row against the same schema when it was saved
            draft: v.parse(BotSettingsSchema, row.draft),
            published: row.published === null ? null : v.parse(BotSettingsSchema, row.published),
            publishedAt: typeof row.publishedAt === 'string' ? row.publishedAt : null,
          };

  const value: BotConsoleValue = {
    bot,
    functionName,
    settings,
    loading: rows.loading,
    error: rows.error,
    refresh: rows.refresh,
    save: async (edits) => {
      if (settings === null) throw new Error('[templates] The bot settings are not read yet');
      const draft = applyDraftEdits(settings.draft, edits);
      if (row === null) {
        await add({ bot, draft });
      } else {
        const version = row.updatedAt;
        const result = await bulk({
          updates: [
            { id: row.id, patch: { draft }, ...(typeof version === 'string' ? { expectedUpdatedAt: version } : {}) },
          ],
        });
        const failure = result.failed[0];
        if (failure) {
          // a stale draft: the current one is shown, the admin redoes the edit on it
          await rows.refresh();
          throw new ConsoleRefusal([{ path: 'draft', message: failure.i18nKey ? t(failure.i18nKey) : failure.error }]);
        }
      }
      await invalidate();
    },
    publish: async (note) => (await publishWrite.mutateAsync({ note })).publishedAt,
  };
  // no CRUD (not installed, or refused by the visitor): nothing to show or save, as the crud templates
  if (rows.status === 'degraded') return null;
  return <BotConsoleContext.Provider value={value}>{children}</BotConsoleContext.Provider>;
}

/** Longest `botCapabilities` page (the server's page maximum). */
const CAPABILITIES_PAGE = 100;

/** `botCapabilities` pages read in one query, joined. */
export interface BotCapabilityPages {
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
  /** More capabilities after these (« Load more »). */
  hasMore: boolean;
}

/**
 * The query key of {@link useBotCapabilityPages}: a section reads the pages it showed before from
 * the cache (a failed « Load more » keeps them).
 *
 * @param adminFunction - The admin function (`useConsoleTarget`)
 * @param days - The period of the use counts
 * @param pages - How many pages; null: every page
 * @param language - The admin's language
 * @returns The key
 */
export function botCapabilityPagesKey(adminFunction: string, days: number, pages: number | null, language: string) {
  return [AI_ADMIN_QUERY, adminFunction, 'botCapabilities', { days, pages }, language] as const;
}

/**
 * The first `pages` pages of `botCapabilities` over `days` (every page: `pages` null), as one
 * query of the admin function (key {@link botCapabilityPagesKey}:
 * read again after any console write). A new period or one more page keeps the rows read so far
 * on screen while it loads.
 *
 * @param days - The period of the use counts
 * @param pages - How many pages to read (« Load more » adds one); null: every page
 * @returns The query (`data`: {@link BotCapabilityPages})
 */
export function useBotCapabilityPages(days: number, pages: number | null) {
  const { language } = useTranslation('ai');
  const { adminFunction } = useConsoleTarget();
  return useQuery<BotCapabilityPages>({
    queryKey: botCapabilityPagesKey(adminFunction, days, pages, language),
    queryFn: async () => {
      const capabilities: BotCapabilityRow[] = [];
      let after: string | null = null;
      for (let read = 1; ; read += 1) {
        const page: BotCapabilitiesPage = await callAIAdmin<BotCapabilitiesPage>(
          adminFunction,
          'botCapabilities',
          { days, limit: CAPABILITIES_PAGE, ...(after ? { startAfter: after } : {}) },
          language
        );
        capabilities.push(...page.capabilities);
        const hasMore = page.hasMore && page.lastVisible !== null;
        if (!hasMore || read === pages)
          return {
            capabilities,
            personas: page.personas,
            canTest: page.canTest,
            canReply: page.canReply,
            canSyncFaq: page.canSyncFaq,
            hasMore,
          };
        after = page.lastVisible;
      }
    },
    placeholderData: (previous: BotCapabilityPages | undefined) => previous,
  });
}

/**
 * Every capability of the app (every `botCapabilities` page, over one day), the personas and
 * whether the caller may test: the button targets, the texts' capability filter, the Test
 * section. One query, shared by every section.
 *
 * @returns The query (`data`: {@link BotCapabilityPages})
 */
export function useBotCapabilityList() {
  return useBotCapabilityPages(1, null);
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
 * A section's heading: its title (h2 at the h4 size, as the account page's sections), a help line,
 * actions at the end.
 *
 * @param props - Title, description, actions
 * @returns The heading row
 */
export function ConsoleHeading({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <Stack direction="row" justify="between" align="start" gap="medium" wrap="wrap">
      <Stack gap="tight">
        <Text as="h2" level="h4" weight="semibold">
          {title}
        </Text>
        {description ? (
          <Text variant="muted" level="small">
            {description}
          </Text>
        ) : null}
      </Stack>
      {actions}
    </Stack>
  );
}
