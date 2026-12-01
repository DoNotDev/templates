/**
 * @fileoverview InquiryFormTemplate submission
 * @description Regression: the guest form does not write `status` (editable by
 * admins only), so the prospect customer was inserted with the default status
 * (`available`, published). Both inserts must be drafts. The customer is
 * inserted first (the server assigns its id), the inquiry links to that id.
 */

import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  /** Inserts by collection, in call order; the "server" assigns `<collection>-1`. */
  adds: [] as Array<{ collection: string; data: Record<string, unknown> }>,
  /** Values each form's handleSubmit hands to its callback (keyed by entity name). */
  values: {
    Customer: { firstName: 'Ana', email: 'ana@example.com', gdprConsent: true },
    Inquiry: { message: 'Hello' },
  } as Record<string, Record<string, unknown>>,
  /** Every key the template asked the translator for. */
  keys: new Set<string>(),
  /** The next insert fails (the error message path). */
  failAdd: false,
}));

vi.mock('../crud/crudImports', () => ({
  isCrudModuleAvailable: true,
  useCrud: (entity: { collection: string }) => ({
    add: async (data: Record<string, unknown>) => {
      if (state.failAdd) throw new Error('offline');
      state.adds.push({ collection: entity.collection, data });
      return `${entity.collection}-1`;
    },
  }),
  useEntityForm: (entity: { name: string }) => ({
    trigger: async () => true,
    handleSubmit: (onValid: (data: Record<string, unknown>) => unknown) => async () => {
      await onValid(state.values[entity.name]!);
    },
    reset: () => {},
    formState: { isSubmitting: false },
  }),
  FormFieldRenderer: () => null,
}));

vi.mock('@donotdev/core', () => ({
  useTranslation: () => ({
    t: (key: string) => {
      state.keys.add(key);
      return key;
    },
  }),
  useBreakpoint: () => false,
}));

vi.mock('@donotdev/components', () => {
  const pass = (p: { children?: unknown }) => createElement('div', null, p.children as never);
  return {
    Stack: pass,
    Card: pass,
    Alert: () => null,
    Text: pass,
    Button: (p: { children?: unknown }) => createElement('button', { type: 'submit' }, p.children as never),
  };
});

const { InquiryFormTemplate } = await import('../crud/InquiryFormTemplate');
const { customerEntity, inquiryEntity } = await import('@dndev/test-entities');

describe('InquiryFormTemplate', () => {
  let container: HTMLElement;
  beforeEach(() => {
    state.adds.length = 0;
    state.keys.clear();
    state.failAdd = false;
    container = document.createElement('div');
    document.body.appendChild(container);
  });
  afterEach(() => container.remove());

  it('inserts the prospect customer and the inquiry as drafts', async () => {
    const root = createRoot(container);
    await act(async () =>
      root.render(createElement(InquiryFormTemplate, { customerEntity, inquiryEntity, contextId: 'car-1' }))
    );
    const form = container.querySelector('form')!;
    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(state.adds.map((add) => add.collection)).toEqual(['customers', 'inquiries']);
    expect(state.adds[0]!.data).toMatchObject({ firstName: 'Ana', status: 'draft' });
    expect(state.adds[0]!.data).not.toHaveProperty('id');
    expect(state.adds[1]!.data).toMatchObject({ customerId: 'customers-1', status: 'draft' });
    await act(async () => root.unmount());
  });

  // Regression: `submit` (button) next to `submit.sending` / `submit.error` could not
  // both resolve (i18next: a key is a string or an object). Copy keys are flat.
  it('asks for flat copy keys: none is the parent of another', async () => {
    state.failAdd = true;
    const root = createRoot(container);
    await act(async () =>
      root.render(createElement(InquiryFormTemplate, { customerEntity, inquiryEntity, contextId: 'car-1' }))
    );
    const form = container.querySelector('form')!;
    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(state.keys).toContain('submit');
    expect(state.keys).toContain('submitError');
    const keys = [...state.keys];
    expect(keys.filter((key) => keys.some((other) => other.startsWith(`${key}.`)))).toEqual([]);
    await act(async () => root.unmount());
  });
});
