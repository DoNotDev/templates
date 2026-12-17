'use client';
// packages/templates/src/chatbot/ChatbotTestPane.tsx

/**
 * @fileoverview The Test section's pane (its own chunk): controls, the real widget, the debug
 * @description Loaded when the Test section opens (`ChatbotTestSection`). Controls: « View as »
 * (yourself, or a persona of the app: `botCapabilities`' `personas` labels), the settings tested
 * (draft or published), « New conversation ». Under them the conversation: the widget's own panel
 * inline (`InlineChatPanel` of `@donotdev/ai`, the app's look and card renderers) on a store of
 * its own (`createChatbotStore`: in memory, never the page's bot, read through
 * `ChatbotRuntimeProvider`), beside a debug panel listing each turn, newest first: the router's
 * candidates and pick, the welcome variant served, each capability's rule and whether it let the
 * persona through, the text keys rendered (their count, the list on demand), an action's input
 * and output, a blocked write highlighted with the call it would have made, a browser button with
 * the arguments its handler would have received (never run). Side by side from laptop width, stacked below. A persona, a
 * settings change or « New conversation » starts a new store: a new conversation, an empty debug.
 * The section renders it only for a tester (`botCapabilities`' `canTest`); a refusal (403) still
 * shows on the turn.
 *
 * @version 0.1.0
 * @since 0.5.0
 * @author AMBROISE PARK Consulting
 */

import { useEffect, useRef, useState } from 'react';

import {
  Alert,
  Badge,
  Button,
  Card,
  Collapsible,
  DescriptionList,
  Grid,
  JsonViewer,
  Select,
  Stack,
  Text,
  ToggleGroup,
} from '@donotdev/components';
import type { ResponsiveTemplate } from '@donotdev/components';
import { ERROR_CODES, useTranslation } from '@donotdev/core';
import type { AITestMode, PersonaLabel } from '@donotdev/core';

import {
  ChatbotRuntimeProvider,
  chatbotRuntimeOf,
  createCallableTransport,
  createChatbotStore,
  InlineChatPanel,
} from './aiTestImports';
import { useBotConsole } from './BotConsole';
import { gateState, testBrowser, testTransport } from './testModel';
import type { TestRecord, TestTurn } from './testModel';

/** The panel and its debug side by side from laptop width (the panel at its docked width), stacked below. */
const TEST_COLS: ResponsiveTemplate = [
  'minmax(0, 1fr)',
  'minmax(0, 1fr)',
  'minmax(0, var(--panel-width-lg)) minmax(0, 1fr)',
  'minmax(0, var(--panel-width-lg)) minmax(0, 1fr)',
];

/** « View as » yourself: the tester's own facts (no persona sent). */
const SELF = 'self';

/** A persona's option value (never {@link SELF}, whatever the persona's id). */
const personaValue = (id: string) => `persona:${id}`;

/** The settings layers a test runs on, the draft first (testing before publishing). */
const LAYERS = ['draft', 'published'] as const;

/** Labels of the settings layers (the draft bar's own words). */
const LAYER_LABEL = {
  draft: 'chatbotAdmin.console.draft.pending',
  published: 'chatbotAdmin.console.draft.live',
} as const;

/**
 * The test pane: controls, then the conversation and its debug.
 *
 * @param props - The personas to test as (`botCapabilities`' `personas`, read by the section)
 * @returns The pane
 */
export default function ChatbotTestPane({ personas }: { personas: readonly PersonaLabel[] }) {
  const { t } = useTranslation('ai');
  const { functionName } = useBotConsole();
  const [persona, setPersona] = useState<string | null>(null);
  const [draft, setDraft] = useState(true);
  /** Counts conversations: a new one is a new store. */
  const [conversation, setConversation] = useState(0);

  const restart = () => setConversation((n) => n + 1);
  const test: AITestMode = { draft, ...(persona !== null ? { persona } : {}) };

  return (
    <Stack gap="large">
      <Stack direction="row" gap="medium" align="end" wrap="wrap">
        <Select
          label={t('chatbotAdmin.console.test.persona')}
          value={persona === null ? SELF : personaValue(persona)}
          onValueChange={(value) => {
            setPersona(personas.find((p) => personaValue(p.id) === value)?.id ?? null);
            restart();
          }}
          options={[
            { value: SELF, label: t('chatbotAdmin.console.test.self') },
            ...personas.map((p) => ({ value: personaValue(p.id), label: p.label })),
          ]}
        />
        <ToggleGroup
          type="single"
          size="sm"
          variant="outline"
          aria-label={t('chatbotAdmin.console.test.settings')}
          value={draft ? 'draft' : 'published'}
          onValueChange={(value: string) => {
            // pressing the active layer again keeps it (no empty choice)
            const layer = LAYERS.find((candidate) => candidate === value);
            if (!layer || (layer === 'draft') === draft) return;
            setDraft(layer === 'draft');
            restart();
          }}
          items={LAYERS.map((layer) => ({ value: layer, label: t(LAYER_LABEL[layer]) }))}
        />
        <Button variant="outline" intent="reload" onClick={restart}>
          {t('chatbotAdmin.console.test.restart')}
        </Button>
      </Stack>
      <Text variant="muted" level="small">
        {t('chatbotAdmin.console.test.hint')}
      </Text>
      {/* keyed: each conversation runs on a store of its own, its debug starts empty */}
      <TestConversation key={conversation} test={test} functionName={functionName} />
    </Stack>
  );
}

/**
 * One test conversation: its own store (in memory, never the page's bot), the widget's panel on
 * it, and the debug of its turns.
 *
 * @param props - The test mode of this conversation, the `ai` function
 * @returns The panel beside its debug
 */
function TestConversation({ test, functionName }: { test: AITestMode; functionName: string | undefined }) {
  const { language } = useTranslation('ai');
  const [turns, setTurns] = useState<readonly TestTurn[]>([]);
  // what the store's services read when called: the latest render's
  const latestLanguage = useRef(language);
  latestLanguage.current = language;

  const [runtime] = useState(() => {
    const record: TestRecord = (turn) => setTurns((shown) => [...shown, { ...turn, seq: shown.length + 1 }]);
    const store = createChatbotStore();
    store.getState().configure({
      transport: testTransport(createCallableTransport(functionName), test, record),
      language: () => latestLanguage.current,
      context: () => ({ page: window.location.pathname }),
      browser: testBrowser(record),
    });
    return chatbotRuntimeOf(store);
  });

  // the panel is open from the start: read what the persona may use, and the welcome
  useEffect(() => {
    void runtime.store.getState().open();
  }, [runtime]);

  return (
    <Grid cols={TEST_COLS} gap="large" align="start">
      <ChatbotRuntimeProvider value={runtime}>
        <InlineChatPanel />
      </ChatbotRuntimeProvider>
      <TestDebug turns={turns} />
    </Grid>
  );
}

/**
 * The debug of a conversation, newest turn first.
 *
 * @param props - Its turns, in order
 * @returns The debug panel
 */
export function TestDebug({ turns }: { turns: readonly TestTurn[] }) {
  const { t } = useTranslation('ai');
  return (
    <Stack gap="medium">
      <Text as="h3" level="h5" weight="semibold">
        {t('chatbotAdmin.console.test.debug')}
      </Text>
      {turns.length === 0 ? (
        <Text variant="muted">{t('chatbotAdmin.console.test.empty')}</Text>
      ) : (
        [...turns].reverse().map((turn) => <TurnDebug key={turn.seq} turn={turn} />)
      )}
    </Stack>
  );
}

/** A turn's debug: what was sent, then what the server did with it. */
function TurnDebug({ turn }: { turn: TestTurn }) {
  const { t } = useTranslation('ai');
  const { debug } = turn;
  const pick = debug?.route?.pick;
  const facts = [
    ...(debug?.welcome !== undefined
      ? [{ label: t('chatbotAdmin.console.test.welcome'), value: debug.welcome }]
      : []),
    ...(debug?.route
      ? [
          {
            label: t('chatbotAdmin.console.test.pick'),
            value: pick
              ? t('chatbotAdmin.console.test.confidence', {
                  target: pick.target,
                  percent: Math.round(pick.confidence * 100),
                })
              : t('chatbotAdmin.console.test.pickNone'),
          },
          {
            label: t('chatbotAdmin.console.test.candidates'),
            value: debug.route.candidates.join(', ') || t('chatbotAdmin.console.none'),
          },
        ]
      : []),
    // dozens of keys for an opening turn: their count, the list on demand
    ...(debug && debug.texts.length > 0
      ? [
          {
            label: t('chatbotAdmin.console.test.texts'),
            value: (
              <Collapsible
                showIcon
                iconStyle="chevron"
                trigger={
                  <Text as="span" level="small">
                    {t('chatbotAdmin.console.test.textsShow', { count: debug.texts.length })}
                  </Text>
                }
              >
                <Text level="small">{debug.texts.join(', ')}</Text>
              </Collapsible>
            ),
          },
        ]
      : []),
  ];

  return (
    <Card>
      <Stack gap="tight">
        <Stack direction="row" gap="tight" align="center" wrap="wrap">
          <Badge as="span" variant="muted">
            {turn.seq}
          </Badge>
          <Text as="span" weight="semibold">
            {t(`chatbotAdmin.console.test.kind.${turn.kind}`)}
          </Text>
          {turn.label ? (
            <Text as="span" variant="muted" lines={1}>
              {turn.label}
            </Text>
          ) : null}
          {debug ? (
            <Badge as="span" variant="secondary">
              {t(LAYER_LABEL[debug.settings])}
            </Badge>
          ) : null}
        </Stack>
        {turn.error !== undefined ? (
          <Alert
            variant="error"
            title={
              turn.error === ERROR_CODES.PERMISSION_DENIED
                ? t('chatbotAdmin.console.test.denied')
                : turn.error === null
                  ? t('chatbotAdmin.console.test.noAnswer')
                  : t('chatbotAdmin.console.test.failed', { code: turn.error })
            }
          />
        ) : null}
        {turn.kind === 'browser' ? (
          <>
            <Alert variant="warning" title={t('chatbotAdmin.console.test.browser')} />
            <JsonViewer data={turn.args ?? {}} defaultDepth={1} />
          </>
        ) : null}
        {facts.length > 0 ? <DescriptionList orientation="rows" items={facts} /> : null}
        {debug?.call ? (
          <>
            {debug.call.blocked ? <Alert variant="warning" title={t('chatbotAdmin.console.test.blocked')} /> : null}
            <Text as="h4" level="small" weight="semibold">
              {t('chatbotAdmin.console.capabilities.detail.input')}
            </Text>
            <JsonViewer data={debug.call.input} defaultDepth={1} />
            {debug.call.output !== null ? (
              <>
                <Text as="h4" level="small" weight="semibold">
                  {t('chatbotAdmin.console.capabilities.detail.output')}
                </Text>
                <JsonViewer data={debug.call.output} defaultDepth={1} />
              </>
            ) : null}
          </>
        ) : null}
        {debug && debug.capabilities.length > 0 ? (
          <Collapsible
            showIcon
            iconStyle="chevron"
            trigger={
              <Text as="span" level="small">
                {t('chatbotAdmin.console.test.gates', {
                  count: debug.capabilities.filter((gate) => gateState(gate) === 'allowed').length,
                  total: debug.capabilities.length,
                })}
              </Text>
            }
          >
            <Stack gap="tight">
              {debug.capabilities.map((gate) => {
                const state = gateState(gate);
                return (
                  <Stack key={gate.name} direction="row" gap="tight" align="center" wrap="wrap">
                    <Badge
                      as="span"
                      variant={state === 'allowed' ? 'success' : state === 'off' ? 'muted' : 'destructive'}
                    >
                      {t(`chatbotAdmin.console.test.gate.${state}`)}
                    </Badge>
                    <Text as="span" level="small" weight="semibold">
                      {gate.name}
                    </Text>
                    <Text as="span" level="small" variant="muted">
                      {gate.when ?? t('chatbotAdmin.console.everyone')}
                    </Text>
                  </Stack>
                );
              })}
            </Stack>
          </Collapsible>
        ) : null}
      </Stack>
    </Card>
  );
}
