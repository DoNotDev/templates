/**
 * @fileoverview The bot console's pure rules
 * @description Sections shown (all but Test unless the caller may test) and opened, an edit
 * merged into the whole draft the `ai_bots` CRUD saves (`applyDraftEdits` over `DEFAULT_BOT_SETTINGS`),
 * the draft's difference from the published settings, the grid's query and pending cells (the
 * text edits sent), the script outline and its checks' nodes, button lists, the overview's KPIs,
 * the inbox: a conversation's cards and transcript turns from its `ai_turns` rows, the filters
 * (the text search included) as the one `ai_conversations` view query.
 */

import { describe, expect, it } from 'vitest';

import { DEFAULT_BOT_SETTINGS } from '@donotdev/core';
import type { BotScript, BotSettings, BotStats, ScriptButton, ScriptEntry } from '@donotdev/core';

import {
  activeFilters,
  applyDraftEdits,
  brokenButtonNode,
  buttonsChanged,
  CHATBOT_CONSOLE_SECTIONS,
  audienceSummary,
  capabilityChannels,
  capabilityGroups,
  capabilityKind,
  conversationCards,
  conversationsQuery,
  downRate,
  draftDiff,
  entriesByKey,
  inboxFiltersOf,
  inboxUrlParams,
  indexTree,
  issueSection,
  kpiTarget,
  moveItem,
  openSection,
  NO_INBOX_FILTERS,
  pendingTextEdits,
  rangeInverted,
  reasonTitle,
  SCRIPT_NODE,
  scriptInLanguages,
  scriptNodeNeedsFix,
  scriptTree,
  settingsChanges,
  shownLanguages,
  shownSections,
  statsKpis,
  textRowId,
  textsQuery,
  toAction,
  topCapabilities,
  transcriptTurns,
  trendOf,
  versionChanges,
} from '../chatbot/consoleModel';

const settings = (over: Partial<BotSettings> = {}): BotSettings => ({
  disabled: [],
  approval: {},
  texts: {},
  retentionDays: null,
  ...over,
});

const button = (name: string, over: Partial<ScriptButton> = {}): ScriptButton => ({
  name,
  arguments: {},
  title: null,
  label: name,
  entry: null,
  broken: null,
  ...over,
});

const faqButton = (entry: string): ScriptButton =>
  button('faq', { arguments: { entry }, entry, label: `open ${entry}` });

const entry = (key: string, language: string, buttons: ScriptButton[] = [], over: Partial<ScriptEntry> = {}): ScriptEntry => ({
  language,
  key,
  question: `${key}?`,
  answer: `${key}.`,
  permission: null,
  feeder: 'editor',
  editable: true,
  buttons,
  ...over,
});

const script = (over: Partial<BotScript> = {}): BotScript => ({
  personas: [{ id: 'guest', label: 'Guest', facts: {} }],
  welcome: [
    {
      id: 'guest',
      when: null,
      text: 'chatbot.welcome',
      audiences: ['guest'],
      undecided: [],
      code: [faqButton('shipping'), button('contact')],
      draft: null,
      published: null,
    },
  ],
  scope: { code: [button('orders')], draft: null, published: null },
  cards: [],
  entries: [
    entry('shipping', 'en', [faqButton('returns')]),
    entry('shipping', 'fr', [faqButton('returns')]),
    entry('returns', 'en', [faqButton('shipping')]),
    entry('lonely', 'en', []),
  ],
  checks: { brokenButtons: [], unknownWelcome: [] },
  ...over,
});

describe('sections', () => {
  it('shows every section asked for, in the asked order, but the test', () => {
    expect(shownSections(CHATBOT_CONSOLE_SECTIONS, false)).toEqual([
      'overview',
      'inbox',
      'script',
      'texts',
      'capabilities',
      'history',
    ]);
    expect(shownSections(['history', 'texts', 'inbox'], false)).toEqual(['history', 'texts', 'inbox']);
  });

  it('shows the test only to a tester (`canTest`)', () => {
    expect(shownSections(CHATBOT_CONSOLE_SECTIONS, true)).toEqual([...CHATBOT_CONSOLE_SECTIONS]);
    expect(shownSections(['test'], false)).toEqual([]);
    expect(shownSections(['capabilities', 'test'], true)).toEqual(['capabilities', 'test']);
  });

  it('opens the URL section when shown, else the first', () => {
    expect(openSection('texts', ['inbox', 'texts'])).toBe('texts');
    expect(openSection('script', ['inbox', 'texts'])).toBe('inbox');
    expect(openSection(null, [])).toBeNull();
  });

  it('maps a refusal path to its section', () => {
    expect(issueSection('texts.fr.chatbot.welcome')).toBe('texts');
    expect(issueSection('welcome.pro.0')).toBe('script');
    expect(issueSection('scope.1')).toBe('script');
    expect(issueSection('approval.refund')).toBe('capabilities');
    expect(issueSection(undefined)).toBeNull();
  });
});

describe('applyDraftEdits', () => {
  it('starts a bot without its row from the empty settings', () => {
    expect(DEFAULT_BOT_SETTINGS).toEqual({ disabled: [], approval: {}, texts: {}, retentionDays: null });
    expect(applyDraftEdits(DEFAULT_BOT_SETTINGS, {})).toEqual(DEFAULT_BOT_SETTINGS);
  });

  it('keeps each edit\'s changes when two follow each other', () => {
    const first = applyDraftEdits(DEFAULT_BOT_SETTINGS, { textEdits: [{ language: 'fr', key: 'a', text: 'A' }] });
    const second = applyDraftEdits(first, {
      capabilityEdits: [{ name: 'refund', enabled: false, approval: 'manual' }],
      welcomeEdit: { id: 'guest', actions: [{ name: 'faq' }] },
    });
    expect(second).toEqual({
      disabled: ['refund'],
      approval: { refund: 'manual' },
      texts: { fr: { a: 'A' } },
      retentionDays: null,
      welcome: { guest: [{ name: 'faq' }] },
    });
    // the draft read is never changed
    expect(first).toEqual({ ...DEFAULT_BOT_SETTINGS, texts: { fr: { a: 'A' } } });
    expect(DEFAULT_BOT_SETTINGS).toEqual({ disabled: [], approval: {}, texts: {}, retentionDays: null });
  });

  it('removes a text override with null and drops a language left empty', () => {
    const draft = settings({ texts: { fr: { a: 'A' }, de: { b: 'B', c: 'C' } } });
    expect(
      applyDraftEdits(draft, {
        textEdits: [
          { language: 'fr', key: 'a', text: null },
          { language: 'de', key: 'b', text: null },
          { language: 'de', key: 'd', text: 'D' },
        ],
      }).texts
    ).toEqual({ de: { c: 'C', d: 'D' } });
    // removing an override that is not there changes nothing
    expect(applyDraftEdits(draft, { textEdits: [{ language: 'it', key: 'x', text: null }] }).texts).toEqual(draft.texts);
  });

  it('sets or removes a welcome variant\'s buttons; no variant left: no welcome', () => {
    const draft = settings({ welcome: { guest: [{ name: 'faq' }], pro: [{ name: 'orders' }] } });
    expect(applyDraftEdits(draft, { welcomeEdit: { id: 'guest', actions: null } }).welcome).toEqual({
      pro: [{ name: 'orders' }],
    });
    expect(applyDraftEdits(draft, { welcomeEdit: { id: 'pro', actions: [] } }).welcome).toEqual({
      guest: [{ name: 'faq' }],
      pro: [],
    });
    const alone = settings({ welcome: { guest: [{ name: 'faq' }] } });
    expect(applyDraftEdits(alone, { welcomeEdit: { id: 'guest', actions: null } })).not.toHaveProperty('welcome');
  });

  it('turns a capability on or off once, and sets or removes its approval mode', () => {
    const draft = settings({ disabled: ['x'], approval: { pay: 'manual', refund: 'auto' } });
    const next = applyDraftEdits(draft, {
      capabilityEdits: [
        { name: 'x', enabled: false },
        { name: 'y', enabled: false },
        { name: 'pay', approval: null },
        { name: 'refund', approval: 'manual' },
      ],
    });
    expect(next.disabled).toEqual(['x', 'y']);
    expect(next.approval).toEqual({ refund: 'manual' });
    expect(applyDraftEdits(next, { capabilityEdits: [{ name: 'x', enabled: true }] }).disabled).toEqual(['y']);
    // `enabled` absent: the switch is left as it is
    expect(applyDraftEdits(next, { capabilityEdits: [{ name: 'y', approval: 'auto' }] }).disabled).toEqual(['x', 'y']);
  });

  it('replaces the scope and the retention when given, keeps them otherwise', () => {
    const draft = settings({ scope: [{ name: 'orders' }], retentionDays: 30 });
    expect(applyDraftEdits(draft, {})).toMatchObject({ scope: [{ name: 'orders' }], retentionDays: 30 });
    expect(applyDraftEdits(draft, { scope: null, retentionDays: null })).toMatchObject({ scope: null, retentionDays: null });
    expect(applyDraftEdits(draft, { scope: [], retentionDays: 90 })).toMatchObject({ scope: [], retentionDays: 90 });
  });
});

describe('draftDiff', () => {
  it('counts nothing when the draft is the published settings', () => {
    const same = settings({ texts: { fr: { a: 'A' } }, disabled: ['x'] });
    expect(draftDiff(same, same).total).toBe(0);
  });

  it('counts each changed part against the published settings', () => {
    const published = settings({ texts: { fr: { a: 'A', b: 'B' } }, disabled: ['x'], approval: { pay: 'manual' } });
    const draft = settings({
      texts: { fr: { a: 'A2' }, de: { a: 'A' } },
      disabled: ['y'],
      approval: {},
      welcome: { guest: [{ name: 'faq' }] },
      scope: [],
      retentionDays: 30,
    });
    expect(draftDiff(draft, published)).toEqual({
      texts: 3,
      capabilities: 2,
      approval: 1,
      welcome: 1,
      scope: true,
      retention: true,
      total: 9,
    });
  });

  it('compares with the code defaults when nothing is published', () => {
    expect(draftDiff(settings(), null).total).toBe(0);
    // an editor's mode is a change, even when it matches the code's: the code's may change later
    expect(draftDiff(settings({ approval: { pay: 'auto' } }), null).approval).toBe(1);
    expect(draftDiff(settings({ disabled: ['x'] }), null).capabilities).toBe(1);
  });
});

describe('texts', () => {
  it('reads the pending text cells as edits (an emptied cell removes the override)', () => {
    expect(
      pendingTextEdits({
        [textRowId('fr', 'capability.faq.title')]: { text: 'FAQ' },
        [textRowId('de', 'a|b')]: { text: null },
        [textRowId('en', 'x')]: { other: 'ignored' },
      })
    ).toEqual([
      { language: 'fr', key: 'capability.faq.title', text: 'FAQ' },
      { language: 'de', key: 'a|b', text: null },
    ]);
  });

  it('builds the botTexts query of the filters', () => {
    const base = { search: '  ', show: 'all', language: 'fr', capability: '' } as const;
    expect(textsQuery(base)).toEqual({ limit: 50 });
    expect(textsQuery({ ...base, search: ' hello ', show: 'missing', capability: 'faq' }, 'cursor')).toEqual({
      limit: 50,
      search: 'hello',
      capability: 'faq',
      missing: 'fr',
      startAfter: 'cursor',
    });
    expect(textsQuery({ ...base, show: 'overridden' })).toEqual({ limit: 50, overridden: true });
  });
});

describe('script', () => {
  it('picks one entry per key, in the language shown when it exists', () => {
    const byKey = entriesByKey(script().entries, 'fr');
    expect(byKey.get('shipping')?.entry.language).toBe('fr');
    expect(byKey.get('shipping')?.languages).toEqual(['fr', 'en']);
    expect(byKey.get('returns')?.entry.language).toBe('en');
  });

  it('outlines welcome, scope and entries; a faq button holds its entry, a loop stops', () => {
    const roots = scriptTree(script(), 'en');
    expect(roots.map((root) => root.id)).toEqual([SCRIPT_NODE.welcome('guest'), SCRIPT_NODE.scope, SCRIPT_NODE.entries]);
    const index = indexTree(roots);
    const shipping = SCRIPT_NODE.opened(SCRIPT_NODE.button(SCRIPT_NODE.welcome('guest'), 0));
    const returns = SCRIPT_NODE.opened(SCRIPT_NODE.button(shipping, 0));
    const again = SCRIPT_NODE.opened(SCRIPT_NODE.button(returns, 0));
    expect(index.get(shipping)?.node).toMatchObject({ kind: 'entry', repeated: false });
    expect(index.get(returns)?.node).toMatchObject({ kind: 'entry', repeated: false });
    // shipping again under returns: shown, not opened again
    expect(index.get(again)?.node).toMatchObject({ kind: 'entry', repeated: true });
    expect(index.get(again)?.node.children).toBeUndefined();
    expect(index.get(again)?.ancestors[0]).toBe(SCRIPT_NODE.welcome('guest'));
    expect(index.get(SCRIPT_NODE.entry('lonely'))?.node).toMatchObject({ kind: 'entry' });
  });

  it('keeps the languages the app shows, in the bot\'s order', () => {
    expect(shownLanguages(['en', 'fr', 'ko'], ['fr', 'en'])).toEqual(['en', 'fr']);
    expect(shownLanguages(['en'], ['fr'])).toEqual([]);
  });

  it('keeps the script\'s entries in the app\'s languages only', () => {
    const shown = scriptInLanguages(script(), ['fr']);
    expect(shown.entries.map((e) => `${e.key}/${e.language}`)).toEqual(['shipping/fr']);
    // nothing else changes
    expect(shown.welcome).toEqual(script().welcome);
  });

  it('marks a broken button and every ancestor of it, an entry no button reaches never', () => {
    const roots = scriptTree(script({ entries: [entry('lonely', 'en', [])] }), 'en');
    const index = indexTree(roots);
    expect(scriptNodeNeedsFix(index.get(SCRIPT_NODE.entry('lonely'))!.node)).toBe(false);
    expect(roots.some(scriptNodeNeedsFix)).toBe(false);
    // a broken button marks its owner too
    const broken = scriptTree(script({ scope: { code: [button('gone', { broken: 'capability' })], draft: null, published: null } }), 'en');
    expect(scriptNodeNeedsFix(broken.find((root) => root.id === SCRIPT_NODE.scope)!)).toBe(true);
  });

  it("lists each table's card buttons under the cards root, only when the app has some", () => {
    expect(scriptTree(script(), 'en').some((root) => root.id === SCRIPT_NODE.cards)).toBe(false);
    const card = { table: 'orders', title: 'Orders', buttons: [{ ...button('problem', { broken: 'capability' }), fields: { purchase: 'id' } }] };
    const roots = scriptTree(script({ cards: [card] }), 'en');
    const index = indexTree(roots);
    expect(index.get(SCRIPT_NODE.card('orders'))).toMatchObject({ node: { kind: 'card', card }, ancestors: [SCRIPT_NODE.cards] });
    expect(index.get(SCRIPT_NODE.button(SCRIPT_NODE.card('orders'), 0))?.node).toMatchObject({ kind: 'button', button: { name: 'problem' } });
    // a broken card button marks the cards root
    expect(scriptNodeNeedsFix(roots.find((root) => root.id === SCRIPT_NODE.cards)!)).toBe(true);
  });

  it('shows the draft buttons when the draft replaces them', () => {
    const roots = scriptTree(
      script({ scope: { code: [button('orders')], draft: [button('contact')], published: null } }),
      'en'
    );
    const scope = indexTree(roots).get(SCRIPT_NODE.button(SCRIPT_NODE.scope, 0))?.node;
    expect(scope).toMatchObject({ kind: 'button', owner: SCRIPT_NODE.scope, button: { name: 'contact' } });
  });

  it('maps a broken button to its node: itself when shown, else its owner', () => {
    const s = script({
      scope: { code: [button('orders')], draft: [button('gone')], published: null },
    });
    const node = (at: string) => brokenButtonNode(s, { at, name: 'gone', entry: null, broken: 'capability' }, 'en');
    expect(node('scope.draft.0')).toBe(SCRIPT_NODE.button(SCRIPT_NODE.scope, 0));
    expect(node('scope.code.0')).toBe(SCRIPT_NODE.scope);
    expect(node('welcome.guest.code.1')).toBe(SCRIPT_NODE.button(SCRIPT_NODE.welcome('guest'), 1));
    expect(node('welcome.guest.published.1')).toBe(SCRIPT_NODE.welcome('guest'));
    expect(node('entries.en.returns.0')).toBe(SCRIPT_NODE.button(SCRIPT_NODE.entry('returns'), 0));
    expect(node('entries.fr.shipping.0')).toBe(SCRIPT_NODE.entry('shipping'));
    expect(node('cards.orders.1')).toBe(SCRIPT_NODE.button(SCRIPT_NODE.card('orders'), 1));
    expect(node('welcome.unknown.code.0')).toBeNull();
  });

  it('stores buttons as actions and tells a draft change from the published one', () => {
    expect(toAction(button('contact'))).toEqual({ name: 'contact' });
    expect(toAction(button('faq', { arguments: { entry: 'a' }, title: 'k' }))).toEqual({
      name: 'faq',
      arguments: { entry: 'a' },
      title: 'k',
    });
    expect(buttonsChanged({ code: [button('a')], draft: null, published: null })).toBe(false);
    expect(buttonsChanged({ code: [button('a')], draft: [button('b')], published: null })).toBe(true);
    expect(buttonsChanged({ code: [button('a')], draft: [button('b')], published: [button('b')] })).toBe(false);
  });

  it('moves one item, out of range the same list', () => {
    expect(moveItem(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
    expect(moveItem(['a', 'b', 'c'], 2, 1)).toEqual(['a', 'c', 'b']);
    expect(moveItem(['a', 'b'], 0, 5)).toEqual(['a', 'b']);
  });
});

describe('capabilities', () => {
  it('tells a read, a write, a destructive write', () => {
    expect(capabilityKind({ readOnly: true, destructive: false })).toBe('read');
    expect(capabilityKind({ readOnly: false, destructive: false })).toBe('write');
    expect(capabilityKind({ readOnly: false, destructive: true })).toBe('destructive');
  });
});

describe('capability lists', () => {
  const row = (over: Record<string, unknown>) =>
    ({ name: 'x', origin: 'app', verb: null, table: null, tableTitle: null, when: null, audiences: [], undecided: [], conditions: [], dependsOn: [], chatOnly: false, browser: false, api: false, ...over }) as never;

  it('puts the verbs of a table on its line, the others in the app\'s or the framework\'s list', () => {
    const browse = row({ name: 'browse.orders', verb: 'browse', table: 'orders', tableTitle: 'Orders', origin: 'framework' });
    const get = row({ name: 'get.orders', verb: 'get', table: 'orders', tableTitle: 'Orders', origin: 'framework' });
    const cart = row({ name: 'cart' });
    const faq = row({ name: 'faq', origin: 'framework' });
    const groups = capabilityGroups([browse, cart, get, faq]);
    expect(groups.tables).toEqual([{ table: 'orders', title: 'Orders', cells: { browse, get }, rows: [browse, get] }]);
    expect(groups.actions).toEqual([cart]);
    expect(groups.conversation).toEqual([faq]);
  });

  it('sums who a line is for, an undecided persona only when not decided elsewhere', () => {
    expect(
      audienceSummary([
        row({ when: 'a', audiences: ['pro'], undecided: ['guest'], conditions: ['x'] }),
        row({ when: 'b', audiences: ['guest'], undecided: ['pro'], conditions: ['x', 'y'] }),
      ])
    ).toEqual({ audiences: ['pro', 'guest'], undecided: [], conditions: ['x', 'y'], everyone: false });
    expect(audienceSummary([row({})]).everyone).toBe(true);
  });

  it('tells where a capability is offered', () => {
    expect(capabilityChannels({ browser: true, api: false, chatOnly: false })).toEqual(['button']);
    expect(capabilityChannels({ browser: false, api: true, chatOnly: false })).toEqual(['api']);
    expect(capabilityChannels({ browser: false, api: false, chatOnly: true })).toEqual(['chat']);
    expect(capabilityChannels({ browser: false, api: false, chatOnly: false })).toEqual(['chat', 'api']);
  });
});

describe('settingsChanges', () => {
  it('lists each difference, part by part, from before to after', () => {
    const before = settings({ texts: { fr: { a: 'A', b: 'B' } }, disabled: ['x'], approval: { pay: 'manual' } });
    const after = settings({
      texts: { fr: { a: 'A2' } },
      disabled: ['y'],
      welcome: { guest: [{ name: 'faq' }] },
      retentionDays: 30,
    });
    expect(settingsChanges(before, after)).toEqual([
      { part: 'texts', language: 'fr', key: 'a', before: 'A', after: 'A2' },
      { part: 'texts', language: 'fr', key: 'b', before: 'B', after: null },
      { part: 'welcome', id: 'guest', before: null, after: [{ name: 'faq' }] },
      { part: 'capabilities', name: 'x', before: 'off', after: 'on' },
      { part: 'capabilities', name: 'y', before: 'on', after: 'off' },
      // the editor's mode removed: the code's decides again
      { part: 'approval', name: 'pay', before: 'manual', after: null },
      { part: 'retention', before: null, after: 30 },
    ]);
  });

  it('takes an absent scope as the code\'s, like null, and an empty list as a change', () => {
    expect(settingsChanges(settings({ scope: null }), settings())).toEqual([]);
    expect(settingsChanges(settings(), settings({ scope: [] }))).toEqual([{ part: 'scope', before: null, after: [] }]);
  });

  it('groups a version\'s changes from the published settings by part, the code\'s when none', () => {
    const version = settings({ texts: { de: { a: 'A' } }, approval: { pay: 'manual' } });
    expect(versionChanges({ settings: version, current: version })).toEqual([]);
    expect(versionChanges({ settings: version, current: null }).map((group) => [group.part, group.changes.length])).toEqual([
      ['texts', 1],
      ['approval', 1],
    ]);
  });
});

describe('overview', () => {
  const counts = { conversations: 10, calls: 40, routes: 12, errors: 2, ratingsUp: 6, ratingsDown: 2 };
  const stats = (over: Partial<BotStats> = {}): BotStats => ({
    since: '2026-11-14T00:00:00.000Z',
    until: '2026-12-14T00:00:00.000Z',
    ...counts,
    openReports: 3,
    previous: {
      since: '2026-10-15T00:00:00.000Z',
      until: '2026-11-14T00:00:00.000Z',
      ...counts,
      conversations: 8,
      errors: 0,
      ratingsUp: 0,
      ratingsDown: 0,
    },
    capabilities: [],
    outcomes: [],
    unanswered: [],
    ...over,
  });

  it('measures a change: direction, delta, rounded percent, good news', () => {
    expect(trendOf(12, 8, true)).toEqual({ direction: 'up', delta: 4, percent: 50, good: true });
    expect(trendOf(6, 8, false)).toEqual({ direction: 'down', delta: -2, percent: -25, good: true });
    expect(trendOf(3, 0, false)).toEqual({ direction: 'up', delta: 3, percent: null, good: false });
    expect(trendOf(5, 5, true)).toEqual({ direction: 'flat', delta: 0, percent: 0, good: null });
    expect(trendOf(null, 5, true)).toBeNull();
  });

  it('rates thumbs down among rated answers, none without ratings', () => {
    expect(downRate({ ratingsUp: 6, ratingsDown: 2 })).toBe(25);
    expect(downRate({ ratingsUp: 0, ratingsDown: 0 })).toBeNull();
  });

  it('builds the KPIs in order, open reports without trend', () => {
    const kpis = statsKpis(stats());
    expect(kpis.map((kpi) => [kpi.key, kpi.value, kpi.unit])).toEqual([
      ['conversations', 10, 'count'],
      ['calls', 40, 'count'],
      ['errors', 2, 'count'],
      ['downRate', 25, 'percent'],
      ['openReports', 3, 'count'],
    ]);
    expect(kpis[0]?.trend).toMatchObject({ direction: 'up', percent: 25, good: true });
    expect(kpis[1]?.trend?.direction).toBe('flat');
    expect(kpis[2]?.trend).toMatchObject({ direction: 'up', percent: null, good: false });
    // no rating in the previous period: no rate to compare with
    expect(kpis[3]?.trend).toBeNull();
    expect(kpis[4]?.trend).toBeNull();
  });

  it('keeps the most called capabilities, then the most failing, then by name', () => {
    const rows = [
      { capability: 'b', calls: 5, errors: 0 },
      { capability: 'a', calls: 5, errors: 0 },
      { capability: 'c', calls: 5, errors: 2 },
      { capability: 'd', calls: 9, errors: 0 },
    ];
    expect(topCapabilities(rows, 3).map((row) => row.capability)).toEqual(['d', 'c', 'a']);
  });
});

describe('inbox', () => {
  it('builds the transcript cards from the app\'s capabilities', () => {
    const cardOf = conversationCards([
      { name: 'orders', title: 'My orders', browser: false, readOnly: true },
      { name: 'refund', title: 'Refund', done: 'Refund asked.', browser: false, readOnly: false },
      { name: 'openCart', title: 'Cart', done: null, browser: true, readOnly: true },
    ]);
    expect(cardOf('orders')).toEqual({ title: 'My orders', annotations: { readOnlyHint: true } });
    expect(cardOf('refund')).toEqual({ title: 'Refund', doneText: 'Refund asked.', annotations: { readOnlyHint: false } });
    expect(cardOf('openCart')).toEqual({ title: 'Cart', browser: true, annotations: { readOnlyHint: true } });
    expect(cardOf('unknown')).toBeUndefined();
  });

  it('names a report\'s reason as the app titles it, the raw name once it is no longer offered', () => {
    const oneOf = [{ const: 'damaged', title: 'Damaged' }, { const: 'allergy', title: 'A skin reaction' }];
    const capabilities = [
      { name: 'orders', inputSchema: { type: 'object' } },
      { name: 'problem', inputSchema: { type: 'object', properties: { reason: { oneOf } } } },
    ];
    expect(reasonTitle(capabilities, 'allergy')).toBe('A skin reaction');
    expect(reasonTitle(capabilities, 'return')).toBe('return');
    expect(reasonTitle([], 'damaged')).toBe('damaged');
  });

  it('draws a conversation\'s turns from its `ai_turns` rows', () => {
    const message = { seq: 2, at: '2026-12-01T10:00:01.000Z', role: 'assistant' };
    expect(
      transcriptTurns([
        { id: 't1', seq: 1, at: '2026-12-01T10:00:00.000Z', text: 'hello', capability: null, message: null, rating: null },
        { id: 't2', seq: 2, at: '2026-12-01T10:00:01.000Z', text: null, capability: 'orders', message, rating: 'down' },
        { id: 't3', seq: 3, at: '2026-12-01T10:00:02.000Z', text: 42, capability: 7, message: 'sent', rating: 'meh' },
      ])
    ).toEqual([
      { seq: 1, at: '2026-12-01T10:00:00.000Z', text: 'hello', capability: null, message: null, rating: null },
      { seq: 2, at: '2026-12-01T10:00:01.000Z', text: null, capability: 'orders', message, rating: 'down' },
      // values of another type than stored: none
      { seq: 3, at: '2026-12-01T10:00:02.000Z', text: null, capability: null, message: null, rating: null },
    ]);
  });

  it('fails loud on a turn without its number or time', () => {
    expect(() => transcriptTurns([{ id: 't1', at: '2026-12-01T10:00:00.000Z' }])).toThrow('t1');
    expect(() => transcriptTurns([{ id: 't2', seq: 1 }])).toThrow('t2');
  });

  it('reads the bot\'s conversations, newest first, every filter set a where clause of the one read', () => {
    expect(conversationsQuery('shop', NO_INBOX_FILTERS)).toEqual({
      where: [{ field: 'bot', operator: '==', value: 'shop' }],
      orderBy: [{ field: 'lastAt', direction: 'desc' }],
    });
    expect(
      conversationsQuery(
        'shop',
        {
          from: '2026-12-01',
          to: '2026-12-02',
          rating: 'down',
          capability: 'refund',
          outcome: 'offtopic',
          reported: 'yes',
          search: '  refund ',
        }
      )
    ).toEqual({
      where: [
        { field: 'bot', operator: '==', value: 'shop' },
        // days as the local day's first and last instants, on the last message
        { field: 'lastAt', operator: '>=', value: new Date(2026, 11, 1).toISOString() },
        { field: 'lastAt', operator: '<=', value: new Date(2026, 11, 2, 23, 59, 59, 999).toISOString() },
        { field: 'ratingsDown', operator: '>', value: 0 },
        // over every conversation: the view's columns
        { field: 'capabilities', operator: 'array-contains', value: 'refund' },
        { field: 'outcomes', operator: 'array-contains', value: 'offtopic' },
        { field: 'reports', operator: '>', value: 0 },
        // the text search, trimmed: a part of what was typed or replied, any case
        { field: 'texts', operator: 'contains', value: 'refund' },
      ],
      orderBy: [{ field: 'lastAt', direction: 'desc' }],
    });
    expect(conversationsQuery('shop', { ...NO_INBOX_FILTERS, rating: 'up' }).where).toContainEqual({
      field: 'ratingsUp',
      operator: '>',
      value: 0,
    });
    // without a report
    expect(conversationsQuery('shop', { ...NO_INBOX_FILTERS, reported: 'no' }).where).toContainEqual({
      field: 'reports',
      operator: '==',
      value: 0,
    });
  });

  it('reads the filters a link sets, ignoring unknown values', () => {
    const url = (search: string) => {
      const params = new URLSearchParams(search);
      return (name: string) => params.get(name);
    };
    expect(inboxFiltersOf(url('reported=yes&capability=search'))).toEqual({
      ...NO_INBOX_FILTERS,
      reported: 'yes',
      capability: 'search',
    });
    expect(inboxFiltersOf(url('reported=maybe'))).toEqual(NO_INBOX_FILTERS);
    expect(inboxFiltersOf(url('from=2026-12-01&until=2026-12-02&rating=down&outcome=offtopic'))).toEqual({
      ...NO_INBOX_FILTERS,
      from: '2026-12-01',
      to: '2026-12-02',
      rating: 'down',
      outcome: 'offtopic',
    });
    expect(inboxFiltersOf(url('from=yesterday&rating=meh&outcome=error'))).toEqual(NO_INBOX_FILTERS);
  });

  it('writes the filters back as the URL parameters it reads', () => {
    const filters = { ...NO_INBOX_FILTERS, from: '2026-12-01', to: '2026-12-02', rating: 'up', search: 'x' } as const;
    const params = inboxUrlParams(filters);
    expect(params).toEqual({
      from: '2026-12-01',
      until: '2026-12-02',
      rating: 'up',
      outcome: '',
      reported: '',
      capability: '',
    });
    expect(inboxFiltersOf((name) => params[name] || null)).toEqual({ ...filters, search: '' });
  });

  it('points each KPI tile at what it counts', () => {
    const period = { since: '2026-11-14T12:00:00.000Z', until: '2026-12-14T12:00:00.000Z' };
    expect(kpiTarget('conversations', period)).toEqual({
      section: 'inbox',
      params: { from: '2026-11-14', until: '2026-12-14' },
    });
    expect(kpiTarget('downRate', period).params).toMatchObject({ rating: 'down', from: '2026-11-14' });
    expect(kpiTarget('openReports', period)).toEqual({ section: 'inbox', params: { reported: 'yes' } });
    expect(kpiTarget('calls', period).section).toBe('capabilities');
    expect(kpiTarget('errors', period).section).toBe('capabilities');
  });

  it('counts the filters set and tells an inverted range', () => {
    expect(activeFilters(NO_INBOX_FILTERS)).toBe(0);
    expect(activeFilters({ ...NO_INBOX_FILTERS, search: ' ', rating: 'up' })).toBe(1);
    expect(rangeInverted({ from: '2026-12-02', to: '2026-12-01' })).toBe(true);
    expect(rangeInverted({ from: '2026-12-01', to: '2026-12-01' })).toBe(false);
    expect(rangeInverted({ from: '2026-12-02', to: '' })).toBe(false);
  });
});

