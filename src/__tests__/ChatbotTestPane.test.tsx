// @vitest-environment happy-dom
/**
 * @fileoverview The Edit page's test chat (decision 2026-12-13-ai-admin-console D7, D19)
 * @description The test transport adds the admin's test mode to every `list`, `route` and call
 * and records each turn's `_meta.debug` (an opening once, a failure with its code); a browser
 * button pressed in a test is recorded, never run. The pane offers « View as » (yourself and the
 * app's personas from `botCapabilities`), the settings tested (draft, published) and « New
 * conversation », all in the URL, each starting a store of its own configured with that test mode; the debug
 * panel shows a turn's router pick and candidates, text keys (a count, the list collapsed), rules,
 * and a blocked write.
 */

import { act, fireEvent, render, screen } from '@testing-library/react';
import { createElement, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type {
  AITestDebug,
  AITestMode,
  CapabilityCall,
  CapabilityResult,
  ListRequest,
  ListResult,
  RouteRequest,
  RouteResult,
} from '@donotdev/core';

const hoisted = vi.hoisted(() => {
  class FakeDoNotDevError extends Error {
    details?: Record<string, unknown>;
    constructor(message: string, details?: Record<string, unknown>) {
      super(message);
      this.details = details;
    }
  }
  return {
    FakeDoNotDevError,
    /** Each store the pane built: its configured services and whether it was opened. */
    stores: [] as { deps: unknown; opened: number }[],
    /** Each transport the pane asked for: the function name. */
    functions: [] as (string | undefined)[],
    selectOptions: [] as { value: string; label: string }[][],
    selectChange: null as null | ((value: string) => void),
    toggleChange: null as null | ((value: string) => void),
    /** The page's query string, and the hooks reading it. */
    search: '',
    listeners: new Set<() => void>(),
  };
});

vi.mock('@donotdev/core', () => ({
  useTranslation: () => ({
    t: (key: string, options?: Record<string, unknown>) =>
      options ? `${key}:${JSON.stringify(options)}` : key,
    language: 'en',
  }),
  DoNotDevError: hoisted.FakeDoNotDevError,
  ERROR_CODES: { PERMISSION_DENIED: 'permission-denied' },
}));

vi.mock('@donotdev/components', () => {
  const box = (p: {
    title?: ReactNode;
    label?: ReactNode;
    trigger?: ReactNode;
    children?: ReactNode;
  }) =>
    createElement(
      'div',
      null,
      p.title ?? null,
      p.label ?? null,
      p.trigger ?? null,
      p.children ?? null
    );
  const Button = (p: { children?: ReactNode; onClick?: () => void }) =>
    createElement('button', { onClick: p.onClick }, p.children ?? null);
  const Select = (p: {
    label?: ReactNode;
    options: { value: string; label: string }[];
    onValueChange: (v: string) => void;
  }) => {
    hoisted.selectOptions.push(p.options);
    hoisted.selectChange = p.onValueChange;
    return box(p);
  };
  const ToggleGroup = (p: {
    items: { value: string; label: string }[];
    value: string;
    onValueChange: (v: string) => void;
  }) => {
    hoisted.toggleChange = p.onValueChange;
    return createElement(
      'div',
      null,
      ...p.items.map((item) =>
        createElement(
          'span',
          { key: item.value },
          `${item.label}${item.value === p.value ? ':on' : ''}`
        )
      )
    );
  };
  const DescriptionList = (p: {
    items: { label: string; value: ReactNode }[];
  }) =>
    createElement(
      'dl',
      null,
      ...p.items.map((item) =>
        createElement('div', { key: item.label }, `${item.label}=`, item.value)
      )
    );
  const JsonViewer = (p: { data: unknown }) =>
    createElement('pre', null, JSON.stringify(p.data));
  const names = [
    'Alert',
    'Badge',
    'Card',
    'Collapsible',
    'Grid',
    'Skeleton',
    'Spinner',
    'Stack',
    'Text',
  ];
  return {
    ...Object.fromEntries(names.map((name) => [name, box])),
    Button,
    DescriptionList,
    JsonViewer,
    Select,
    ToggleGroup,
  };
});

vi.mock('@donotdev/ui', () => ({
  useQueryParams: () => {
    const search = useSyncExternalStore(
      (listener) => {
        hoisted.listeners.add(listener);
        return () => hoisted.listeners.delete(listener);
      },
      () => hoisted.search
    );
    return {
      query: new URLSearchParams(search),
      setQueries: (changes: Record<string, string | null>) => {
        const next = new URLSearchParams(hoisted.search);
        for (const [key, value] of Object.entries(changes)) {
          if (value === null) next.delete(key);
          else next.set(key, value);
        }
        hoisted.search = next.toString();
        for (const listener of hoisted.listeners) listener();
      },
    };
  },
}));

vi.mock('../chatbot/BotConsole', () => ({
  useBotConsole: () => ({ functionName: 'ai-admin' }),
}));

vi.mock('../chatbot/aiTestImports', () => ({
  ChatbotRuntimeProvider: (p: { children?: ReactNode }) => p.children,
  InlineChatPanel: () => createElement('div', null, 'inline-panel'),
  chatbotRuntimeOf: (store: unknown) => ({ store }),
  createCallableTransport: (functionName?: string) => {
    hoisted.functions.push(functionName);
    return SERVER;
  },
  createChatbotStore: () => {
    const entry = { deps: null as unknown, opened: 0 };
    hoisted.stores.push(entry);
    const state = {
      configure: (deps: unknown) => {
        entry.deps = deps;
      },
      open: async () => {
        entry.opened += 1;
      },
    };
    return { getState: () => state };
  },
}));

/** The app's personas, as `botCapabilities` gives them. */
const PERSONAS = [
  { id: 'guest', label: 'Guest' },
  { id: 'pro', label: 'Professional' },
];

const DEBUG: AITestDebug = {
  persona: 'pro',
  settings: 'draft',
  capabilities: [
    { name: 'search', when: null, disabled: false, allowed: true },
    { name: 'proOrder', when: 'can:pro', disabled: false, allowed: false },
    { name: 'refund', when: null, disabled: true, allowed: false },
  ],
  texts: ['welcome.pro', 'router.offtopic'],
  route: {
    candidates: ['search', 'proOrder'],
    pick: { target: 'search', confidence: 0.82 },
  },
};

/** What the wrapped server answers, and what it received. */
const sent = {
  lists: [] as ListRequest[],
  routes: [] as RouteRequest[],
  calls: [] as {
    name: string;
    body: CapabilityCall;
    key: string | undefined;
  }[],
};
const SERVER = {
  list: async (request: ListRequest): Promise<ListResult> => {
    sent.lists.push(request);
    return {
      contextId: 'ctx',
      capabilities: [],
      welcome: { text: 'Hi', actions: [] },
      typing: true,
      settings: {
        invalidAnswerLimit: 3,
        textMax: 300,
        historyItemsMax: 3,
        historyTextMax: 100,
        formats: {},
      },
      _meta: { debug: { ...DEBUG, welcome: 'pro' } },
    };
  },
  route: async (request: RouteRequest): Promise<RouteResult> => {
    sent.routes.push(request);
    return {
      outcome: 'capability',
      name: 'search',
      confidence: 0.82,
      _meta: { seq: 1, debug: DEBUG },
    };
  },
  call: async (
    name: string,
    body: CapabilityCall,
    key?: string
  ): Promise<CapabilityResult> => {
    sent.calls.push({ name, body, key });
    if (name === 'refused')
      throw new hoisted.FakeDoNotDevError('refused', {
        serverCode: 'permission-denied',
      });
    return {
      resultType: 'complete',
      structuredContent: { text: 'capability.testMode.blocked' },
      _meta: {
        seq: 2,
        debug: {
          ...DEBUG,
          call: { name, input: body.arguments, output: null, blocked: true },
        },
      },
    };
  },
};

import ChatbotTestPane, { TestDebug } from '../chatbot/ChatbotTestPane';
import { gateState, testBrowser, testTransport } from '../chatbot/testModel';
import type { TestTurn } from '../chatbot/testModel';

const TEST: AITestMode = { persona: 'pro', draft: true };

beforeEach(() => {
  sent.lists = [];
  sent.routes = [];
  sent.calls = [];
  hoisted.stores = [];
  hoisted.functions = [];
  hoisted.selectOptions = [];
  hoisted.search = '';
});

describe('testTransport', () => {
  it('adds the test mode to list, route and calls, and records each turn with its debug', async () => {
    const turns: Omit<TestTurn, 'seq'>[] = [];
    const transport = testTransport(SERVER, TEST, (turn) => turns.push(turn));

    await transport.list({ contextId: null, language: 'en' });
    await transport.list({ contextId: 'ctx', language: 'en' });
    await transport.list({ contextId: 'ctx', language: 'en', restart: true });
    await transport.route({
      contextId: 'ctx',
      language: 'en',
      text: 'my orders',
    });
    await transport.call(
      'cancelOrder',
      { contextId: 'ctx', language: 'en', arguments: { id: 7 } },
      'key-1'
    );

    expect(sent.lists.map((r) => r.test)).toEqual([TEST, TEST, TEST]);
    expect(sent.routes.map((r) => r.test)).toEqual([TEST]);
    expect(sent.calls).toEqual([
      {
        name: 'cancelOrder',
        body: {
          contextId: 'ctx',
          language: 'en',
          arguments: { id: 7 },
          test: TEST,
        },
        key: 'key-1',
      },
    ]);
    expect(turns.map((turn) => [turn.kind, turn.label])).toEqual([
      ['open', ''],
      ['open', ''],
      ['route', 'my orders'],
      ['call', 'cancelOrder'],
    ]);
    expect(turns[0]?.debug?.welcome).toBe('pro');
    expect(turns[2]?.debug?.route?.pick).toEqual({
      target: 'search',
      confidence: 0.82,
    });
    expect(turns[3]?.debug?.call).toEqual({
      name: 'cancelOrder',
      input: { id: 7 },
      output: null,
      blocked: true,
    });
  });

  it('records a refused request with its code, then lets the store see the failure', async () => {
    const turns: Omit<TestTurn, 'seq'>[] = [];
    const transport = testTransport(SERVER, TEST, (turn) => turns.push(turn));
    await expect(
      transport.call('refused', {
        contextId: 'ctx',
        language: 'en',
        arguments: {},
      })
    ).rejects.toBeInstanceOf(hoisted.FakeDoNotDevError);
    expect(turns).toEqual([
      {
        kind: 'call',
        label: 'refused',
        debug: null,
        error: 'permission-denied',
      },
    ]);
  });

  it('records a browser button with its arguments, never running the app handler', () => {
    const turns: Omit<TestTurn, 'seq'>[] = [];
    testBrowser((turn) => turns.push(turn))('openCart')({ tab: 'pro' });
    expect(turns).toEqual([
      { kind: 'browser', label: 'openCart', debug: null, args: { tab: 'pro' } },
    ]);
  });

  it('reads a rule as allowed, off in the settings, or denied', () => {
    expect(DEBUG.capabilities.map(gateState)).toEqual([
      'allowed',
      'denied',
      'off',
    ]);
  });
});

describe('ChatbotTestPane', () => {
  it('offers yourself and the personas, the draft or published settings, and runs the panel on a store of its own', async () => {
    await act(async () => {
      render(createElement(ChatbotTestPane, { personas: PERSONAS }));
    });
    expect(hoisted.selectOptions.at(-1)).toEqual([
      { value: 'self', label: 'chatbotAdmin.console.test.self' },
      { value: 'persona:guest', label: 'Guest' },
      { value: 'persona:pro', label: 'Professional' },
    ]);
    expect(
      screen.getByText('chatbotAdmin.console.draft.pending:on')
    ).toBeTruthy();
    expect(screen.getByText('chatbotAdmin.console.draft.live')).toBeTruthy();
    expect(screen.getByText('inline-panel')).toBeTruthy();
    expect(hoisted.stores).toHaveLength(1);
    expect(hoisted.stores[0]?.opened).toBe(1);
    expect(hoisted.functions).toEqual(['ai-admin']);

    const deps = hoisted.stores[0]?.deps as { transport: typeof SERVER };
    await deps.transport.list({ contextId: null, language: 'en' });
    expect(sent.lists.at(-1)?.test).toEqual({ draft: true });

    await act(async () => {
      hoisted.selectChange?.('persona:pro');
    });
    expect(hoisted.stores).toHaveLength(2);
    const asPro = hoisted.stores[1]?.deps as { transport: typeof SERVER };
    await asPro.transport.list({ contextId: null, language: 'en' });
    expect(sent.lists.at(-1)?.test).toEqual({ draft: true, persona: 'pro' });

    expect(new URLSearchParams(hoisted.search).get('persona')).toBe('pro');

    await act(async () => {
      hoisted.toggleChange?.('published');
    });
    expect(hoisted.stores).toHaveLength(3);
    const published = hoisted.stores[2]?.deps as { transport: typeof SERVER };
    await published.transport.list({ contextId: null, language: 'en' });
    expect(sent.lists.at(-1)?.test).toEqual({ draft: false, persona: 'pro' });

    await act(async () => {
      fireEvent.click(screen.getByText('chatbotAdmin.console.test.restart'));
    });
    expect(hoisted.stores).toHaveLength(4);
  });

  it('opens as the persona and on the settings the URL names', async () => {
    hoisted.search = 'persona=pro&settings=published';
    await act(async () => {
      render(createElement(ChatbotTestPane, { personas: PERSONAS }));
    });
    const deps = hoisted.stores[0]?.deps as { transport: typeof SERVER };
    await deps.transport.list({ contextId: null, language: 'en' });
    expect(sent.lists.at(-1)?.test).toEqual({ draft: false, persona: 'pro' });
  });

  it('the test store never runs a browser handler: the press is a debug row', async () => {
    await act(async () => {
      render(createElement(ChatbotTestPane, { personas: PERSONAS }));
    });
    const deps = hoisted.stores[0]?.deps as {
      browser: (name: string) => ((args: unknown) => void) | undefined;
    };
    const handler = deps.browser('openCart');
    expect(handler).toBeTypeOf('function');
    await act(async () => {
      handler?.({});
    });
    expect(
      screen.getByText('chatbotAdmin.console.test.kind.browser')
    ).toBeTruthy();
    expect(screen.getByText('chatbotAdmin.console.test.browser')).toBeTruthy();
  });
});

describe('TestDebug', () => {
  it('shows each turn, newest first: the router pick and candidates, the texts, the rules, a blocked write', () => {
    const turns: TestTurn[] = [
      { seq: 1, kind: 'route', label: 'my orders', debug: DEBUG },
      {
        seq: 2,
        kind: 'call',
        label: 'cancelOrder',
        debug: {
          ...DEBUG,
          call: {
            name: 'cancelOrder',
            input: { id: 7 },
            output: null,
            blocked: true,
          },
        },
      },
      {
        seq: 3,
        kind: 'call',
        label: 'refused',
        debug: null,
        error: 'permission-denied',
      },
    ];
    const view = render(createElement(TestDebug, { turns }));
    const text = view.container.textContent ?? '';
    expect(text.indexOf('refused')).toBeLessThan(text.indexOf('cancelOrder'));
    expect(text.indexOf('cancelOrder')).toBeLessThan(text.indexOf('my orders'));
    expect(text).toContain(
      'chatbotAdmin.console.test.confidence:{"target":"search","percent":82}'
    );
    expect(text).toContain('search, proOrder');
    expect(text).toContain('chatbotAdmin.console.test.textsShow:{"count":2}');
    expect(text).toContain('welcome.pro, router.offtopic');
    expect(text).toContain(
      'chatbotAdmin.console.test.gates:{"count":1,"total":3}'
    );
    expect(text).toContain('chatbotAdmin.console.test.gate.denied');
    expect(text).toContain('can:pro');
    expect(text).toContain('chatbotAdmin.console.test.blocked');
    expect(text).toContain('{"id":7}');
    expect(text).toContain('chatbotAdmin.console.test.denied');
  });

  it('says when nothing ran yet', () => {
    render(createElement(TestDebug, { turns: [] }));
    expect(screen.getByText('chatbotAdmin.console.test.empty')).toBeTruthy();
  });
});
