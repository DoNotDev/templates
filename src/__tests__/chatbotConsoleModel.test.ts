/**
 * @fileoverview The bot console's pure rules
 * @description An edit merged into the whole draft the `ai_bots` CRUD saves
 * (`applyDraftEdits` over `DEFAULT_BOT_SETTINGS`), the draft's difference from the
 * published settings, the Edit view's tab of a refusal, the texts' filters and query, the script as
 * visitors get it, its outline and its checks' nodes, button lists, the actions' figures, the
 * Review view: a conversation's cards and transcript turns from its `ai_turns` rows, the filters
 * (the text search included) as the one `ai_conversations` view query.
 */

import { describe, expect, it } from 'vitest';

import { DEFAULT_BOT_SETTINGS } from '@donotdev/core';
import type {
  BotScript,
  BotSettings,
  BotStats,
  ScriptButton,
  ScriptEntry,
} from '@donotdev/core';

import {
  activeFilters,
  applyDraftEdits,
  brokenButtonNode,
  buttonsChanged,
  audienceSummary,
  capabilityGroups,
  capabilityKind,
  conversationCards,
  conversationsQuery,
  entriesByKey,
  inboxFiltersOf,
  indexTree,
  issueTab,
  moveItem,
  NO_INBOX_FILTERS,
  rangeInverted,
  publishedScript,
  reasonTitle,
  SCRIPT_NODE,
  scriptInLanguages,
  scriptNodeNeedsFix,
  scriptTree,
  settingsChanges,
  shownLanguages,
  statsKpis,
  textFiltersOf,
  textsQuery,
  toAction,
  topCapabilities,
  transcriptTurns,
  trendOf,
  typedOnly,
  versionChanges,
} from '../chatbot/consoleModel';

const settings = (over: Partial<BotSettings> = {}): BotSettings => ({
  disabled: [],
  approval: {},
  texts: {},
  retentionDays: null,
  ...over,
});

const button = (
  name: string,
  over: Partial<ScriptButton> = {}
): ScriptButton => ({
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

const entry = (
  key: string,
  language: string,
  buttons: ScriptButton[] = [],
  over: Partial<ScriptEntry> = {}
): ScriptEntry => ({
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

/** Reads a parameter of a query string, as the pages do. */
const url = (search: string) => {
  const params = new URLSearchParams(search);
  return (name: string) => params.get(name);
};

describe('issueTab', () => {
  it('maps a refusal path to the tab that fixes it', () => {
    expect(issueTab('texts.fr.greeting')).toBe('texts');
    expect(issueTab('welcome.pro.0')).toBe('buttons');
    expect(issueTab('scope.1')).toBe('buttons');
    expect(issueTab('approval.refund')).toBe('actions');
    expect(issueTab('disabled.0')).toBe('actions');
    expect(issueTab(undefined)).toBeNull();
  });
});

describe('applyDraftEdits', () => {
  it('starts a bot without its row from the empty settings', () => {
    expect(DEFAULT_BOT_SETTINGS).toEqual({
      disabled: [],
      approval: {},
      texts: {},
      retentionDays: null,
    });
    expect(applyDraftEdits(DEFAULT_BOT_SETTINGS, {})).toEqual(
      DEFAULT_BOT_SETTINGS
    );
  });

  it("keeps each edit's changes when two follow each other", () => {
    const first = applyDraftEdits(DEFAULT_BOT_SETTINGS, {
      scope: [{ name: 'orders' }],
      textEdits: [{ language: 'fr', key: 'a', text: 'A' }],
    });
    const second = applyDraftEdits(first, {
      capabilityEdits: [{ name: 'refund', enabled: false, approval: 'manual' }],
      welcomeEdit: { id: 'guest', actions: [{ name: 'faq' }] },
    });
    expect(second).toEqual({
      disabled: ['refund'],
      approval: { refund: 'manual' },
      texts: { fr: { a: 'A' } },
      scope: [{ name: 'orders' }],
      retentionDays: null,
      welcome: { guest: [{ name: 'faq' }] },
    });
    expect(first).toEqual({
      ...DEFAULT_BOT_SETTINGS,
      texts: { fr: { a: 'A' } },
      scope: [{ name: 'orders' }],
    });
    expect(DEFAULT_BOT_SETTINGS).toEqual({
      disabled: [],
      approval: {},
      texts: {},
      retentionDays: null,
    });
  });

  it("sets or removes a welcome variant's buttons; no variant left: no welcome", () => {
    const draft = settings({
      welcome: { guest: [{ name: 'faq' }], pro: [{ name: 'orders' }] },
    });
    expect(
      applyDraftEdits(draft, { welcomeEdit: { id: 'guest', actions: null } })
        .welcome
    ).toEqual({
      pro: [{ name: 'orders' }],
    });
    expect(
      applyDraftEdits(draft, { welcomeEdit: { id: 'pro', actions: [] } })
        .welcome
    ).toEqual({
      guest: [{ name: 'faq' }],
      pro: [],
    });
    const alone = settings({ welcome: { guest: [{ name: 'faq' }] } });
    expect(
      applyDraftEdits(alone, { welcomeEdit: { id: 'guest', actions: null } })
    ).not.toHaveProperty('welcome');
  });

  it('turns a capability on or off once, and sets or removes its approval mode', () => {
    const draft = settings({
      disabled: ['x'],
      approval: { pay: 'manual', refund: 'auto' },
    });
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
    expect(
      applyDraftEdits(next, { capabilityEdits: [{ name: 'x', enabled: true }] })
        .disabled
    ).toEqual(['y']);
    expect(
      applyDraftEdits(next, {
        capabilityEdits: [{ name: 'y', approval: 'auto' }],
      }).disabled
    ).toEqual(['x', 'y']);
  });

  it('replaces the scope and the retention when given, keeps them otherwise', () => {
    const draft = settings({ scope: [{ name: 'orders' }], retentionDays: 30 });
    expect(applyDraftEdits(draft, {})).toMatchObject({
      scope: [{ name: 'orders' }],
      retentionDays: 30,
    });
    expect(
      applyDraftEdits(draft, { scope: null, retentionDays: null })
    ).toMatchObject({ scope: null, retentionDays: null });
    expect(
      applyDraftEdits(draft, { scope: [], retentionDays: 90 })
    ).toMatchObject({ scope: [], retentionDays: 90 });
  });
});

describe('texts', () => {
  it('removes a text override with null and drops a language left empty', () => {
    const texts = { fr: { a: 'A' }, de: { b: 'B', c: 'C' } };
    const draft = settings({ texts });
    expect(
      applyDraftEdits(draft, {
        textEdits: [
          { language: 'fr', key: 'a', text: null },
          { language: 'de', key: 'b', text: null },
          { language: 'de', key: 'd', text: 'D' },
        ],
      }).texts
    ).toEqual({ de: { c: 'C', d: 'D' } });
    expect(texts).toEqual({ fr: { a: 'A' }, de: { b: 'B', c: 'C' } });
    expect(
      applyDraftEdits(draft, {
        textEdits: [{ language: 'it', key: 'x', text: null }],
      }).texts
    ).toEqual(texts);
  });

  it('reads the filters of the URL, the page language when none is named', () => {
    expect(textFiltersOf(url(''), 'en')).toEqual({
      search: '',
      show: 'all',
      language: 'en',
      capability: '',
    });
    expect(
      textFiltersOf(url('q=hi&show=missing&lang=fr&capability=faq'), 'en')
    ).toEqual({
      search: 'hi',
      show: 'missing',
      language: 'fr',
      capability: 'faq',
    });
    expect(textFiltersOf(url('show=nope'), 'en').show).toBe('all');
  });

  it('builds the botTexts query of the filters', () => {
    const base = {
      search: '  ',
      show: 'all',
      language: 'fr',
      capability: '',
    } as const;
    expect(textsQuery(base)).toEqual({ limit: 50 });
    expect(
      textsQuery(
        { ...base, search: ' hello ', show: 'missing', capability: 'faq' },
        'cursor'
      )
    ).toEqual({
      limit: 50,
      search: 'hello',
      capability: 'faq',
      missing: 'fr',
      startAfter: 'cursor',
    });
    expect(textsQuery({ ...base, show: 'overridden' })).toEqual({
      limit: 50,
      overridden: true,
    });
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
    expect(roots.map((root) => root.id)).toEqual([
      SCRIPT_NODE.welcome('guest'),
      SCRIPT_NODE.scope,
      SCRIPT_NODE.entries,
    ]);
    const index = indexTree(roots);
    const shipping = SCRIPT_NODE.opened(
      SCRIPT_NODE.button(SCRIPT_NODE.welcome('guest'), 0)
    );
    const returns = SCRIPT_NODE.opened(SCRIPT_NODE.button(shipping, 0));
    const again = SCRIPT_NODE.opened(SCRIPT_NODE.button(returns, 0));
    expect(index.get(shipping)?.node).toMatchObject({
      kind: 'entry',
      repeated: false,
    });
    expect(index.get(returns)?.node).toMatchObject({
      kind: 'entry',
      repeated: false,
    });
    expect(index.get(again)?.node).toMatchObject({
      kind: 'entry',
      repeated: true,
    });
    expect(index.get(again)?.node.children).toBeUndefined();
    expect(index.get(again)?.ancestors[0]).toBe(SCRIPT_NODE.welcome('guest'));
    expect(index.get(SCRIPT_NODE.entry('lonely'))?.node).toMatchObject({
      kind: 'entry',
    });
  });

  it("keeps the languages the app shows, in the bot's order", () => {
    expect(shownLanguages(['en', 'fr', 'ko'], ['fr', 'en'])).toEqual([
      'en',
      'fr',
    ]);
    expect(shownLanguages(['en'], ['fr'])).toEqual([]);
  });

  it("keeps the script's entries in the app's languages only", () => {
    const shown = scriptInLanguages(script(), ['fr']);
    expect(shown.entries.map((e) => `${e.key}/${e.language}`)).toEqual([
      'shipping/fr',
    ]);
    expect(shown.welcome).toEqual(script().welcome);
  });

  it('marks a broken button and every ancestor of it, an entry no button reaches never', () => {
    const roots = scriptTree(
      script({ entries: [entry('lonely', 'en', [])] }),
      'en'
    );
    const index = indexTree(roots);
    expect(
      scriptNodeNeedsFix(index.get(SCRIPT_NODE.entry('lonely'))!.node)
    ).toBe(false);
    expect(roots.some(scriptNodeNeedsFix)).toBe(false);
    const broken = scriptTree(
      script({
        scope: {
          code: [button('gone', { broken: 'capability' })],
          draft: null,
          published: null,
        },
      }),
      'en'
    );
    expect(
      scriptNodeNeedsFix(broken.find((root) => root.id === SCRIPT_NODE.scope)!)
    ).toBe(true);
  });

  it("lists each table's card buttons under the cards root, only when the app has some", () => {
    expect(
      scriptTree(script(), 'en').some((root) => root.id === SCRIPT_NODE.cards)
    ).toBe(false);
    const card = {
      table: 'orders',
      title: 'Orders',
      buttons: [
        {
          ...button('problem', { broken: 'capability' }),
          fields: { purchase: 'id' },
        },
      ],
    };
    const roots = scriptTree(script({ cards: [card] }), 'en');
    const index = indexTree(roots);
    expect(index.get(SCRIPT_NODE.card('orders'))).toMatchObject({
      node: { kind: 'card', card },
      ancestors: [SCRIPT_NODE.cards],
    });
    expect(
      index.get(SCRIPT_NODE.button(SCRIPT_NODE.card('orders'), 0))?.node
    ).toMatchObject({ kind: 'button', button: { name: 'problem' } });
    expect(
      scriptNodeNeedsFix(roots.find((root) => root.id === SCRIPT_NODE.cards)!)
    ).toBe(true);
  });

  it('shows the draft buttons when the draft replaces them', () => {
    const roots = scriptTree(
      script({
        scope: {
          code: [button('orders')],
          draft: [button('contact')],
          published: null,
        },
      }),
      'en'
    );
    const scope = indexTree(roots).get(
      SCRIPT_NODE.button(SCRIPT_NODE.scope, 0)
    )?.node;
    expect(scope).toMatchObject({
      kind: 'button',
      owner: SCRIPT_NODE.scope,
      button: { name: 'contact' },
    });
  });

  it('shows an admin the published buttons, never the draft', () => {
    const live = publishedScript(
      script({
        welcome: [
          {
            ...script().welcome[0]!,
            draft: [button('draft')],
            published: [button('live')],
          },
        ],
        scope: {
          code: [button('orders')],
          draft: [button('contact')],
          published: null,
        },
      })
    );
    expect(live.welcome[0]?.draft).toEqual([button('live')]);
    expect(live.scope.draft).toBeNull();
    expect(buttonsChanged(live.scope)).toBe(false);
  });

  it('maps a broken button to its node: itself when shown, else its owner', () => {
    const s = script({
      scope: {
        code: [button('orders')],
        draft: [button('gone')],
        published: null,
      },
    });
    const node = (at: string) =>
      brokenButtonNode(
        s,
        { at, name: 'gone', entry: null, broken: 'capability' },
        'en'
      );
    expect(node('scope.draft.0')).toBe(
      SCRIPT_NODE.button(SCRIPT_NODE.scope, 0)
    );
    expect(node('scope.code.0')).toBe(SCRIPT_NODE.scope);
    expect(node('welcome.guest.code.1')).toBe(
      SCRIPT_NODE.button(SCRIPT_NODE.welcome('guest'), 1)
    );
    expect(node('welcome.guest.published.1')).toBe(
      SCRIPT_NODE.welcome('guest')
    );
    expect(node('entries.en.returns.0')).toBe(
      SCRIPT_NODE.button(SCRIPT_NODE.entry('returns'), 0)
    );
    expect(node('entries.fr.shipping.0')).toBe(SCRIPT_NODE.entry('shipping'));
    expect(node('cards.orders.1')).toBe(
      SCRIPT_NODE.button(SCRIPT_NODE.card('orders'), 1)
    );
    expect(node('welcome.unknown.code.0')).toBeNull();
  });

  it('stores buttons as actions and tells a draft change from the published one', () => {
    expect(toAction(button('contact'))).toEqual({ name: 'contact' });
    expect(
      toAction(button('faq', { arguments: { entry: 'a' }, title: 'k' }))
    ).toEqual({
      name: 'faq',
      arguments: { entry: 'a' },
      title: 'k',
    });
    expect(
      buttonsChanged({ code: [button('a')], draft: null, published: null })
    ).toBe(false);
    expect(
      buttonsChanged({
        code: [button('a')],
        draft: [button('b')],
        published: null,
      })
    ).toBe(true);
    expect(
      buttonsChanged({
        code: [button('a')],
        draft: [button('b')],
        published: [button('b')],
      })
    ).toBe(false);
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
    expect(capabilityKind({ readOnly: false, destructive: false })).toBe(
      'write'
    );
    expect(capabilityKind({ readOnly: false, destructive: true })).toBe(
      'destructive'
    );
  });
});

describe('capability lists', () => {
  const row = (over: Record<string, unknown>) =>
    ({
      name: 'x',
      origin: 'app',
      verb: null,
      table: null,
      tableTitle: null,
      when: null,
      audiences: [],
      undecided: [],
      conditions: [],
      dependsOn: [],
      browser: false,
      startedBy: ['text', 'button', 'call'],
      ...over,
    }) as never;

  it("puts the verbs of a table on its line, the others in the app's or the framework's list", () => {
    const browse = row({
      name: 'browse.orders',
      verb: 'browse',
      table: 'orders',
      tableTitle: 'Orders',
      origin: 'framework',
    });
    const get = row({
      name: 'get.orders',
      verb: 'get',
      table: 'orders',
      tableTitle: 'Orders',
      origin: 'framework',
    });
    const cart = row({ name: 'cart' });
    const faq = row({ name: 'faq', origin: 'framework' });
    const groups = capabilityGroups([browse, cart, get, faq]);
    expect(groups.tables).toEqual([
      {
        table: 'orders',
        title: 'Orders',
        cells: { browse, get },
        rows: [browse, get],
      },
    ]);
    expect(groups.actions).toEqual([cart]);
    expect(groups.conversation).toEqual([faq]);
  });

  it('sums who a line is for, an undecided persona only when not decided elsewhere', () => {
    expect(
      audienceSummary([
        row({
          when: 'a',
          audiences: ['pro'],
          undecided: ['guest'],
          conditions: ['x'],
        }),
        row({
          when: 'b',
          audiences: ['guest'],
          undecided: ['pro'],
          conditions: ['x', 'y'],
        }),
      ])
    ).toEqual({
      audiences: ['pro', 'guest'],
      undecided: [],
      conditions: ['x', 'y'],
      everyone: false,
    });
    expect(audienceSummary([row({})]).everyone).toBe(true);
  });
});

describe('settingsChanges', () => {
  it('lists each difference, part by part, from before to after', () => {
    const before = settings({
      disabled: ['x'],
      approval: { pay: 'manual' },
      texts: { fr: { a: 'A' } },
    });
    const after = settings({
      disabled: ['y'],
      texts: { en: { b: 'B' } },
      welcome: { guest: [{ name: 'faq' }] },
      retentionDays: 30,
    });
    expect(settingsChanges(before, after)).toEqual([
      { part: 'texts', language: 'en', key: 'b', before: null, after: 'B' },
      { part: 'texts', language: 'fr', key: 'a', before: 'A', after: null },
      { part: 'welcome', id: 'guest', before: null, after: [{ name: 'faq' }] },
      { part: 'capabilities', name: 'x', before: 'off', after: 'on' },
      { part: 'capabilities', name: 'y', before: 'on', after: 'off' },
      { part: 'approval', name: 'pay', before: 'manual', after: null },
      { part: 'retention', before: null, after: 30 },
    ]);
  });

  it("takes an absent scope as the code's, like null, and an empty list as a change", () => {
    expect(settingsChanges(settings({ scope: null }), settings())).toEqual([]);
    expect(settingsChanges(settings(), settings({ scope: [] }))).toEqual([
      { part: 'scope', before: null, after: [] },
    ]);
  });

  it("groups a version's changes from the published settings by part, the code's when none", () => {
    const version = settings({ disabled: ['x'], approval: { pay: 'manual' } });
    expect(versionChanges({ settings: version, current: version })).toEqual([]);
    expect(
      versionChanges({ settings: version, current: null }).map((group) => [
        group.part,
        group.changes.length,
      ])
    ).toEqual([
      ['capabilities', 1],
      ['approval', 1],
    ]);
  });
});

describe('overview', () => {
  const counts = {
    conversations: 10,
    calls: 40,
    routes: 12,
    errors: 2,
    ratingsUp: 6,
    ratingsDown: 2,
  };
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
    expect(trendOf(12, 8, true)).toEqual({
      direction: 'up',
      delta: 4,
      percent: 50,
      good: true,
    });
    expect(trendOf(6, 8, false)).toEqual({
      direction: 'down',
      delta: -2,
      percent: -25,
      good: true,
    });
    expect(trendOf(3, 0, false)).toEqual({
      direction: 'up',
      delta: 3,
      percent: null,
      good: false,
    });
    expect(trendOf(5, 5, true)).toEqual({
      direction: 'flat',
      delta: 0,
      percent: 0,
      good: null,
    });
    expect(trendOf(null, 5, true)).toBeNull();
  });

  it('builds the actions run and their errors, fewer errors being good news', () => {
    const kpis = statsKpis(stats());
    expect(kpis.map((kpi) => [kpi.key, kpi.value])).toEqual([
      ['calls', 40],
      ['errors', 2],
    ]);
    expect(kpis[0]?.trend?.direction).toBe('flat');
    expect(kpis[1]?.trend).toMatchObject({
      direction: 'up',
      percent: null,
      good: false,
    });
  });

  it('keeps the most called capabilities, then the most failing, then by name', () => {
    const rows = [
      { capability: 'b', calls: 5, errors: 0 },
      { capability: 'a', calls: 5, errors: 0 },
      { capability: 'c', calls: 5, errors: 2 },
      { capability: 'd', calls: 9, errors: 0 },
    ];
    expect(topCapabilities(rows, 3).map((row) => row.capability)).toEqual([
      'd',
      'c',
      'a',
    ]);
  });
});

describe('inbox', () => {
  it("builds the transcript cards from the app's capabilities", () => {
    const cardOf = conversationCards([
      { name: 'orders', title: 'My orders', browser: false, readOnly: true },
      {
        name: 'refund',
        title: 'Refund',
        done: 'Refund asked.',
        browser: false,
        readOnly: false,
      },
      {
        name: 'openCart',
        title: 'Cart',
        done: null,
        browser: true,
        readOnly: true,
      },
    ]);
    expect(cardOf('orders')).toEqual({
      title: 'My orders',
      annotations: { readOnlyHint: true },
    });
    expect(cardOf('refund')).toEqual({
      title: 'Refund',
      doneText: 'Refund asked.',
      annotations: { readOnlyHint: false },
    });
    expect(cardOf('openCart')).toEqual({
      title: 'Cart',
      browser: true,
      annotations: { readOnlyHint: true },
    });
    expect(cardOf('unknown')).toBeUndefined();
  });

  it("names a report's reason as the app titles it, the raw name once it is no longer offered", () => {
    const oneOf = [
      { const: 'damaged', title: 'Damaged' },
      { const: 'allergy', title: 'A skin reaction' },
    ];
    const capabilities = [
      { name: 'orders', inputSchema: { type: 'object' } },
      {
        name: 'problem',
        inputSchema: { type: 'object', properties: { reason: { oneOf } } },
      },
    ];
    expect(reasonTitle(capabilities, 'allergy')).toBe('A skin reaction');
    expect(reasonTitle(capabilities, 'return')).toBe('return');
    expect(reasonTitle([], 'damaged')).toBe('damaged');
  });

  it("draws a conversation's turns from its `ai_turns` rows", () => {
    const message = {
      seq: 2,
      at: '2026-12-01T10:00:01.000Z',
      role: 'assistant',
    };
    expect(
      transcriptTurns([
        {
          id: 't1',
          seq: 1,
          at: '2026-12-01T10:00:00.000Z',
          text: 'hello',
          capability: null,
          message: null,
          rating: null,
        },
        {
          id: 't2',
          seq: 2,
          at: '2026-12-01T10:00:01.000Z',
          text: null,
          capability: 'orders',
          message,
          rating: 'down',
        },
        {
          id: 't3',
          seq: 3,
          at: '2026-12-01T10:00:02.000Z',
          text: 42,
          capability: 7,
          message: 'sent',
          rating: 'meh',
        },
      ])
    ).toEqual([
      {
        seq: 1,
        at: '2026-12-01T10:00:00.000Z',
        text: 'hello',
        capability: null,
        message: null,
        rating: null,
      },
      {
        seq: 2,
        at: '2026-12-01T10:00:01.000Z',
        text: null,
        capability: 'orders',
        message,
        rating: 'down',
      },
      {
        seq: 3,
        at: '2026-12-01T10:00:02.000Z',
        text: null,
        capability: null,
        message: null,
        rating: null,
      },
    ]);
  });

  it('fails loud on a turn without its number or time', () => {
    expect(() =>
      transcriptTurns([{ id: 't1', at: '2026-12-01T10:00:00.000Z' }])
    ).toThrow('t1');
    expect(() => transcriptTurns([{ id: 't2', seq: 1 }])).toThrow('t2');
  });

  it("reads the bot's conversations, newest first, every filter set a where clause of the one read", () => {
    expect(conversationsQuery('shop', NO_INBOX_FILTERS)).toEqual({
      where: [
        { field: 'bot', operator: '==', value: 'shop' },
        { field: 'routes', operator: '>', value: 0 },
      ],
      orderBy: [{ field: 'lastAt', direction: 'desc' }],
    });
    expect(
      conversationsQuery('shop', {
        from: '2026-12-01',
        to: '2026-12-02',
        rating: 'down',
        capability: 'refund',
        outcome: 'offtopic',
        reported: 'yes',
        clicks: '',
        search: '  refund ',
      })
    ).toEqual({
      where: [
        { field: 'bot', operator: '==', value: 'shop' },
        {
          field: 'lastAt',
          operator: '>=',
          value: new Date(2026, 11, 1).toISOString(),
        },
        {
          field: 'lastAt',
          operator: '<=',
          value: new Date(2026, 11, 2, 23, 59, 59, 999).toISOString(),
        },
        { field: 'ratingsDown', operator: '>', value: 0 },
        { field: 'capabilities', operator: 'array-contains', value: 'refund' },
        { field: 'outcomes', operator: 'array-contains', value: 'offtopic' },
        { field: 'reports', operator: '>', value: 0 },
        { field: 'texts', operator: 'contains', value: 'refund' },
      ],
      orderBy: [{ field: 'lastAt', direction: 'desc' }],
    });
    expect(
      conversationsQuery('shop', { ...NO_INBOX_FILTERS, rating: 'up' }).where
    ).toContainEqual({
      field: 'ratingsUp',
      operator: '>',
      value: 0,
    });
    expect(
      conversationsQuery('shop', { ...NO_INBOX_FILTERS, reported: 'no' }).where
    ).toContainEqual({
      field: 'reports',
      operator: '==',
      value: 0,
    });
  });

  it('reads the filters a link sets, ignoring unknown values', () => {
    expect(inboxFiltersOf(url('reported=yes&capability=search'))).toEqual({
      ...NO_INBOX_FILTERS,
      reported: 'yes',
      capability: 'search',
    });
    expect(inboxFiltersOf(url('reported=maybe'))).toEqual(NO_INBOX_FILTERS);
    expect(
      inboxFiltersOf(
        url(
          'from=2026-12-01&until=2026-12-02&rating=down&outcome=offtopic&clicks=yes&search=x'
        )
      )
    ).toEqual({
      ...NO_INBOX_FILTERS,
      from: '2026-12-01',
      to: '2026-12-02',
      rating: 'down',
      outcome: 'offtopic',
      clicks: 'yes',
      search: 'x',
    });
    expect(
      inboxFiltersOf(url('from=yesterday&rating=meh&outcome=error'))
    ).toEqual(NO_INBOX_FILTERS);
  });

  it('leaves out click-only conversations until a filter may ask for one', () => {
    expect(typedOnly(NO_INBOX_FILTERS)).toBe(true);
    expect(
      typedOnly({ ...NO_INBOX_FILTERS, from: '2026-12-01', search: 'x' })
    ).toBe(true);
    expect(typedOnly({ ...NO_INBOX_FILTERS, clicks: 'yes' })).toBe(false);
    expect(typedOnly({ ...NO_INBOX_FILTERS, capability: 'refund' })).toBe(
      false
    );
    expect(typedOnly({ ...NO_INBOX_FILTERS, rating: 'down' })).toBe(false);
  });

  it('counts the filters set and tells an inverted range', () => {
    expect(activeFilters(NO_INBOX_FILTERS)).toBe(0);
    expect(
      activeFilters({ ...NO_INBOX_FILTERS, search: ' ', rating: 'up' })
    ).toBe(1);
    expect(rangeInverted({ from: '2026-12-02', to: '2026-12-01' })).toBe(true);
    expect(rangeInverted({ from: '2026-12-01', to: '2026-12-01' })).toBe(false);
    expect(rangeInverted({ from: '2026-12-02', to: '' })).toBe(false);
  });
});
