/**
 * @fileoverview Car and product card lists
 * @description Each item is one Card: the photo is its cover, the favourite button and
 * the badge sit in its corners, and the favourite button never opens the item.
 */

import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  items: [] as Array<Record<string, unknown>>,
  toggled: [] as string[],
}));

vi.mock('../crud/crudImports', () => ({
  isCrudModuleAvailable: true,
  useCrudCardList: () => ({
    data: { items: state.items },
    loading: false,
    error: null,
  }),
  useCrudFilters: () => ({
    showFavoritesOnly: false,
    setShowFavoritesOnly: () => {},
    filters: {},
  }),
  useEntityFavorites: () => ({
    isFavorite: () => false,
    toggleFavorite: (id: string) => state.toggled.push(id),
    favoritesFilter: () => true,
  }),
  EntityFilters: () => null,
  matchesFilter: () => true,
  formatValue: (value: unknown) => String(value),
  translateFieldLabel: (value: string) => value,
  translateLabel: (value: string) => value,
}));

const { CarCardListTemplate } = await import('../crud/CarCardListTemplate');
const { ProductCardListTemplate } =
  await import('../crud/ProductCardListTemplate');

const field = (type: string) => ({
  name: type,
  label: type,
  type,
  visibility: 'guest',
});
const entity = (name: string) =>
  ({
    name,
    collection: `${name}s`,
    namespace: `entity-${name}`,
    fields: {
      make: field('text'),
      model: field('text'),
      name: field('text'),
      images: field('images'),
      status: field('select'),
    },
    listCardFields: ['images', 'make', 'model', 'name', 'status'],
  }) as never;

const image = {
  fullUrl: 'https://img.test/full.webp',
  thumbUrl: 'https://img.test/thumb.webp',
};

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  state.toggled = [];
  state.items = [
    {
      id: 'a',
      make: 'Alpine',
      model: 'A110',
      name: 'Serum',
      images: [image],
      status: 'sold',
    },
  ];
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe.each([
  ['CarCardListTemplate', CarCardListTemplate, 'top-end', 'top-start'],
  ['ProductCardListTemplate', ProductCardListTemplate, 'top-start', 'top-end'],
] as const)('%s', (_name, Template, heartCorner, badgeCorner) => {
  const render = (props: Record<string, unknown> = {}) =>
    act(() =>
      root.render(
        createElement(Template as never, {
          entity: entity('item'),
          hideFilters: true,
          ...props,
        })
      )
    );
  const corner = (name: string) =>
    host.querySelector(`[data-role="card"] > [data-corner="${name}"]`);

  it('draws the photo as the cover, the heart and the badge in the corners', () => {
    render();
    expect(host.querySelector('.dndev-card-cover img')).not.toBeNull();
    expect(corner(heartCorner)?.querySelector('button')).not.toBeNull();
    expect(corner(badgeCorner)?.textContent).toBeTruthy();
  });

  it('takes the photo as a URL too (Firebase list rows)', () => {
    state.items = [{ ...state.items[0], images: image.thumbUrl }];
    render();
    expect(host.querySelector('.dndev-card-cover img')).not.toBeNull();
  });

  it('opens the item through a link that does not hold the heart', () => {
    render({ basePath: '/items' });
    const link = host.querySelector('a.dndev-card-link');
    expect(link?.getAttribute('href')).toContain('/items/a');
    expect(link?.querySelector('button')).toBeNull();
  });

  it('the heart toggles the favourite without opening the item', () => {
    const onClick = vi.fn();
    render({ onClick });
    act(() => corner(heartCorner)!.querySelector('button')!.click());
    expect(state.toggled).toEqual(['a']);
    expect(onClick).not.toHaveBeenCalled();
    act(() => host.querySelector<HTMLElement>('[data-role="card"]')!.click());
    expect(onClick).toHaveBeenCalledWith('a');
  });
});
