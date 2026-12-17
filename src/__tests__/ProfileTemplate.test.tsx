/**
 * @fileoverview ProfileTemplate: account page sections
 * @description Header slots (title, status badge, alert) and sign-out as the header
 * action; built-in sections the app turns off; a section's "Modifier" edits it in place
 * (accessible name naming the section, own save, inline confirmation, focus back on the
 * action); the entity section's summary (conditions, empty values) and its form (only
 * the section's fields, buttons in place); the danger zone last, with the app's text.
 * S29c (owner 2026-12-01). Account page design (owner 2026-12-01, mockup validated): sections
 * as settings rows, values as label / value rows, a quiet "Modifier" link per card, cards
 * grouped in a section, the status strip of tiles, the password link, sign-out last on phone.
 */

import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { defineEntity, when } from '@donotdev/core';

const state = vi.hoisted(() => ({
  user: null as null | Record<string, unknown>,
  navigate: vi.fn(),
  signOut: vi.fn(async () => {}),
  startDeleteFlow: vi.fn(),
  sendPasswordResetEmail: vi.fn(async (_email: string) => {}),
  formProps: null as null | Record<string, unknown>,
  userRole: 'user',
}));

vi.mock('../authImports', () => ({
  isAuthModuleAvailable: true,
  useAuth: (key: string) =>
    key === 'user'
      ? state.user
      : key === 'signOut'
        ? state.signOut
        : key === 'sendPasswordResetEmail'
          ? state.sendPasswordResetEmail
          : null,
  useDeleteAccount: () => ({
    showConfirmDialog: false,
    showPasswordDialog: false,
    isDeleting: false,
    error: null,
    startDeleteFlow: state.startDeleteFlow,
    confirmDelete: async () => {},
    cancel: () => {},
  }),
  ConfirmDeleteDialog: () => null,
  ReauthDialog: () => null,
}));

vi.mock('../crud/crudImports', () => ({
  isCrudModuleAvailable: true,
  translateFieldLabel: (name: string) => `label:${name}`,
  formatValue: (value: unknown) => (value === null || value === undefined || value === '' ? '—' : String(value)),
}));

// The form is EntityFormRenderer's (tested in @donotdev/ui): record its props, expose its callbacks.
vi.mock('@donotdev/ui', () => ({
  PageContainer: ({ children, variant }: { children?: ReactNode; variant?: string }) => <main data-variant={variant}>{children}</main>,
  useNavigate: () => state.navigate,
  useCaller: () => ({ uid: 'u-1', role: state.userRole, tier: 'free', memberships: [] }),
  EntityFormRenderer: (props: Record<string, unknown> & { onSaved: () => void; onCancel: () => void }) => {
    state.formProps = props;
    return (
      <form aria-label="section form">
        <button type="button" onClick={props.onSaved}>do-save</button>
        <button type="button" onClick={props.onCancel}>do-cancel</button>
      </form>
    );
  },
}));

vi.mock('@donotdev/core', async (orig) => ({
  ...(await orig<object>()),
  useTranslation: () => ({
    t: (key: string, options?: Record<string, unknown>) => (options?.email ? `${key} ${String(options.email)}` : key),
  }),
}));

const { ProfileCard, ProfileEntityCard, ProfileEntitySection, ProfileSection, ProfileTemplate, ProfileTile } =
  await import('../ProfileTemplate');

const accountEntity = defineEntity({
  name: 'ProfileProbe',
  collection: 'profile_probe',
  fields: {
    companyName: { name: 'companyName', label: 'companyName', type: 'text', visibility: 'user' },
    country: { name: 'country', label: 'country', type: 'text', visibility: 'user' },
    siret: { name: 'siret', label: 'siret', type: 'text', visibility: 'user', conditions: { visible: when('country').equals('FR') } },
    companyId: { name: 'companyId', label: 'companyId', type: 'text', visibility: 'user', conditions: { visible: when('country').notEquals('FR') } },
    vatNumber: { name: 'vatNumber', label: 'vatNumber', type: 'text', visibility: 'user' },
    approval: { name: 'approval', label: 'approval', type: 'text', visibility: 'user', editable: 'admin' },
  },
});
const account = { id: 'a1', companyName: 'Salon', country: 'FR', siret: '94418616200011', companyId: null, vatNumber: null, approval: null };

beforeEach(() => {
  state.user = { email: 'pro@example.fr', emailVerified: true, displayName: null, role: 'user', providerData: [{ providerId: 'password' }] };
  state.formProps = null;
  state.userRole = 'user';
  vi.clearAllMocks();
});
afterEach(cleanup);

describe('ProfileTemplate header and sections', () => {
  it('shows the app title, status badge and alert; sign-out is the page\'s last line and lands home', async () => {
    render(<ProfileTemplate title="Mon compte" subtitle="Salon · pro@example.fr" badge={<span>BADGE</span>} alert={<p>ALERT</p>} />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Mon compte');
    expect(screen.getByText('BADGE')).toBeTruthy();
    expect(screen.getByText('ALERT')).toBeTruthy();
    expect(screen.getByText('Salon · pro@example.fr')).toBeTruthy();
    // D5 (owner 2026-12-01): no sign-out in the title row, the app header has one; one ghost
    // sign-out, the page's last line, at every width.
    const signOutButton = screen.getByRole('button', { name: /templates.profile.signOut/ });
    expect(signOutButton.closest('section')?.contains(screen.getByRole('heading', { level: 1 }))).toBe(false);
    expect(signOutButton.getAttribute('data-variant')).toBe('ghost');
    expect(signOutButton.closest('.dndev-phone-only')).toBeNull();
    const remove = screen.getByRole('button', { name: 'templates.profile.dangerZone.deleteAccount' });
    expect(remove.compareDocumentPosition(signOutButton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await act(async () => { fireEvent.click(signOutButton); });
    expect(state.signOut).toHaveBeenCalledTimes(1);
    expect(state.navigate).toHaveBeenCalledWith('/');
  });

  // D1: a tiny h3-sized title with an initials bubble, unlike every other page's PageTitle.
  // D4 (owner 2026-12-01): the theme's h1 is hero-sized; a settings page opens at the h2 size.
  it('opens with the pages\' PageTitle at the settings size (h1 element, h2 size), status and subtitle under it, no initials bubble without a photo', () => {
    render(<ProfileTemplate title="Mon compte" subtitle="Salon · pro@example.fr" badge={<span>BADGE</span>} />);
    const h1 = screen.getByRole('heading', { level: 1 });
    expect(h1.getAttribute('data-level')).toBe('h2');
    const titleSection = h1.closest('section');
    expect(titleSection?.textContent).toContain('BADGE');
    expect(titleSection?.textContent).toContain('Salon · pro@example.fr');
    expect(screen.queryByText('P')).toBeNull();
  });

  // F2/D2: content started at the container edge (x=23, not the pages' x=49) and the last card touched the footer.
  it('lays its content in a Section, like the app pages (their gutters and bottom spacing)', () => {
    render(<ProfileTemplate />);
    const remove = screen.getByRole('button', { name: 'templates.profile.dangerZone.deleteAccount' });
    const sections = Array.from(screen.getByRole('main').querySelectorAll('section.dndev-section-full-width'));
    expect(sections.some((section) => section.contains(remove))).toBe(true);
  });

  // Owner 2026-12-01 (/compte browser check): the title at the h2 size was smaller than the
  // section headings (renderCardHeader, h3 size): the page title must be the largest heading.
  it('sets the section headings one step under the page title (h2 elements at the h4 size)', () => {
    render(
      <ProfileTemplate title="Mon compte" identity={false} security={false} subscription={false}>
        <ProfileSection title="Company">C</ProfileSection>
      </ProfileTemplate>
    );
    expect(screen.getByRole('heading', { level: 1 }).getAttribute('data-level')).toBe('h2');
    for (const heading of screen.getAllByRole('heading', { level: 2 })) {
      expect(heading.getAttribute('data-level')).toBe('h4');
    }
  });

  it('sits in a readable column unless the app gives its page width', () => {
    const { unmount } = render(<ProfileTemplate />);
    expect(screen.getByRole('main').getAttribute('data-variant')).toBe('docs');
    unmount();
    render(<ProfileTemplate pageVariant="full" />);
    expect(screen.getByRole('main').getAttribute('data-variant')).toBe('full');
  });

  // S29c D5: the core tasks in the title row (Baymard), not in a card of two buttons.
  it('puts the app actions in the title row, without sign-out', () => {
    render(<ProfileTemplate title="Mon compte" actions={<button type="button">Commander</button>} />);
    const titleSection = screen.getByRole('heading', { level: 1 }).closest('section')!;
    const buttons = Array.from(titleSection.querySelectorAll('button')).map((button) => button.textContent);
    expect(buttons).toEqual(['Commander']);
  });

  it('renders the built-in sections by default and lets the app turn each off', () => {
    const { unmount } = render(<ProfileTemplate />);
    const titles = () => screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(titles()).toEqual([
      'templates.profile.identity.title',
      'templates.profile.security.title',
      'templates.profile.subscription.title',
      'templates.profile.dangerZone.title',
    ]);
    unmount();
    render(<ProfileTemplate identity={false} security={false} subscription={false}><ProfileSection title="Company">C</ProfileSection></ProfileTemplate>);
    expect(titles()).toEqual(['Company', 'templates.profile.dangerZone.title']);
  });

  // Mockup (owner 2026-12-01): each section a settings row; heading above the card below laptop.
  // Review (owner 2026-12-01): the row's grid matched nothing above (card edge at x≈377, tile 2 at
  // x≈579) and a rule between sections added a third kind of line. Now the page grid: three
  // columns, heading in the first, card(s) across the other two, tiles one column each; no rule.
  it('lays each section as a settings row on the tiles\' three-column grid, without a rule between sections', () => {
    render(
      <ProfileTemplate identity={false} security={false} subscription={false} status={<ProfileTile label="Last order" value="1042" />}>
        <ProfileSection title="Company" description="On your invoices">C</ProfileSection>
      </ProfileTemplate>
    );
    const row = screen.getByRole('heading', { name: 'Company' }).closest('.dndev-grid-component') as HTMLElement;
    expect(row.style.getPropertyValue('--grid-tpl-mobile')).toBe('minmax(0, 1fr)');
    expect(row.style.getPropertyValue('--grid-tpl-laptop')).toBe('repeat(3, minmax(0, 1fr))');
    expect(row.style.getPropertyValue('--grid-areas-mobile')).toBe('"head" "body"');
    expect(row.style.getPropertyValue('--grid-areas-laptop')).toBe('"head body body"');
    expect(screen.getByRole('heading', { name: 'Company' }).closest('[data-grid-area]')?.getAttribute('data-grid-area')).toBe('head');
    expect(screen.getByText('C').closest('[data-grid-area]')?.getAttribute('data-grid-area')).toBe('body');
    expect(row.style.borderBlockEnd).toBe('');
    expect(row.textContent).toContain('On your invoices');
    const tiles = screen.getByText('1042').closest('.dndev-grid-component') as HTMLElement;
    expect(tiles.style.getPropertyValue('--grid-tpl-laptop')).toBe('repeat(3, minmax(0, 1fr))');
    expect(tiles.style.getPropertyValue('--grid-tpl-desktop')).toBe('repeat(3, minmax(0, 1fr))');
  });

  // Owner 2026-12-01 (/compte): the surface glow (grey gradient) and the medium shadow looked muddy.
  it('draws flat cards and tiles: no glow, no shadow', () => {
    render(
      <ProfileTemplate identity={false} security={false} subscription={false} status={<ProfileTile label="Last order" value="1042" />}>
        <ProfileSection title="Company">C</ProfileSection>
      </ProfileTemplate>
    );
    const surfaces = [screen.getByText('1042'), screen.getByText('C'), screen.getByRole('button', { name: 'templates.profile.dangerZone.deleteAccount' })]
      .map((node) => node.closest('.dndev-card')!);
    for (const card of surfaces) {
      expect(card.getAttribute('data-glow')).toBe('blank');
      expect(card.getAttribute('data-shadow')).toBe('none');
    }
  });

  it('shows the app status tiles between the header and the sections', () => {
    render(
      <ProfileTemplate status={<ProfileTile label="Last order" value="N° 1042 · Shipped" meta="Delivery Thursday" actions={<a href="/orders">All orders</a>} />} />
    );
    const tile = screen.getByText('N° 1042 · Shipped');
    expect(screen.getByText('Last order')).toBeTruthy();
    expect(screen.getByText('Delivery Thursday')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'All orders' })).toBeTruthy();
    const firstSection = screen.getAllByRole('heading', { level: 2 })[0]!;
    expect(tile.compareDocumentPosition(firstSection) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('sign-in section: e-mail and password rows; "Changer" sends the change link and confirms inline', async () => {
    render(<ProfileTemplate security={false} subscription={false} />);
    expect(document.querySelector('dl[data-orientation=rows]')).not.toBeNull();
    const change = screen.getByRole('button', { name: /templates.profile.identity.changePassword\s+templates.profile.identity.password/ });
    await act(async () => { fireEvent.click(change); });
    expect(state.sendPasswordResetEmail).toHaveBeenCalledWith('pro@example.fr');
    expect(screen.getByText('templates.profile.identity.passwordSent pro@example.fr')).toBeTruthy();
  });

  it('sign-in section: a failed link says so inline', async () => {
    state.sendPasswordResetEmail.mockRejectedValueOnce(new Error('rate limited'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<ProfileTemplate security={false} subscription={false} />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /templates.profile.identity.changePassword/ })); });
    expect(screen.getByText('templates.profile.identity.passwordFailed')).toBeTruthy();
  });

  it('ends with the danger zone: the app text and an outcome-labelled, non-primary action', () => {
    render(<ProfileTemplate deleteDescription="Orders are kept 10 years." />);
    const headings = screen.getAllByRole('heading', { level: 2 });
    expect(headings.at(-1)?.textContent).toBe('templates.profile.dangerZone.title');
    expect(screen.getByText('Orders are kept 10 years.')).toBeTruthy();
    const remove = screen.getByRole('button', { name: 'templates.profile.dangerZone.deleteAccount' });
    expect(remove.getAttribute('data-variant')).toBe('outline');
    fireEvent.click(remove);
    expect(state.startDeleteFlow).toHaveBeenCalledTimes(1);
  });
});

describe('ProfileSection in-place edit', () => {
  it('names the section in the action, edits in place, confirms inline and gives focus back', () => {
    render(
      <ProfileSection title="Billing address" edit={({ saved, close }) => (
        <>
          <button type="button" onClick={saved}>save</button>
          <button type="button" onClick={close}>cancel</button>
        </>
      )}>
        SUMMARY
      </ProfileSection>
    );
    const action = screen.getByRole('button', { name: /templates.profile.edit\s+Billing address/ });
    // A quiet link in the card header, not an outlined button (mockup).
    expect(action.getAttribute('data-variant')).toBe('link');
    fireEvent.click(action);
    expect(screen.queryByText('SUMMARY')).toBeNull();
    expect(screen.queryByRole('button', { name: /templates.profile.edit/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'save' }));
    expect(screen.getByText('SUMMARY')).toBeTruthy();
    expect(screen.getByText('templates.profile.saved')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /templates.profile.edit/ }));
    // Cancel: back to the summary, no confirmation.
    fireEvent.click(screen.getByRole('button', { name: /templates.profile.edit/ }));
    fireEvent.click(screen.getByRole('button', { name: 'cancel' }));
    expect(screen.queryByText('templates.profile.saved')).toBeNull();
  });

  // Owner 2026-12-01 (/compte browser check): a label-less card opened with a header row holding
  // only "Modifier", a blank band above the first value. No label: "Modifier" beside the summary.
  it('without a label: no header row, "Modifier" at the end of the summary\'s first line', () => {
    render(<ProfileSection title="Company" edit={() => <p>EDIT</p>}><p>SUMMARY</p></ProfileSection>);
    const action = screen.getByRole('button', { name: /templates.profile.edit\s+Company/ });
    const row = action.parentElement as HTMLElement;
    expect(row.classList.contains('dndev-grid-component')).toBe(true);
    expect(row.style.gridTemplateColumns).toBe('minmax(0, 1fr) auto');
    expect(row.contains(screen.getByText('SUMMARY'))).toBe(true);
    expect(action.compareDocumentPosition(screen.getByText('SUMMARY')) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
  });

  it('with a label: the header row, label then "Modifier"', () => {
    render(<ProfileCard label="Billing" edit={() => <p>EDIT</p>}><p>SUMMARY</p></ProfileCard>);
    const row = screen.getByRole('heading', { level: 3, name: 'Billing' }).parentElement as HTMLElement;
    expect(row.contains(screen.getByRole('button', { name: /templates.profile.edit\s+Billing/ }))).toBe(true);
    expect(row.contains(screen.getByText('SUMMARY'))).toBe(false);
  });

  it('has no action without an editor', () => {
    render(<ProfileSection title="Links">L</ProfileSection>);
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('ProfileCard groups', () => {
  it('lays several cards side by side in one section, each with its own heading and "Modifier"', () => {
    render(
      <ProfileSection title="Addresses" group>
        <ProfileCard label="Billing" edit={() => <p>EDIT</p>}>B</ProfileCard>
        <ProfileEntityCard entity={accountEntity} record={account} label="Delivery" fields={['companyName']} />
      </ProfileSection>
    );
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Billing', 'Delivery']);
    expect(screen.getByRole('button', { name: /templates.profile.edit\s+Billing/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /templates.profile.edit\s+Delivery/ })).toBeTruthy();
    // Both cards in one inner grid, beside the section's heading column.
    const cards = screen.getByRole('heading', { name: 'Billing' }).closest('.dndev-grid-component')!;
    expect(cards.contains(screen.getByRole('heading', { name: 'Delivery' }))).toBe(true);
    expect(cards.contains(screen.getByRole('heading', { name: 'Addresses' }))).toBe(false);
  });
});

describe('ProfileEntitySection', () => {
  // Owner 2026-12-01 (/compte): an empty VAT number read "—", nothing said it could be added.
  it('summarises the fields its conditions show for the record; empty: "Ajouter" when the viewer edits it, else a dash', () => {
    render(<ProfileEntitySection entity={accountEntity} record={account} title="Company" fields={['companyName', 'siret', 'companyId', 'vatNumber', 'approval']} />);
    // Settings rows: the label column with the value beside it (mockup).
    expect(document.querySelector('dl')?.getAttribute('data-orientation')).toBe('rows');
    const terms = Array.from(document.querySelectorAll('dt')).map((dt) => dt.textContent);
    expect(terms).toEqual(['label:companyName', 'label:siret', 'label:vatNumber', 'label:approval']);
    const values = Array.from(document.querySelectorAll('dd')).map((dd) => dd.textContent);
    expect(values).toEqual(['Salon', '94418616200011', 'templates.profile.add label:vatNumber', '—']);
    // "Ajouter" opens the card's editor, like "Modifier".
    const add = screen.getByRole('button', { name: /templates.profile.add\s+label:vatNumber/ });
    expect(add.getAttribute('data-variant')).toBe('link');
    fireEvent.click(add);
    expect(screen.getByRole('form', { name: 'section form' })).toBeTruthy();
    expect(state.formProps).toMatchObject({ fields: ['companyName', 'siret', 'companyId', 'vatNumber', 'approval'] });
  });

  it('keeps the dash for an empty value the viewer\'s role does not edit', () => {
    state.userRole = 'admin';
    const { unmount } = render(<ProfileEntitySection entity={accountEntity} record={account} title="Company" fields={['approval']} />);
    expect(screen.getByRole('button', { name: /templates.profile.add\s+label:approval/ })).toBeTruthy();
    unmount();
    state.userRole = 'user';
    render(<ProfileEntitySection entity={accountEntity} record={account} title="Company" fields={['approval']} />);
    expect(screen.queryByRole('button', { name: /templates.profile.add/ })).toBeNull();
    expect(document.querySelector('dd')?.textContent).toBe('—');
  });

  // Owner 2026-12-01 (/compte): "Entreprise" over a card heading "Identité de l'entreprise".
  it('has one heading, the section\'s: no card heading, "Modifier" named by the section title', () => {
    render(<ProfileEntitySection entity={accountEntity} record={account} title="Company" fields={['companyName']} />);
    expect(screen.getAllByRole('heading').map((h) => h.textContent)).toEqual(['Company']);
    expect(screen.getByRole('button', { name: /templates.profile.edit\s+Company/ })).toBeTruthy();
  });

  it('edits only its fields in place, buttons in place, then confirms and calls onSaved', () => {
    const onSaved = vi.fn();
    render(<ProfileEntitySection entity={accountEntity} record={account} title="Company" fields={['companyName', 'vatNumber']} onSaved={onSaved} />);
    fireEvent.click(screen.getByRole('button', { name: /templates.profile.edit\s+Company/ }));
    expect(state.formProps).toMatchObject({
      operation: 'edit',
      defaultValues: account,
      fields: ['companyName', 'vatNumber'],
      formId: 'profile-ProfileProbe-companyName-vatNumber',
      stickyActions: false,
      successPath: null,
      hideVisibilityInfo: true,
    });
    fireEvent.click(within(screen.getByRole('form', { name: 'section form' })).getByText('do-save'));
    expect(onSaved).toHaveBeenCalledTimes(1);
    expect(screen.getByText('templates.profile.saved')).toBeTruthy();
    expect(screen.getByText('Salon')).toBeTruthy();
  });

  it('shows the app summary instead of the field list', () => {
    render(<ProfileEntitySection entity={accountEntity} record={account} title="Address" fields={['companyName']} summary={<p>BLOCK</p>} />);
    expect(screen.getByText('BLOCK')).toBeTruthy();
    expect(document.querySelector('dl')).toBeNull();
  });
});
