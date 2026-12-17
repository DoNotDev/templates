// packages/templates/src/chatbot/testModel.ts

/**
 * @fileoverview The console's Test section: its transport and the turns it records
 * @description The test pane runs the real widget on a store of its own (`createChatbotStore`,
 * decision `docs/decisions/2026-12-13-ai-admin-console.html` D19): its transport wraps the `ai`
 * function's (`createCallableTransport`) to send the admin's test mode (`AITestMode`: a persona
 * and the draft or published settings) with every `list`, `route` and capability call, and
 * records what each request did for the debug panel: the server's `_meta.debug`
 * (`AITestDebug`, the wire contract of `@donotdev/core`), or its failure. A browser button
 * pressed in a test is recorded, never run. No React: the pane renders these turns.
 *
 * @version 0.1.0
 * @since 0.5.0
 * @author AMBROISE PARK Consulting
 */

import { DoNotDevError } from '@donotdev/core';
import type { AITestDebug, AITestMode } from '@donotdev/core';
import type { BrowserHandler, ChatbotTransport } from '@donotdev/ai/chatbot';

/**
 * What a test request was: the conversation's opening (the first `list`, or « New »), a typed
 * text routed, a capability called, a browser button pressed (never run in a test).
 */
export type TestTurnKind = 'open' | 'route' | 'call' | 'browser';

/** One request of a test conversation, as the debug panel shows it. */
export interface TestTurn {
  /** Its place in the conversation, from 1. */
  seq: number;
  kind: TestTurnKind;
  /** The typed text (route), the capability (call, browser), empty for an opening. */
  label: string;
  /** The server's debug line; null when none came (a browser button, a failure). */
  debug: AITestDebug | null;
  /** A browser button's arguments: what the app's handler would have received. */
  args?: Readonly<Record<string, unknown>>;
  /** The request failed: the server's code (`details.serverCode`), null when no server answered. */
  error?: string | null;
}

/** Records a turn (the pane numbers it). */
export type TestRecord = (turn: Omit<TestTurn, 'seq'>) => void;

/** The server's code of a failed request, null when no server answered. */
function codeOf(error: unknown): string | null {
  const code: unknown = error instanceof DoNotDevError ? error.details?.serverCode : undefined;
  return typeof code === 'string' ? code : null;
}

/**
 * The test pane's transport: `base` with `test` added to every request, each turn recorded with
 * its `_meta.debug`. A `list` is recorded when it opens a conversation (no context yet, or
 * « New »); the reads after each call are the store's own and add nothing to the turn. A failure
 * is recorded, then rethrown to the store (its error message shows in the panel).
 *
 * @param base - The `ai` function's transport
 * @param test - The persona and settings layer of this conversation
 * @param record - Receives each turn
 * @returns The transport for the test store's `configure`
 */
export function testTransport(base: ChatbotTransport, test: AITestMode, record: TestRecord): ChatbotTransport {
  const failed = (kind: TestTurnKind, label: string) => (error: unknown) => {
    record({ kind, label, debug: null, error: codeOf(error) });
    throw error;
  };
  return {
    list: async (request) => {
      const opening = request.contextId === null || request.restart === true;
      const result = await base.list({ ...request, test }).catch(failed('open', ''));
      if (opening) record({ kind: 'open', label: '', debug: result._meta?.debug ?? null });
      return result;
    },
    route: async (request) => {
      const result = await base.route({ ...request, test }).catch(failed('route', request.text));
      record({ kind: 'route', label: request.text, debug: result._meta?.debug ?? null });
      return result;
    },
    call: async (name, body, idempotencyKey) => {
      const result = await base.call(name, { ...body, test }, idempotencyKey).catch(failed('call', name));
      record({ kind: 'call', label: name, debug: result._meta?.debug ?? null });
      return result;
    },
    // a test write uploads nothing (the server asks for no file in test mode)
    upload: (target, file) => base.upload(target, file),
  };
}

/**
 * The test store's browser handlers: every browser button pressed is recorded with its
 * arguments and never reaches the app's handler (it would act on the admin's own page).
 *
 * @param record - Receives each press
 * @returns The store's `browser` service
 */
export function testBrowser(record: TestRecord): (name: string) => BrowserHandler {
  return (name) => (args) => record({ kind: 'browser', label: name, debug: null, args });
}

/** How a capability's gate turned out for the turn's facts. */
export type GateState = 'allowed' | 'off' | 'denied';

/**
 * A capability gate of a debug line: off in the settings, else allowed or denied by its `when`.
 *
 * @param gate - One of `AITestDebug.capabilities`
 * @returns Its state
 */
export function gateState(gate: AITestDebug['capabilities'][number]): GateState {
  if (gate.disabled) return 'off';
  return gate.allowed ? 'allowed' : 'denied';
}
