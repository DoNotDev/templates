// packages/templates/src/chatbot/consoleModel.ts

/**
 * @fileoverview The bot console's pure rules on the admin data
 * @description What the admin function's operations take and return, and the `ai_*` rows, are
 * their wire contract in `@donotdev/core` (`BotSettings`, `BotStats`, `BotScript`...: one
 * definition, the server's schemas checked against it). Here, the console's own view types and
 * pure helpers: the sections, the differences between two settings (the draft's from the
 * published ones, a version's from the published ones), an edit merged into the whole draft the
 * `ai_bots` CRUD saves ({@link applyDraftEdits}), the overview's KPIs and trends, the
 * inbox's filters as the `ai_conversations` view query, a conversation's capability cards and
 * transcript turns from its `ai_turns` rows, the script
 * outline built from `botScript`, its checks mapped to outline nodes, button lists as the draft
 * stores them, the `botTexts` query of the grid's filters, the capabilities' lists (tables' matrix,
 * actions, conversation), who each is for (personas and conditions in words) and where each is offered.
 * No React, no call: the components read and write, these rules shape the data.
 *
 * @version 0.1.0
 * @since 0.5.0
 * @author AMBROISE PARK Consulting
 */

import { AI_ROUTER_OUTCOMES, CHAT_RATINGS, DEFAULT_BOT_SETTINGS, FAQ_CAPABILITY } from '@donotdev/core';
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
  StatsCounts,
  TextEdit,
} from '@donotdev/core';
import type { CardOf, TranscriptTurn } from '@donotdev/ai';

// =============================================================================
// Sections
// =============================================================================

/** The console's sections, in their order on the side list. */
export const CHATBOT_CONSOLE_SECTIONS = [
  'overview',
  'inbox',
  'script',
  'texts',
  'capabilities',
  'test',
  'history',
] as const;

/** One of {@link CHATBOT_CONSOLE_SECTIONS}. */
export type ChatbotConsoleSection = (typeof CHATBOT_CONSOLE_SECTIONS)[number];

/**
 * The sections this admin may open, in the given order: every one (the page guards admins, the
 * admin function and the `ai_*` entities' access check every read and write), but `test`, which
 * needs the caller to be a tester (`botCapabilities`' `canTest`): the server refuses the test
 * mode to anyone else.
 *
 * @param sections - The sections asked for, in order
 * @param canTest - Whether the caller may use the test mode
 * @returns The sections to show
 */
export function shownSections(
  sections: readonly ChatbotConsoleSection[],
  canTest: boolean
): ChatbotConsoleSection[] {
  return sections.filter((section) => section !== 'test' || canTest);
}

// =============================================================================
// The draft: an edit merged into the whole settings the CRUD saves
// =============================================================================

/**
 * The draft once `edits` are merged in: the whole settings the `ai_bots` CRUD saves
 * (`draft`, checked whole against `BotSettingsSchema`). A text or a button list set to null
 * removes the override (the default, the code's buttons apply); a language left without
 * overrides is dropped.
 *
 * @param draft - The current draft
 * @param edits - The changes
 * @returns The new draft (`draft` is not changed)
 */
export function applyDraftEdits(draft: BotSettings, edits: BotDraftEdits): BotSettings {
  const texts: Record<string, Record<string, string>> = Object.fromEntries(
    Object.entries(draft.texts).map(([language, messages]) => [language, { ...messages }])
  );
  for (const { language, key, text } of edits.textEdits ?? []) {
    const messages = { ...texts[language] };
    if (text === null) delete messages[key];
    else messages[key] = text;
    if (Object.keys(messages).length > 0) texts[language] = messages;
    else delete texts[language];
  }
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
    disabled,
    approval,
    texts,
    ...(Object.keys(welcome).length > 0 ? { welcome } : {}),
    ...(edits.scope !== undefined ? { scope: edits.scope } : {}),
    ...(edits.retentionDays !== undefined ? { retentionDays: edits.retentionDays } : {}),
  };
}

/**
 * The open section: the one the URL names when shown, else the first shown.
 *
 * @param asked - The URL's `section` value
 * @param shown - The sections shown
 * @returns The open section, or null when none is shown
 */
export function openSection(
  asked: string | null,
  shown: readonly ChatbotConsoleSection[]
): ChatbotConsoleSection | null {
  return shown.find((section) => section === asked) ?? shown[0] ?? null;
}

// =============================================================================
// Settings: draft and published
// =============================================================================

/** What the draft changes from the published settings, by part. */
export interface DraftDiff {
  /** Text overrides added, changed or removed (one per language and key). */
  texts: number;
  /** Capabilities switched on or off. */
  capabilities: number;
  /** Approval modes changed. */
  approval: number;
  /** Welcome variants whose buttons changed. */
  welcome: number;
  /** The scope buttons changed. */
  scope: boolean;
  /** The retention changed. */
  retention: boolean;
  /** Every change counted. */
  total: number;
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
  | { part: 'texts'; language: string; key: string; before: string | null; after: string | null }
  | { part: 'welcome'; id: string; before: Action[] | null; after: Action[] | null }
  | { part: 'scope'; before: Action[] | null; after: Action[] | null }
  | { part: 'capabilities'; name: string; before: 'on' | 'off'; after: 'on' | 'off' }
  | { part: 'approval'; name: string; before: ApprovalMode | null; after: ApprovalMode | null }
  | { part: 'retention'; before: number | null; after: number | null };

/** The union of two records' keys, sorted. */
function keysOf(a: Readonly<Record<string, unknown>>, b: Readonly<Record<string, unknown>>): string[] {
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();
}

/**
 * Every difference from `before` to `after`, by part (texts, welcome, scope, capabilities,
 * approval, retention), each part sorted by language, key or name. `before` null: nothing
 * published yet, the code's settings (`DEFAULT_BOT_SETTINGS`).
 *
 * @param before - The settings compared from (the published ones), or null
 * @param after - The settings compared to (the draft, a version)
 * @returns The changes
 */
export function settingsChanges(before: BotSettings | null, after: BotSettings): SettingsChange[] {
  const base = before ?? DEFAULT_BOT_SETTINGS;
  const changes: SettingsChange[] = [];
  for (const language of keysOf(base.texts, after.texts)) {
    const was = base.texts[language] ?? {};
    const is = after.texts[language] ?? {};
    for (const key of keysOf(was, is))
      if (was[key] !== is[key])
        changes.push({ part: 'texts', language, key, before: was[key] ?? null, after: is[key] ?? null });
  }
  const welcomeBefore = base.welcome ?? {};
  const welcomeAfter = after.welcome ?? {};
  for (const id of keysOf(welcomeBefore, welcomeAfter))
    if (!sameJson(welcomeBefore[id], welcomeAfter[id]))
      changes.push({ part: 'welcome', id, before: welcomeBefore[id] ?? null, after: welcomeAfter[id] ?? null });
  if (!sameJson(base.scope, after.scope))
    changes.push({ part: 'scope', before: base.scope ?? null, after: after.scope ?? null });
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
    if (was !== is) changes.push({ part: 'approval', name, before: was, after: is });
  }
  if (base.retentionDays !== after.retentionDays)
    changes.push({ part: 'retention', before: base.retentionDays, after: after.retentionDays });
  return changes;
}

/**
 * What the draft changes from the published settings (none published: from the code's,
 * `DEFAULT_BOT_SETTINGS`), counted by part ({@link settingsChanges}).
 *
 * @param draft - The draft
 * @param published - The published settings, or null
 * @returns The changes by part, and their total
 */
export function draftDiff(draft: BotSettings, published: BotSettings | null): DraftDiff {
  const changes = settingsChanges(published, draft);
  const count = (part: SettingsChange['part']) => changes.filter((change) => change.part === part).length;
  return {
    texts: count('texts'),
    capabilities: count('capabilities'),
    approval: count('approval'),
    welcome: count('welcome'),
    scope: count('scope') > 0,
    retention: count('retention') > 0,
    total: changes.length,
  };
}

/** The console section an issue's path belongs to (`texts.fr.key`, `welcome.pro.0`, `approval.refund`). */
export function issueSection(path: string | undefined): ChatbotConsoleSection | null {
  const root = path?.split('.')[0];
  if (root === 'texts') return 'texts';
  if (root === 'welcome' || root === 'scope') return 'script';
  if (root === 'approval' || root === 'disabled') return 'capabilities';
  return null;
}

// =============================================================================
// Texts
// =============================================================================

/** The texts grid's filters. */
export interface TextFilters {
  search: string;
  /** `all`, the overridden keys, or the keys missing in the grid's language. */
  show: 'all' | 'overridden' | 'missing';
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
export function textsQuery(filters: TextFilters, startAfter: string | null = null): Record<string, unknown> {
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
export function shownLanguages(languages: readonly string[], appLanguages: readonly string[]): string[] {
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
export function scriptInLanguages(script: BotScript, appLanguages: readonly string[]): BotScript {
  return { ...script, entries: script.entries.filter((entry) => appLanguages.includes(entry.language)) };
}

/** Separator of a grid row id: the language, then the key (a language has no `|`). */
const ROW_ID_SEPARATOR = '|';

/** The texts grid's row id of a key in a language. */
export function textRowId(language: string, key: string): string {
  return `${language}${ROW_ID_SEPARATOR}${key}`;
}

/**
 * The text edits of the grid's pending cells (`DataTable` `pendingChanges`: row id → column →
 * value; the text column is `text`, an emptied cell is null: the default applies).
 *
 * @param pending - The grid's unsaved cells
 * @returns One edit per edited text cell
 */
export function pendingTextEdits(
  pending: Readonly<Record<string, Readonly<Record<string, unknown>>>>
): TextEdit[] {
  const edits: TextEdit[] = [];
  for (const [rowId, cells] of Object.entries(pending)) {
    if (!('text' in cells)) continue;
    const at = rowId.indexOf(ROW_ID_SEPARATOR);
    const value = cells.text;
    edits.push({
      language: rowId.slice(0, at),
      key: rowId.slice(at + 1),
      text: typeof value === 'string' && value !== '' ? value : null,
    });
  }
  return edits;
}

// =============================================================================
// Script
// =============================================================================

/** The buttons the draft shows: its replacement, else the code's. */
export function draftButtons(layered: LayeredButtons): ScriptButton[] {
  return layered.draft ?? layered.code;
}

/** Whether the draft's buttons differ from the published ones (published: its replacement, else the code's). */
export function buttonsChanged(layered: LayeredButtons): boolean {
  const asActions = (buttons: ScriptButton[]) => buttons.map(toAction);
  return !sameJson(asActions(draftButtons(layered)), asActions(layered.published ?? layered.code));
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
    ...(Object.keys(button.arguments).length > 0 ? { arguments: { ...button.arguments } } : {}),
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
  if (from < 0 || from >= list.length || to < 0 || to >= list.length || from === to) return [...list];
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item as T);
  return next;
}

/** A node of the script outline. */
export type ScriptNode =
  | { id: string; kind: 'welcome'; variant: ScriptWelcome; children: ScriptNode[] }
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
  return scriptNodeIsBroken(node) || (node.children?.some(scriptNodeNeedsFix) ?? false);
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
  for (const entry of entries) byKey.set(entry.key, [...(byKey.get(entry.key) ?? []), entry]);
  const shown = new Map<string, { entry: ScriptEntry; languages: string[] }>();
  for (const [key, all] of byKey) {
    const entry = all.find((e) => e.language === language) ?? all[0]!;
    shown.set(key, {
      entry,
      languages: [entry.language, ...all.map((e) => e.language).filter((l) => l !== entry.language)],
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

  const buttonNodes = (owner: string, buttons: readonly ScriptButton[], path: ReadonlySet<string>): ScriptNode[] =>
    buttons.map((button, index) => {
      const id = SCRIPT_NODE.button(owner, index);
      const opened = button.name === FAQ_CAPABILITY && button.entry !== null ? entries.get(button.entry) : undefined;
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
            ...(repeated ? {} : { children: buttonNodes(entryId, opened.entry.buttons, next) }),
          },
        ],
      };
    });

  const none = new Set<string>();
  return [
    ...script.welcome.map((variant): ScriptNode => {
      const id = SCRIPT_NODE.welcome(variant.id);
      return { id, kind: 'welcome', variant, children: buttonNodes(id, draftButtons(variant), none) };
    }),
    { id: SCRIPT_NODE.scope, kind: 'scope', children: buttonNodes(SCRIPT_NODE.scope, draftButtons(script.scope), none) },
    ...(script.cards.length > 0
      ? [
          {
            id: SCRIPT_NODE.cards,
            kind: 'cards' as const,
            children: script.cards.map((card): ScriptNode => {
              const id = SCRIPT_NODE.card(card.table);
              return { id, kind: 'card', card, children: buttonNodes(id, card.buttons, none) };
            }),
          },
        ]
      : []),
    {
      id: SCRIPT_NODE.entries,
      kind: 'entries',
      children: [...entries.values()].map(({ entry, languages }): ScriptNode => {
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
      }),
    },
  ];
}

/**
 * Every node of the outline by id, with the ids of its ancestors (to expand down to it).
 *
 * @param roots - The outline
 * @returns Id → the node and its ancestors' ids, root first
 */
export function indexTree(roots: readonly ScriptNode[]): Map<string, { node: ScriptNode; ancestors: string[] }> {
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
export function brokenButtonNode(script: BotScript, broken: BrokenButton, language: string): string | null {
  const index = (rest: string) => Number(rest.slice(rest.lastIndexOf('.') + 1));
  if (broken.at.startsWith('entries.')) {
    const rest = broken.at.slice('entries.'.length);
    const entryLanguage = rest.slice(0, rest.indexOf('.'));
    const key = rest.slice(rest.indexOf('.') + 1, rest.lastIndexOf('.'));
    const shown = entriesByKey(script.entries, language).get(key);
    if (!shown) return null;
    const id = SCRIPT_NODE.entry(key);
    return shown.entry.language === entryLanguage ? SCRIPT_NODE.button(id, index(rest)) : id;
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
    return owner(script.scope, SCRIPT_NODE.scope, broken.at.split('.')[1] ?? '');
  }
  for (const variant of script.welcome) {
    const prefix = `welcome.${variant.id}.`;
    if (broken.at.startsWith(prefix)) {
      return owner(variant, SCRIPT_NODE.welcome(variant.id), broken.at.slice(prefix.length).split('.')[0] ?? '');
    }
  }
  return null;
}

// =============================================================================
// Capabilities
// =============================================================================

/** What a capability does: a read, a write, a destructive write. */
export function capabilityKind(row: Pick<BotCapabilityRow, 'readOnly' | 'destructive'>): 'read' | 'write' | 'destructive' {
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
export function capabilityGroups(rows: readonly BotCapabilityRow[]): CapabilityGroups {
  const lines = new Map<string, CapabilityTableLine>();
  const actions: BotCapabilityRow[] = [];
  const conversation: BotCapabilityRow[] = [];
  for (const row of rows) {
    if (row.verb !== null && row.table !== null) {
      const line = lines.get(row.table) ?? { table: row.table, title: row.tableTitle ?? row.table, cells: {}, rows: [] };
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
export function audienceSummary(rows: readonly BotCapabilityRow[]): AudienceSummary {
  const union = (pick: (row: BotCapabilityRow) => string[]) => [...new Set(rows.flatMap(pick))];
  const audiences = union((row) => row.audiences);
  return {
    audiences,
    undecided: union((row) => row.undecided).filter((id) => !audiences.includes(id)),
    conditions: union((row) => row.conditions),
    everyone: rows.every((row) => row.when === null),
  };
}

/** Where a capability is offered: the chat's button, the chat's own answers, the HTTP API / MCP. */
export type CapabilityChannel = 'button' | 'chat' | 'api';

/**
 * The channels a capability is offered on: a browser capability is a chat button only, an
 * API-only one is the API only, the chat window's own (`chatOnly`) is the chat only, any other
 * is both the chat and the API.
 *
 * @param row - The capability
 * @returns Its channels, in display order
 */
export function capabilityChannels(row: Pick<BotCapabilityRow, 'browser' | 'api' | 'chatOnly'>): CapabilityChannel[] {
  if (row.browser) return ['button'];
  if (row.api) return ['api'];
  if (row.chatOnly) return ['chat'];
  return ['chat', 'api'];
}

// =============================================================================
// Overview
// =============================================================================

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
export function trendOf(current: number | null, previous: number | null, higherIsBetter: boolean): Trend | null {
  if (current === null || previous === null) return null;
  const delta = current - previous;
  if (delta === 0) return { direction: 'flat', delta: 0, percent: 0, good: null };
  const direction = delta > 0 ? 'up' : 'down';
  return {
    direction,
    delta,
    percent: previous === 0 ? null : Math.round((delta / previous) * 100),
    good: (direction === 'up') === higherIsBetter,
  };
}

/**
 * The share of rated answers rated 👎, in % (rounded), or null without ratings.
 *
 * @param counts - A period's counts
 * @returns The 👎 rate
 */
export function downRate(counts: Pick<StatsCounts, 'ratingsUp' | 'ratingsDown'>): number | null {
  const rated = counts.ratingsUp + counts.ratingsDown;
  return rated === 0 ? null : Math.round((counts.ratingsDown / rated) * 100);
}

/** The overview's KPIs, in their order. */
export const OVERVIEW_KPIS = ['conversations', 'calls', 'errors', 'downRate', 'openReports'] as const;

/** One of {@link OVERVIEW_KPIS}. */
export type OverviewKpi = (typeof OVERVIEW_KPIS)[number];

/** A KPI as the overview shows it. */
export interface Kpi {
  key: OverviewKpi;
  /** null: nothing to measure (a rate without ratings). */
  value: number | null;
  unit: 'count' | 'percent';
  /** null: no previous value (open reports are counted now, not per period). */
  trend: Trend | null;
}

/**
 * The overview's KPIs from `stats`: conversations, calls, errors, the 👎 rate and the open
 * reports, each but the last compared with the previous period.
 *
 * @param stats - `stats` output
 * @returns The KPIs, in {@link OVERVIEW_KPIS} order
 */
export function statsKpis(stats: BotStats): Kpi[] {
  const rate = downRate(stats);
  return [
    { key: 'conversations', value: stats.conversations, unit: 'count', trend: trendOf(stats.conversations, stats.previous.conversations, true) },
    { key: 'calls', value: stats.calls, unit: 'count', trend: trendOf(stats.calls, stats.previous.calls, true) },
    { key: 'errors', value: stats.errors, unit: 'count', trend: trendOf(stats.errors, stats.previous.errors, false) },
    { key: 'downRate', value: rate, unit: 'percent', trend: trendOf(rate, downRate(stats.previous), false) },
    { key: 'openReports', value: stats.openReports, unit: 'count', trend: null },
  ];
}

/** Where a KPI tile leads: a console section and its URL parameters. */
export interface KpiTarget {
  section: Extract<ChatbotConsoleSection, 'inbox' | 'capabilities'>;
  params: Record<string, string>;
}

/** An instant as a local `YYYY-MM-DD` day. */
function localDay(iso: string): string {
  const date = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * What a KPI tile opens, for the overview's period: the conversations it counts in the inbox
 * (the period's days, plus the 👎 rating for the rate; the open reports are counted now, not per
 * period), the capabilities for the calls and their errors (the inbox has no filter for a call
 * not answered 200).
 *
 * @param key - The KPI
 * @param stats - `stats` output (its period)
 * @returns The section and its URL parameters
 */
export function kpiTarget(key: OverviewKpi, stats: Pick<BotStats, 'since' | 'until'>): KpiTarget {
  const period = {
    [INBOX_QUERY.from]: localDay(stats.since),
    [INBOX_QUERY.until]: localDay(stats.until),
  };
  switch (key) {
    case 'conversations':
      return { section: 'inbox', params: period };
    case 'downRate':
      return { section: 'inbox', params: { ...period, [INBOX_QUERY.rating]: 'down' } };
    case 'openReports':
      return { section: 'inbox', params: { [INBOX_QUERY.reported]: 'yes' } };
    case 'calls':
    case 'errors':
      return { section: 'capabilities', params: {} };
  }
}

/** Most capabilities the overview lists (by calls). */
export const TOP_CAPABILITIES = 5;

/**
 * The most called capabilities of the period, most calls first (then most errors, then name).
 *
 * @param rows - `stats.capabilities`
 * @param max - How many
 * @returns The top rows
 */
export function topCapabilities<T extends { capability: string; calls: number; errors: number }>(
  rows: readonly T[],
  max: number = TOP_CAPABILITIES
): T[] {
  return [...rows]
    .sort((a, b) => b.calls - a.calls || b.errors - a.errors || a.capability.localeCompare(b.capability))
    .slice(0, max);
}

// =============================================================================
// Inbox
// =============================================================================

/**
 * The transcript's cards (`ChatTranscript` `cardOf`): the capabilities' titles, done texts,
 * browser and read-only flags. The console passes the app's capabilities as the admin reads them
 * (`useBotCapabilityList`: the admin's language, no done text).
 *
 * @param capabilities - The capabilities (`done`: the text shown once it is done; absent or null: none)
 * @returns The card lookup
 */
export function conversationCards(
  capabilities: readonly (Pick<BotCapabilityRow, 'name' | 'title' | 'browser' | 'readOnly'> & {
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
  const schema = capabilities.find((cap) => cap.name === 'problem')?.inputSchema as
    | { properties?: { reason?: { oneOf?: readonly { const: string; title: string }[] } } }
    | undefined;
  return schema?.properties?.reason?.oneOf?.find((option) => option.const === reason)?.title ?? reason;
}

/**
 * A conversation's `ai_turns` rows (in `seq` order) as the turns `ChatTranscript` draws: what the
 * visitor said, the capability, what the server sent back as sent, the visitor's rating.
 *
 * @param rows - The turns' rows
 * @returns The transcript's turns
 * @throws {Error} On a row without its number or time (the server writes both)
 */
export function transcriptTurns(rows: readonly Readonly<Record<string, unknown>>[]): TranscriptTurn[] {
  return rows.map((row) => {
    const { seq, at, text, capability, message, rating } = row;
    if (typeof seq !== 'number' || typeof at !== 'string')
      throw new Error(`[templates] ai_turns row ${String(row.id)} has no seq or at`);
    return {
      seq,
      at,
      text: typeof text === 'string' ? text : null,
      capability: typeof capability === 'string' ? capability : null,
      // why: `message` is what the server sent, stored as sent (`ai_turn_append`) after its own check
      message: typeof message === 'object' && message !== null ? (message as ChatTurnMessage) : null,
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
  search: '',
};

/** The URL parameters the inbox reads and writes (the overview's tiles set them). */
export const INBOX_QUERY = {
  /** The open conversation. */
  conversation: 'conversation',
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
} as const;

/** `YYYY-MM-DD` as a local day: the instant it starts (`end`: the last instant of it), ISO. */
function dayBound(day: string, end: boolean): string {
  const [year, month, date] = day.split('-').map(Number);
  if (year === undefined || month === undefined || date === undefined)
    throw new Error(`[templates] not a day: ${day}`);
  return (end ? new Date(year, month - 1, date, 23, 59, 59, 999) : new Date(year, month - 1, date)).toISOString();
}

/**
 * The `ai_conversations` view read of the inbox's filters (`useReport`), every filter a where
 * clause of the one read: the bot's conversations, newest first (by the last message), the days as
 * the local day's first and last instants on the last message, the rating as an answer so rated,
 * a turn of the capability, a typed text the router answered so, a report or none; the text
 * search (trimmed) as a part of what the visitor typed or the bot replied, any case (`texts`
 * `contains`).
 *
 * The pages are `useReport`'s (`page`, `pageSize`): no limit here.
 *
 * @param bot - The bot
 * @param filters - The inbox's filters
 * @returns The view's query options
 */
export function conversationsQuery(bot: string, filters: InboxFilters): QueryOptions {
  const where: QueryWhereClause[] = [{ field: 'bot', operator: '==', value: bot }];
  if (filters.from) where.push({ field: 'lastAt', operator: '>=', value: dayBound(filters.from, false) });
  if (filters.to) where.push({ field: 'lastAt', operator: '<=', value: dayBound(filters.to, true) });
  if (filters.rating === 'down') where.push({ field: 'ratingsDown', operator: '>', value: 0 });
  if (filters.rating === 'up') where.push({ field: 'ratingsUp', operator: '>', value: 0 });
  if (filters.capability) where.push({ field: 'capabilities', operator: 'array-contains', value: filters.capability });
  if (filters.outcome) where.push({ field: 'outcomes', operator: 'array-contains', value: filters.outcome });
  if (filters.reported === 'yes') where.push({ field: 'reports', operator: '>', value: 0 });
  if (filters.reported === 'no') where.push({ field: 'reports', operator: '==', value: 0 });
  const search = filters.search.trim();
  if (search) where.push({ field: 'texts', operator: 'contains', value: search });
  return { where, orderBy: [{ field: 'lastAt', direction: 'desc' }] };
}

/** A `YYYY-MM-DD` day. */
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The inbox's filters a URL sets (the overview's tiles, a shared link); a value that is not
 * one of the filter's is ignored.
 *
 * @param get - Reads a URL parameter
 * @returns The filters
 */
export function inboxFiltersOf(get: (name: string) => string | null): InboxFilters {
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
    outcome: AI_ROUTER_OUTCOMES.find((candidate) => candidate === outcome) ?? '',
    reported: reported === 'yes' || reported === 'no' ? reported : '',
    capability: get(INBOX_QUERY.capability) ?? '',
  };
}

/**
 * The URL parameters of the inbox's filters (the inverse of {@link inboxFiltersOf}): one per
 * filter the URL carries, empty when it is not set. The search stays out of the URL.
 *
 * @param filters - The inbox's filters
 * @returns The value of each parameter, `''` for a filter not set
 */
export function inboxUrlParams(filters: InboxFilters): Record<string, string> {
  return {
    [INBOX_QUERY.from]: filters.from,
    [INBOX_QUERY.until]: filters.to,
    [INBOX_QUERY.rating]: filters.rating,
    [INBOX_QUERY.outcome]: filters.outcome,
    [INBOX_QUERY.reported]: filters.reported,
    [INBOX_QUERY.capability]: filters.capability,
  };
}

/**
 * Whether the first day is after the last (the server refuses it: nothing is read).
 *
 * @param filters - The inbox's filters
 * @returns True when both days are set and inverted
 */
export function rangeInverted(filters: Pick<InboxFilters, 'from' | 'to'>): boolean {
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

// =============================================================================
// History
// =============================================================================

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
  const parts: SettingsChange['part'][] = ['texts', 'welcome', 'scope', 'capabilities', 'approval', 'retention'];
  return parts
    .map((part) => ({ part, changes: changes.filter((change) => change.part === part) }))
    .filter((group) => group.changes.length > 0);
}

