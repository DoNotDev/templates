/**
 * @fileoverview The bot console's pure rules on the admin data
 * @description What the admin function's operations take and return, and the `ai_*` rows, are
 * their wire contract in `@donotdev/core` (`BotSettings`, `BotStats`, `BotScript`...: one
 * definition, the server's schemas checked against it). Here, the console's own view types and
 * pure helpers: the console's two views and the Edit view's tabs, the differences between two settings (the draft's from the
 * published ones, a version's from the published ones), an edit merged into the whole draft the
 * `ai_bots` CRUD saves ({@link applyDraftEdits}), the
 * KPIs and trends, the conversations' filters as the `ai_conversations` view query, a
 * conversation's capability cards and transcript turns from its `ai_turns` rows, the script
 * outline built from `botScript`, its checks mapped to outline nodes, button lists as the draft
 * stores them, the `botTexts` query of the grid's filters, the capabilities' lists (tables' matrix,
 * actions, conversation), who each is for (personas and conditions in words) and where each is offered.
 * No React, no call: the components read and write, these rules shape the data.
 *
 * @version 0.1.0
 * @since 0.5.0
 * @author AMBROISE PARK Consulting
 */

import type { CardOf, TranscriptTurn } from '@donotdev/ai';
import {
  AI_ROUTER_OUTCOMES,
  applyTextEdits,
  CHAT_RATINGS,
  DEFAULT_BOT_SETTINGS,
  FAQ_CAPABILITY,
} from '@donotdev/core';
import type {
  Action,
  ApprovalMode,
  BotCapabilityRow,
  BotDraftEdits,
  BotScript,
  BotSettings,
  BotStats,
  BrokenButton,
  ChatRating,
  ChatTurnMessage,
  LayeredButtons,
  QueryOptions,
  QueryWhereClause,
  RouterOutcome,
  ScriptButton,
  ScriptCard,
  ScriptEntry,
  ScriptWelcome,
} from '@donotdev/core';

/** The console's two views, in their order: what the bot did, then what it says and does. */
export const CONSOLE_VIEWS = ['review', 'edit'] as const;

/** The URL parameter naming the open view (absent: Review). */
export const VIEW_QUERY = 'view';

/** The Edit view's tabs, in their order: the bot's words, then what it can do. */
export const EDIT_TABS = ['answers', 'buttons', 'texts', 'actions'] as const;

/** One of {@link EDIT_TABS}. */
export type EditTab = (typeof EDIT_TABS)[number];

/** The URL parameters the Edit view reads and writes. */
export const EDIT_QUERY = {
  /** The open tab, one of {@link EDIT_TABS}. */
  tab: 'tab',
  /** The answer open in the form: its id, or {@link NEW_ANSWER}. */
  answer: 'answer',
  /** The selected element of the buttons' outline. */
  step: 'step',
  /** The open capability of the Actions tab. */
  action: 'action',
  /** The Actions tab's period, in days. */
  days: 'days',
  /** The history: `HISTORY_LIST`, or the open version's id. */
  version: 'version',
  /** The open text (its key). */
  text: 'text',
  /** The Texts tab's filters: search, which texts, the language, the capability. */
  search: 'q',
  show: 'show',
  language: 'lang',
  capability: 'capability',
  /** The key the Texts tab's page starts after. */
  after: 'after',
  /** The test chat: the persona, the settings, the conversation's number (another: a new one). */
  persona: 'persona',
  settings: 'settings',
  chat: 'chat',
} as const;

/** The value of `EDIT_QUERY.answer` for an answer not written yet. */
export const NEW_ANSWER = 'new';

/** The value of `EDIT_QUERY.version` for the list of versions. */
export const HISTORY_LIST = 'all';

/** The fields of an answer written by hand (its bot is the console's). */
export const ANSWER_FIELDS = [
  'language',
  'key',
  'question',
  'answer',
  'permission',
] as const;

/**
 * The draft once `edits` are merged in: the whole settings the `ai_bots` CRUD saves
 * (`draft`, checked whole against `BotSettingsSchema`). A text or a button list set to null
 * removes the override (the default, the code's buttons apply).
 *
 * @param draft - The current draft
 * @param edits - The changes
 * @returns The new draft (`draft` is not changed)
 */
export function applyDraftEdits(
  draft: BotSettings,
  edits: BotDraftEdits
): BotSettings {
  const { welcome: previous, ...rest } = draft;
  const welcome: Record<string, Action[]> = { ...previous };
  if (edits.welcomeEdit) {
    const { id, actions } = edits.welcomeEdit;
    if (actions === null) delete welcome[id];
    else welcome[id] = actions;
  }
  let disabled = [...draft.disabled];
  const approval: Record<string, ApprovalMode> = { ...draft.approval };
  for (const edit of edits.capabilityEdits ?? []) {
    if (edit.enabled !== undefined) {
      disabled = disabled.filter((name) => name !== edit.name);
      if (!edit.enabled) disabled.push(edit.name);
    }
    if (edit.approval === null) delete approval[edit.name];
    else if (edit.approval !== undefined) approval[edit.name] = edit.approval;
  }
  return {
    ...rest,
    texts: applyTextEdits(draft.texts, edits.textEdits ?? []),
    disabled,
    approval,
    ...(Object.keys(welcome).length > 0 ? { welcome } : {}),
    ...(edits.scope !== undefined ? { scope: edits.scope } : {}),
    ...(edits.retentionDays !== undefined
      ? { retentionDays: edits.retentionDays }
      : {}),
  };
}

function sameJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

/**
 * One difference between two settings, `before` → `after`: a text override (absent: null), a
 * welcome variant's buttons or the scope buttons (absent: null, the code's), a capability turned
 * off (`off`), the editor's approval mode (absent: null, the code's), the retention.
 */
export type SettingsChange =
  | {
      part: 'texts';
      language: string;
      key: string;
      before: string | null;
      after: string | null;
    }
  | {
      part: 'welcome';
      id: string;
      before: Action[] | null;
      after: Action[] | null;
    }
  | { part: 'scope'; before: Action[] | null; after: Action[] | null }
  | {
      part: 'capabilities';
      name: string;
      before: 'on' | 'off';
      after: 'on' | 'off';
    }
  | {
      part: 'approval';
      name: string;
      before: ApprovalMode | null;
      after: ApprovalMode | null;
    }
  | { part: 'retention'; before: number | null; after: number | null };

/** The union of two records' keys, sorted. */
function keysOf(
  a: Readonly<Record<string, unknown>>,
  b: Readonly<Record<string, unknown>>
): string[] {
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();
}

/**
 * Every difference from `before` to `after`, by part (texts, welcome, scope, capabilities,
 * approval, retention), each part sorted by name. `before` null: nothing
 * published yet, the code's settings (`DEFAULT_BOT_SETTINGS`).
 *
 * @param before - The settings compared from (the published ones), or null
 * @param after - The settings compared to (the draft, a version)
 * @returns The changes
 */
export function settingsChanges(
  before: BotSettings | null,
  after: BotSettings
): SettingsChange[] {
  const base = before ?? DEFAULT_BOT_SETTINGS;
  const changes: SettingsChange[] = [];
  for (const language of keysOf(base.texts, after.texts)) {
    const was = base.texts[language] ?? {};
    const is = after.texts[language] ?? {};
    for (const key of keysOf(was, is))
      if (was[key] !== is[key])
        changes.push({
          part: 'texts',
          language,
          key,
          before: was[key] ?? null,
          after: is[key] ?? null,
        });
  }
  const welcomeBefore = base.welcome ?? {};
  const welcomeAfter = after.welcome ?? {};
  for (const id of keysOf(welcomeBefore, welcomeAfter))
    if (!sameJson(welcomeBefore[id], welcomeAfter[id]))
      changes.push({
        part: 'welcome',
        id,
        before: welcomeBefore[id] ?? null,
        after: welcomeAfter[id] ?? null,
      });
  if (!sameJson(base.scope, after.scope))
    changes.push({
      part: 'scope',
      before: base.scope ?? null,
      after: after.scope ?? null,
    });
  const wasOff = new Set(base.disabled);
  const isOff = new Set(after.disabled);
  for (const name of [...new Set([...wasOff, ...isOff])].sort())
    if (wasOff.has(name) !== isOff.has(name))
      changes.push({
        part: 'capabilities',
        name,
        before: wasOff.has(name) ? 'off' : 'on',
        after: isOff.has(name) ? 'off' : 'on',
      });
  for (const name of keysOf(base.approval, after.approval)) {
    const was = base.approval[name] ?? null;
    const is = after.approval[name] ?? null;
    if (was !== is)
      changes.push({ part: 'approval', name, before: was, after: is });
  }
  if (base.retentionDays !== after.retentionDays)
    changes.push({
      part: 'retention',
      before: base.retentionDays,
      after: after.retentionDays,
    });
  return changes;
}

/** The Edit tab an issue's path belongs to (`texts.fr.greeting`, `welcome.pro.0`, `approval.refund`), or null. */
export function issueTab(path: string | undefined): EditTab | null {
  const root = path?.split('.')[0];
  if (root === 'texts') return 'texts';
  if (root === 'welcome' || root === 'scope') return 'buttons';
  if (root === 'approval' || root === 'disabled') return 'actions';
  return null;
}

/** Which texts the grid shows: all, those the bot changed, those missing in the grid's language. */
export const TEXT_SHOWS = ['all', 'overridden', 'missing'] as const;

/** The texts grid's filters. */
export interface TextFilters {
  search: string;
  /** `all`, the overridden keys, or the keys missing in the grid's language. */
  show: (typeof TEXT_SHOWS)[number];
  /** The grid's language. */
  language: string;
  /** Only the keys of this capability; empty: any. */
  capability: string;
}

/** Rows read per page of the texts grid. */
export const TEXTS_PAGE = 50;

/**
 * The `botTexts` input of the grid's filters. Every language is read (the reference column is
 * the fallback language's), so `language` is never sent; `missing` names the grid's language.
 *
 * @param filters - The grid's filters
 * @param startAfter - The cursor of the next page
 * @returns The capability's arguments
 */
export function textsQuery(
  filters: TextFilters,
  startAfter: string | null = null
): Record<string, unknown> {
  const search = filters.search.trim();
  return {
    limit: TEXTS_PAGE,
    ...(search ? { search } : {}),
    ...(filters.capability ? { capability: filters.capability } : {}),
    ...(filters.show === 'overridden' ? { overridden: true } : {}),
    ...(filters.show === 'missing' ? { missing: filters.language } : {}),
    ...(startAfter ? { startAfter } : {}),
  };
}

/**
 * The languages the console shows among the bot's: those the app shows (its i18n languages,
 * `getLanguageRouting().languages`: `i18n.only`), in the bot's order. The bot's other languages
 * stay stored, never listed, picked nor edited by the console.
 *
 * @param languages - The bot's languages (the texts', an entry's)
 * @param appLanguages - The app's languages
 * @returns The languages shown
 */
export function shownLanguages(
  languages: readonly string[],
  appLanguages: readonly string[]
): string[] {
  return languages.filter((language) => appLanguages.includes(language));
}

/**
 * The script as the console shows it: its entries in the languages the app shows only
 * ({@link shownLanguages}). An entry in none of them is behind the scenes, not in the outline.
 *
 * @param script - `botScript` output
 * @param appLanguages - The app's languages
 * @returns The script, its entries in those languages
 */
export function scriptInLanguages(
  script: BotScript,
  appLanguages: readonly string[]
): BotScript {
  return {
    ...script,
    entries: script.entries.filter((entry) =>
      appLanguages.includes(entry.language)
    ),
  };
}

/**
 * The texts grid's filters from the URL; the page's language when none is named.
 *
 * @param get - Reads a URL parameter
 * @param language - The page's language
 * @returns The filters
 */
export function textFiltersOf(
  get: (name: string) => string | null,
  language: string
): TextFilters {
  return {
    search: get(EDIT_QUERY.search) ?? '',
    show: TEXT_SHOWS.find((show) => show === get(EDIT_QUERY.show)) ?? 'all',
    language: get(EDIT_QUERY.language) ?? language,
    capability: get(EDIT_QUERY.capability) ?? '',
  };
}

/** The buttons the draft shows: its replacement, else the code's. */
export function draftButtons(layered: LayeredButtons): ScriptButton[] {
  return layered.draft ?? layered.code;
}

/**
 * The script as visitors get it: every draft list replaced by the published one. What an admin who
 * changes only the words reads.
 *
 * @param script - `botScript` output
 * @returns The published script
 */
export function publishedScript(script: BotScript): BotScript {
  const live = <T extends LayeredButtons>(layered: T): T => ({
    ...layered,
    draft: layered.published,
  });
  return {
    ...script,
    welcome: script.welcome.map(live),
    scope: live(script.scope),
  };
}

/** Whether the draft's buttons differ from the published ones (published: its replacement, else the code's). */
export function buttonsChanged(layered: LayeredButtons): boolean {
  const asActions = (buttons: ScriptButton[]) => buttons.map(toAction);
  return !sameJson(
    asActions(draftButtons(layered)),
    asActions(layered.published ?? layered.code)
  );
}

/**
 * A button as the draft stores it (`Action`): its target, arguments and label key.
 *
 * @param button - A script button
 * @returns The action
 */
export function toAction(button: ScriptButton): Action {
  return {
    name: button.name,
    ...(Object.keys(button.arguments).length > 0
      ? { arguments: { ...button.arguments } }
      : {}),
    ...(button.title !== null ? { title: button.title } : {}),
  };
}

/**
 * A list with one item moved (reorder of buttons). Out of range: the same list.
 *
 * @param list - The items
 * @param from - The index of the item moved
 * @param to - Its new index
 * @returns A new list
 */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  if (
    from < 0 ||
    from >= list.length ||
    to < 0 ||
    to >= list.length ||
    from === to
  )
    return [...list];
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item as T);
  return next;
}

/** A node of the script outline. */
export type ScriptNode =
  | {
      id: string;
      kind: 'welcome';
      variant: ScriptWelcome;
      children: ScriptNode[];
    }
  | { id: string; kind: 'scope'; children: ScriptNode[] }
  | { id: string; kind: 'cards'; children: ScriptNode[] }
  /** A table's card buttons (code only). */
  | { id: string; kind: 'card'; card: ScriptCard; children: ScriptNode[] }
  | { id: string; kind: 'entries'; children: ScriptNode[] }
  | {
      id: string;
      kind: 'button';
      button: ScriptButton;
      /** The node whose list holds it (a welcome, the scope, a table's card, an entry). */
      owner: string;
      index: number;
      children?: ScriptNode[];
    }
  | {
      id: string;
      kind: 'entry';
      entry: ScriptEntry;
      /** Its languages, the shown one first. */
      languages: string[];
      /** Already opened higher on this path: shown, not expanded again. */
      repeated: boolean;
      children?: ScriptNode[];
    };

/** Node ids: one root per welcome variant, the scope, the cards, the entries; buttons and entries under them. */
export const SCRIPT_NODE = {
  welcome: (id: string) => `w:${id}`,
  scope: 'scope',
  cards: 'cards',
  /** A table's card under the cards root. */
  card: (table: string) => `cards/t:${table}`,
  entries: 'entries',
  button: (owner: string, index: number) => `${owner}/b${index}`,
  /** The entry a button opens, under that button. */
  opened: (button: string) => `${button}/e`,
  /** An entry under the entries root. */
  entry: (key: string) => `entries/e:${key}`,
} as const;

/**
 * Whether a script node itself needs fixing: a button leading nowhere. An entry no button reaches
 * is fine: typed questions reach every entry.
 *
 * @param node - A script node
 * @returns True when the node is the problem
 */
export function scriptNodeIsBroken(node: ScriptNode): boolean {
  return node.kind === 'button' && Boolean(node.button.broken);
}

/**
 * Whether a script node, or anything under it, needs fixing: the outline marks every ancestor of
 * a problem so a collapsed branch says where to go.
 *
 * @param node - A script node
 * @returns True when the node or a descendant needs fixing
 */
export function scriptNodeNeedsFix(node: ScriptNode): boolean {
  return (
    scriptNodeIsBroken(node) ||
    (node.children?.some(scriptNodeNeedsFix) ?? false)
  );
}

/**
 * The faq entries by key, one per key: the one in `language` when it exists, else the first.
 *
 * @param entries - The script's entries (every language)
 * @param language - The language shown
 * @returns Key → the entry shown and its languages (the shown one first)
 */
export function entriesByKey(
  entries: readonly ScriptEntry[],
  language: string
): Map<string, { entry: ScriptEntry; languages: string[] }> {
  const byKey = new Map<string, ScriptEntry[]>();
  for (const entry of entries)
    byKey.set(entry.key, [...(byKey.get(entry.key) ?? []), entry]);
  const shown = new Map<string, { entry: ScriptEntry; languages: string[] }>();
  for (const [key, all] of byKey) {
    const entry = all.find((e) => e.language === language) ?? all[0]!;
    shown.set(key, {
      entry,
      languages: [
        entry.language,
        ...all.map((e) => e.language).filter((l) => l !== entry.language),
      ],
    });
  }
  return shown;
}

/**
 * The script outline (Intercom Procedures: an outline, not a canvas): each welcome variant, then
 * the scope, each with the buttons the draft shows; a button opening a faq entry holds that entry
 * and its buttons, as deep as the path goes (an entry already opened on the path is shown, not
 * opened again); then each table's card buttons (code only), when the app has some; then every
 * entry, with its buttons.
 *
 * @param script - `botScript` output
 * @param language - The language of the entries shown
 * @returns The outline's roots
 */
export function scriptTree(script: BotScript, language: string): ScriptNode[] {
  const entries = entriesByKey(script.entries, language);

  const buttonNodes = (
    owner: string,
    buttons: readonly ScriptButton[],
    path: ReadonlySet<string>
  ): ScriptNode[] =>
    buttons.map((button, index) => {
      const id = SCRIPT_NODE.button(owner, index);
      const opened =
        button.name === FAQ_CAPABILITY && button.entry !== null
          ? entries.get(button.entry)
          : undefined;
      if (!opened) return { id, kind: 'button', button, owner, index };
      const repeated = path.has(opened.entry.key);
      const entryId = SCRIPT_NODE.opened(id);
      const next = new Set(path).add(opened.entry.key);
      return {
        id,
        kind: 'button',
        button,
        owner,
        index,
        children: [
          {
            id: entryId,
            kind: 'entry',
            entry: opened.entry,
            languages: opened.languages,
            repeated,
            ...(repeated
              ? {}
              : { children: buttonNodes(entryId, opened.entry.buttons, next) }),
          },
        ],
      };
    });

  const none = new Set<string>();
  return [
    ...script.welcome.map((variant): ScriptNode => {
      const id = SCRIPT_NODE.welcome(variant.id);
      return {
        id,
        kind: 'welcome',
        variant,
        children: buttonNodes(id, draftButtons(variant), none),
      };
    }),
    {
      id: SCRIPT_NODE.scope,
      kind: 'scope',
      children: buttonNodes(
        SCRIPT_NODE.scope,
        draftButtons(script.scope),
        none
      ),
    },
    ...(script.cards.length > 0
      ? [
          {
            id: SCRIPT_NODE.cards,
            kind: 'cards' as const,
            children: script.cards.map((card): ScriptNode => {
              const id = SCRIPT_NODE.card(card.table);
              return {
                id,
                kind: 'card',
                card,
                children: buttonNodes(id, card.buttons, none),
              };
            }),
          },
        ]
      : []),
    {
      id: SCRIPT_NODE.entries,
      kind: 'entries',
      children: [...entries.values()].map(
        ({ entry, languages }): ScriptNode => {
          const id = SCRIPT_NODE.entry(entry.key);
          return {
            id,
            kind: 'entry',
            entry,
            languages,
            repeated: false,
            children: entry.buttons.map((button, index) => ({
              id: SCRIPT_NODE.button(id, index),
              kind: 'button' as const,
              button,
              owner: id,
              index,
            })),
          };
        }
      ),
    },
  ];
}

/**
 * Every node of the outline by id, with the ids of its ancestors (to expand down to it).
 *
 * @param roots - The outline
 * @returns Id → the node and its ancestors' ids, root first
 */
export function indexTree(
  roots: readonly ScriptNode[]
): Map<string, { node: ScriptNode; ancestors: string[] }> {
  const index = new Map<string, { node: ScriptNode; ancestors: string[] }>();
  const walk = (nodes: readonly ScriptNode[], ancestors: string[]) => {
    for (const node of nodes) {
      index.set(node.id, { node, ancestors });
      if (node.children) walk(node.children, [...ancestors, node.id]);
    }
  };
  walk(roots, []);
  return index;
}

/**
 * The outline node a broken button points to: the button itself when it is in the list the
 * draft shows (a table's card buttons are always shown), else its welcome, the scope or its entry.
 *
 * @param script - `botScript` output
 * @param broken - The broken button's place
 * @param language - The language of the entries shown
 * @returns The node id, or null
 */
export function brokenButtonNode(
  script: BotScript,
  broken: BrokenButton,
  language: string
): string | null {
  const index = (rest: string) => Number(rest.slice(rest.lastIndexOf('.') + 1));
  if (broken.at.startsWith('entries.')) {
    const rest = broken.at.slice('entries.'.length);
    const entryLanguage = rest.slice(0, rest.indexOf('.'));
    const key = rest.slice(rest.indexOf('.') + 1, rest.lastIndexOf('.'));
    const shown = entriesByKey(script.entries, language).get(key);
    if (!shown) return null;
    const id = SCRIPT_NODE.entry(key);
    return shown.entry.language === entryLanguage
      ? SCRIPT_NODE.button(id, index(rest))
      : id;
  }
  if (broken.at.startsWith('cards.')) {
    const table = broken.at.slice('cards.'.length, broken.at.lastIndexOf('.'));
    return SCRIPT_NODE.button(SCRIPT_NODE.card(table), index(broken.at));
  }
  const owner = (layered: LayeredButtons, id: string, layer: string) => {
    const shownLayer = layered.draft ? 'draft' : 'code';
    return layer === shownLayer ? SCRIPT_NODE.button(id, index(broken.at)) : id;
  };
  if (broken.at.startsWith('scope.')) {
    return owner(
      script.scope,
      SCRIPT_NODE.scope,
      broken.at.split('.')[1] ?? ''
    );
  }
  for (const variant of script.welcome) {
    const prefix = `welcome.${variant.id}.`;
    if (broken.at.startsWith(prefix)) {
      return owner(
        variant,
        SCRIPT_NODE.welcome(variant.id),
        broken.at.slice(prefix.length).split('.')[0] ?? ''
      );
    }
  }
  return null;
}

/** What a capability does: a read, a write, a destructive write. */
export function capabilityKind(
  row: Pick<BotCapabilityRow, 'readOnly' | 'destructive'>
): 'read' | 'write' | 'destructive' {
  if (row.readOnly) return 'read';
  return row.destructive ? 'destructive' : 'write';
}

/** The verbs of a table's capabilities, in the matrix's column order. */
export const CAPABILITY_VERBS = ['browse', 'search', 'get', 'update'] as const;

/** One table of the matrix: its rows by verb (a verb the table does not offer has no row). */
export interface CapabilityTableLine {
  table: string;
  title: string;
  cells: Partial<Record<(typeof CAPABILITY_VERBS)[number], BotCapabilityRow>>;
  rows: BotCapabilityRow[];
}

/** The capabilities as the console lists them: the tables' matrix, the app's actions, the framework's. */
export interface CapabilityGroups {
  tables: CapabilityTableLine[];
  actions: BotCapabilityRow[];
  conversation: BotCapabilityRow[];
}

/**
 * Splits the rows read into the console's three lists: a row with a verb and a table is a cell of
 * that table's line (tables in the order first met); the others are actions, the app's or the
 * framework's (`origin`).
 *
 * @param rows - `botCapabilities` rows
 * @returns The lists
 */
export function capabilityGroups(
  rows: readonly BotCapabilityRow[]
): CapabilityGroups {
  const lines = new Map<string, CapabilityTableLine>();
  const actions: BotCapabilityRow[] = [];
  const conversation: BotCapabilityRow[] = [];
  for (const row of rows) {
    if (row.verb !== null && row.table !== null) {
      const line = lines.get(row.table) ?? {
        table: row.table,
        title: row.tableTitle ?? row.table,
        cells: {},
        rows: [],
      };
      line.cells[row.verb] = row;
      line.rows.push(row);
      lines.set(row.table, line);
    } else (row.origin === 'app' ? actions : conversation).push(row);
  }
  return { tables: [...lines.values()], actions, conversation };
}

/** Who a line is for: all its rows' personas, with the facts the undecided ones depend on, in words. */
export interface AudienceSummary {
  audiences: string[];
  /** Personas some row may hold for, not decided on any row: shown as the others are. */
  undecided: string[];
  /** The rows' rendered conditions (`BotCapabilityRow.conditions`), once each: « s'il a déjà commandé ». */
  conditions: string[];
  /** No persona named and no rule on any row: everyone. */
  everyone: boolean;
}

/**
 * The one « for » label of a line: the personas its rows hold for or may hold for, then the
 * conditions they depend on in words, each row's own, once each.
 *
 * @param rows - The line's rows
 * @returns The summary
 */
export function audienceSummary(
  rows: readonly BotCapabilityRow[]
): AudienceSummary {
  const union = (pick: (row: BotCapabilityRow) => string[]) => [
    ...new Set(rows.flatMap(pick)),
  ];
  const audiences = union((row) => row.audiences);
  return {
    audiences,
    undecided: union((row) => row.undecided).filter(
      (id) => !audiences.includes(id)
    ),
    conditions: union((row) => row.conditions),
    everyone: rows.every((row) => row.when === null),
  };
}

/** A KPI's change from the previous period. */
export interface Trend {
  direction: 'up' | 'down' | 'flat';
  /** The change, in the KPI's unit (a count, or points for a rate). */
  delta: number;
  /** The relative change in %, rounded; null when the previous value is 0. */
  percent: number | null;
  /** Whether the change is good news; null when flat. */
  good: boolean | null;
}

/**
 * A value's change from the previous period.
 *
 * @param current - This period's value (null: none, e.g. a rate without ratings)
 * @param previous - The previous period's value (null: none)
 * @param higherIsBetter - Whether a rise is good news
 * @returns The trend, or null when either value is missing
 */
export function trendOf(
  current: number | null,
  previous: number | null,
  higherIsBetter: boolean
): Trend | null {
  if (current === null || previous === null) return null;
  const delta = current - previous;
  if (delta === 0)
    return { direction: 'flat', delta: 0, percent: 0, good: null };
  const direction = delta > 0 ? 'up' : 'down';
  return {
    direction,
    delta,
    percent: previous === 0 ? null : Math.round((delta / previous) * 100),
    good: (direction === 'up') === higherIsBetter,
  };
}

/** The capabilities' KPIs, in their order: what the bot ran. */
export const CAPABILITY_KPIS = ['calls', 'errors'] as const;

/** One of {@link CAPABILITY_KPIS}. */
export type KpiKey = (typeof CAPABILITY_KPIS)[number];

/** A KPI as a tile shows it. */
export interface Kpi {
  key: KpiKey;
  value: number;
  trend: Trend | null;
}

/**
 * The capabilities' KPIs from `stats`, each compared with the previous period.
 *
 * @param stats - `stats` output
 * @returns The KPIs, in the order of {@link CAPABILITY_KPIS}
 */
export function statsKpis(stats: BotStats): Kpi[] {
  return CAPABILITY_KPIS.map((key) => ({
    key,
    value: stats[key],
    trend: trendOf(stats[key], stats.previous[key], key === 'calls'),
  }));
}

/** Most capabilities the Review page lists (by calls). */
export const TOP_CAPABILITIES = 5;

/**
 * The most called capabilities of the period, most calls first (then most errors, then name).
 *
 * @param rows - `stats.capabilities`
 * @param max - How many
 * @returns The top rows
 */
export function topCapabilities<
  T extends { capability: string; calls: number; errors: number },
>(rows: readonly T[], max: number = TOP_CAPABILITIES): T[] {
  return [...rows]
    .sort(
      (a, b) =>
        b.calls - a.calls ||
        b.errors - a.errors ||
        a.capability.localeCompare(b.capability)
    )
    .slice(0, max);
}

/**
 * The transcript's cards (`ChatTranscript` `cardOf`): the capabilities' titles, done texts,
 * browser and read-only flags. The console passes the app's capabilities as the admin reads them
 * (`useBotCapabilityList`: the admin's language, no done text).
 *
 * @param capabilities - The capabilities (`done`: the text shown once it is done; absent or null: none)
 * @returns The card lookup
 */
export function conversationCards(
  capabilities: readonly (Pick<
    BotCapabilityRow,
    'name' | 'title' | 'browser' | 'readOnly'
  > & {
    done?: string | null;
  })[]
): CardOf {
  const cards = new Map(
    capabilities.map((cap) => [
      cap.name,
      {
        title: cap.title,
        ...(cap.done ? { doneText: cap.done } : {}),
        ...(cap.browser ? { browser: true as const } : {}),
        annotations: { readOnlyHint: cap.readOnly },
      },
    ])
  );
  return (name) => cards.get(name);
}

/**
 * A problem report's reason in words, as the app titles it for the admin: the `problem`
 * capability's own options (the framework's reasons and the app's).
 *
 * @param capabilities - The app's capabilities (`useBotCapabilityList`)
 * @param reason - The reason's name, as the report stores it
 * @returns Its title; the name for a reason the app no longer offers
 */
export function reasonTitle(
  capabilities: readonly Pick<BotCapabilityRow, 'name' | 'inputSchema'>[],
  reason: string
): string {
  // why: the server's titled picklist (`localizeInputSchema`); JsonSchema is an open record
  const schema = capabilities.find((cap) => cap.name === 'problem')
    ?.inputSchema as
    | {
        properties?: {
          reason?: { oneOf?: readonly { const: string; title: string }[] };
        };
      }
    | undefined;
  return (
    schema?.properties?.reason?.oneOf?.find((option) => option.const === reason)
      ?.title ?? reason
  );
}

/**
 * A conversation's `ai_turns` rows (in `seq` order) as the turns `ChatTranscript` draws: what the
 * visitor said, the capability, what the server sent back as sent, the visitor's rating.
 *
 * @param rows - The turns' rows
 * @returns The transcript's turns
 * @throws {Error} On a row without its number or time (the server writes both)
 */
export function transcriptTurns(
  rows: readonly Readonly<Record<string, unknown>>[]
): TranscriptTurn[] {
  return rows.map((row) => {
    const { seq, at, text, capability, message, rating } = row;
    if (typeof seq !== 'number' || typeof at !== 'string')
      throw new Error(
        `[templates] ai_turns row ${String(row.id)} has no seq or at`
      );
    return {
      seq,
      at,
      text: typeof text === 'string' ? text : null,
      capability: typeof capability === 'string' ? capability : null,
      // why: `message` is what the server sent, stored as sent (`ai_turn_append`) after its own check
      message:
        typeof message === 'object' && message !== null
          ? (message as ChatTurnMessage)
          : null,
      rating: CHAT_RATINGS.find((value) => value === rating) ?? null,
    };
  });
}

/** A three-way filter: any, yes, no. */
export type YesNoAny = '' | 'yes' | 'no';

/** The inbox's filters (empty: no filter). */
export interface InboxFilters {
  /** First day, `YYYY-MM-DD` (local). */
  from: string;
  /** Last day, `YYYY-MM-DD` (local), included. */
  to: string;
  rating: '' | ChatRating;
  capability: string;
  outcome: '' | RouterOutcome;
  reported: YesNoAny;
  /** `yes`: the conversations where nothing was typed too (see {@link typedOnly}). */
  clicks: '' | 'yes';
  search: string;
}

/** No filter. */
export const NO_INBOX_FILTERS: InboxFilters = {
  from: '',
  to: '',
  rating: '',
  capability: '',
  outcome: '',
  reported: '',
  clicks: '',
  search: '',
};

/** The URL parameters the inbox reads and writes (the tiles set theirs, {@link REVIEW_TILES}, the buttons `capability`). */
export const INBOX_QUERY = {
  /** The open conversation. */
  conversation: 'conversation',
  /** The turn of the open conversation whose answer is being written (its id). */
  fix: 'fix',
  /** `yes`: only conversations with a report; `no`: only those without. */
  reported: 'reported',
  /** A capability's name. */
  capability: 'capability',
  /** First day, `YYYY-MM-DD` (local). */
  from: 'from',
  /** Last day, `YYYY-MM-DD` (local), included. */
  until: 'until',
  /** `up` or `down`. */
  rating: 'rating',
  /** A router outcome. */
  outcome: 'outcome',
  /** `yes`: the conversations where nothing was typed too. */
  clicks: 'clicks',
  /** A part of what was typed or replied. */
  search: 'search',
  /** The page of the list, from 1. */
  page: 'page',
} as const;

/** The filter each tile sets, in their order: every conversation, then what may need someone. */
export const REVIEW_TILES = [
  { rating: '', outcome: '', reported: '' },
  { rating: '', outcome: 'offtopic', reported: '' },
  { rating: 'down', outcome: '', reported: '' },
  { rating: '', outcome: '', reported: 'yes' },
] as const satisfies readonly Pick<
  InboxFilters,
  'rating' | 'outcome' | 'reported'
>[];

/**
 * Whether the list leaves out the conversations where nothing was typed: only until a filter asks
 * for conversations that may be such ones (a button, a rating, a report), so a
 * number and the list it opens always agree.
 *
 * @param filters - The inbox's filters
 * @returns True when only the conversations with a typed text are read
 */
export function typedOnly(filters: InboxFilters): boolean {
  const { from: _from, to: _to, search: _search, ...asking } = filters;
  return Object.values(asking).every((value) => value === '');
}

/** `YYYY-MM-DD` as a local day: the instant it starts (`end`: the last instant of it), ISO. */
function dayBound(day: string, end: boolean): string {
  const [year, month, date] = day.split('-').map(Number);
  if (year === undefined || month === undefined || date === undefined)
    throw new Error(`[templates] not a day: ${day}`);
  return (
    end
      ? new Date(year, month - 1, date, 23, 59, 59, 999)
      : new Date(year, month - 1, date)
  ).toISOString();
}

/**
 * The `ai_conversations` view read of the inbox's filters (`useReport`), every filter a where
 * clause of the one read: the bot's conversations, newest first (by the last message), the days as
 * the local day's first and last instants on the last message, the rating as an answer so rated,
 * a turn of the capability, a typed text the router answered so, a report or none, a typed text unless a filter asks for more ({@link typedOnly}); the text
 * search (trimmed) as a part of what the visitor typed or the bot replied, any case (`texts`
 * `contains`).
 *
 * The pages are `useReport`'s (`page`, `pageSize`): no limit here.
 *
 * @param bot - The bot
 * @param filters - The inbox's filters
 * @returns The view's query options
 */
export function conversationsQuery(
  bot: string,
  filters: InboxFilters
): QueryOptions {
  const where: QueryWhereClause[] = [
    { field: 'bot', operator: '==', value: bot },
  ];
  if (filters.from)
    where.push({
      field: 'lastAt',
      operator: '>=',
      value: dayBound(filters.from, false),
    });
  if (filters.to)
    where.push({
      field: 'lastAt',
      operator: '<=',
      value: dayBound(filters.to, true),
    });
  if (filters.rating === 'down')
    where.push({ field: 'ratingsDown', operator: '>', value: 0 });
  if (filters.rating === 'up')
    where.push({ field: 'ratingsUp', operator: '>', value: 0 });
  if (filters.capability)
    where.push({
      field: 'capabilities',
      operator: 'array-contains',
      value: filters.capability,
    });
  if (filters.outcome)
    where.push({
      field: 'outcomes',
      operator: 'array-contains',
      value: filters.outcome,
    });
  if (filters.reported === 'yes')
    where.push({ field: 'reports', operator: '>', value: 0 });
  if (filters.reported === 'no')
    where.push({ field: 'reports', operator: '==', value: 0 });
  if (typedOnly(filters))
    where.push({ field: 'routes', operator: '>', value: 0 });
  const search = filters.search.trim();
  if (search)
    where.push({ field: 'texts', operator: 'contains', value: search });
  return { where, orderBy: [{ field: 'lastAt', direction: 'desc' }] };
}

/** A `YYYY-MM-DD` day. */
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The inbox's filters a URL sets (the tiles, a shared link); a value that is not
 * one of the filter's is ignored.
 *
 * @param get - Reads a URL parameter
 * @returns The filters
 */
export function inboxFiltersOf(
  get: (name: string) => string | null
): InboxFilters {
  const reported = get(INBOX_QUERY.reported);
  const from = get(INBOX_QUERY.from) ?? '';
  const until = get(INBOX_QUERY.until) ?? '';
  const rating = get(INBOX_QUERY.rating);
  const outcome = get(INBOX_QUERY.outcome);
  return {
    ...NO_INBOX_FILTERS,
    from: DAY.test(from) ? from : '',
    to: DAY.test(until) ? until : '',
    rating: rating === 'up' || rating === 'down' ? rating : '',
    outcome:
      AI_ROUTER_OUTCOMES.find((candidate) => candidate === outcome) ?? '',
    reported: reported === 'yes' || reported === 'no' ? reported : '',
    capability: get(INBOX_QUERY.capability) ?? '',
    clicks: get(INBOX_QUERY.clicks) === 'yes' ? 'yes' : '',
    search: get(INBOX_QUERY.search) ?? '',
  };
}

/**
 * Whether the first day is after the last (the server refuses it: nothing is read).
 *
 * @param filters - The inbox's filters
 * @returns True when both days are set and inverted
 */
export function rangeInverted(
  filters: Pick<InboxFilters, 'from' | 'to'>
): boolean {
  return filters.from !== '' && filters.to !== '' && filters.from > filters.to;
}

/**
 * How many filters are set.
 *
 * @param filters - The inbox's filters
 * @returns The count
 */
export function activeFilters(filters: InboxFilters): number {
  return Object.values(filters).filter((value) => value.trim() !== '').length;
}

/**
 * The changes a version makes from the settings published now (what restoring it into the
 * draft, then publishing, would change), grouped by part in the order shown.
 *
 * @param version - The version's settings (its `ai_bot_versions` row) and those published now
 *   (null: never published)
 * @returns The changes by part; parts without change are absent
 */
export function versionChanges(version: {
  settings: BotSettings;
  current: BotSettings | null;
}): { part: SettingsChange['part']; changes: SettingsChange[] }[] {
  const changes = settingsChanges(version.current, version.settings);
  const parts: SettingsChange['part'][] = [
    'texts',
    'welcome',
    'scope',
    'capabilities',
    'approval',
    'retention',
  ];
  return parts
    .map((part) => ({
      part,
      changes: changes.filter((change) => change.part === part),
    }))
    .filter((group) => group.changes.length > 0);
}
