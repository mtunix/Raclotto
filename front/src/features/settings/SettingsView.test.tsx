import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { mutate } from 'swr';
import { useAuthStore } from '../../AuthSlice';
import type { SessionDto } from '../../api/generated/model';
import {
    grantedAdmin,
    ingredientExport,
    ingredientImport,
    ingredientReimport,
    ingredientsForUser,
    invite,
    me,
    session,
    users,
} from '../../lib/api/__fixtures__/backendResponses';
import { FakeTransport } from '../../lib/api/fakeTransport';
import { setTransport, type Transport } from '../../lib/api/transport';
import { currentPath, renderSessionRoutes } from '../../testUtils';
import { SettingsView } from './SettingsView';

let fake: FakeTransport;
let previous: Transport;
let invites = [invite];
let listed: SessionDto[];
const writeText = vi.fn((_text: string) => Promise.resolve());

beforeAll(() => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
});

beforeEach(async () => {
    // Changes refetch the session list through SWR's global cache.
    await mutate(() => true, undefined, { revalidate: false });
    invites = [invite];
    listed = [session];
    writeText.mockClear();
    fake = new FakeTransport()
        .on('GET', '/auth/me', me)
        .on('GET', '/sessions', () => listed)
        .on('GET', '/invites', () => invites)
        .on('GET', `/sessions/${session.id}/members`, []);
    previous = setTransport(fake);
    useAuthStore.setState({ user: me });
});

afterEach(() => {
    setTransport(previous);
});

const button = (label: string, scope: HTMLElement = document.body) =>
    within(scope).getAllByText(label).map((node) => node.closest('button')).find(Boolean) as HTMLElement;

async function renderSettings() {
    const result = renderSessionRoutes([{ path: 'settings', element: <SettingsView /> }], `/${session.id}/settings`, { sharedCache: true });
    await waitFor(() => expect(screen.getByPlaceholderText('common.enterName')).toHaveValue(me.name));
    return result;
}

async function openTab(label: string) {
    fireEvent.click(screen.getByText(label));
    await waitFor(() => expect(screen.getByText(label).closest('.ant-tabs-tab')).toHaveClass('ant-tabs-tab-active'));
}

describe('user settings', () => {
    it("loads the signed-in user's settings and saves nothing until one changes", async () => {
        await renderSettings();

        expect(button('common.save')).toBeDisabled();
        expect(screen.getByText('tags.meat')).toBeInTheDocument();
    });

    it('saves the changed name and diet, and signs the user in as the result', async () => {
        const saved = { ...me, name: 'Grace', meat: false };
        fake.on('PATCH', '/auth/me', saved);
        await renderSettings();

        fireEvent.change(screen.getByPlaceholderText('common.enterName'), { target: { value: 'Grace' } });
        fireEvent.click(screen.getByText('tags.meat'));
        fireEvent.click(button('common.save'));

        await waitFor(() => expect(useAuthStore.getState().user).toEqual(saved));
        expect(fake.last('PATCH', '/auth/me')?.body).toEqual({ name: 'Grace', meat: false });
        await waitFor(() => expect(button('common.save')).toBeDisabled());
    });

    it('settles the notice about new allergens with a changed diet, not with a new name', async () => {
        const due = { ...me, allergen_notice_due: true };
        fake.on('GET', '/auth/me', due).on('PATCH', '/auth/me', { ...due, name: 'Grace' });
        useAuthStore.setState({ user: due });
        await renderSettings();
        const notice = screen.getByText('diet.newAllergensHere');
        const diet = screen.getByText('settings.allOkToSnack');
        expect(notice.compareDocumentPosition(diet)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);

        fireEvent.change(screen.getByPlaceholderText('common.enterName'), { target: { value: 'Grace' } });
        fireEvent.click(button('common.save'));
        await waitFor(() => expect(fake.last('PATCH', '/auth/me')?.body).toEqual({ name: 'Grace' }));
        await waitFor(() => expect(button('common.save')).toBeDisabled());
        fireEvent.click(screen.getByText('tags.nuts'));
        fireEvent.click(button('common.save'));

        await waitFor(() => expect(fake.last('PATCH', '/auth/me')?.body).toEqual({ nuts: false, allergen_notice_due: false }));
    });

    it('closes the notice about new allergens without taking back what is being edited', async () => {
        const due = { ...me, allergen_notice_due: true };
        fake.on('GET', '/auth/me', due).on('PATCH', '/auth/me', me);
        useAuthStore.setState({ user: due });
        await renderSettings();
        fireEvent.click(screen.getByText('tags.nuts'));

        expect(screen.queryByRole('button', { name: 'diet.newAllergensSettings' })).not.toBeInTheDocument();
        fireEvent.click(button('common.close'));

        await waitFor(() => expect(screen.queryByText('diet.newAllergens')).not.toBeInTheDocument());
        await waitFor(() => expect(fake.last('PATCH', '/auth/me')?.body).toEqual({ allergen_notice_due: false }));
        fireEvent.click(button('common.save'));
        await waitFor(() => expect(fake.last('PATCH', '/auth/me')?.body).toEqual({ nuts: false }));
    });

    it('keeps the diet hierarchy: vegetarian food stays allowed while meat is', async () => {
        fake.on('PATCH', '/auth/me', me);
        await renderSettings();

        fireEvent.click(screen.getByText('tags.vegetarian'));
        expect(button('common.save')).toBeDisabled();
        fireEvent.click(screen.getByText('tags.meat'));
        fireEvent.click(screen.getByText('tags.vegetarian'));
        fireEvent.click(button('common.save'));

        await waitFor(() => expect(fake.last('PATCH', '/auth/me')).toBeDefined());
        expect(fake.last('PATCH', '/auth/me')?.body).toEqual({ meat: false, vegetarian: false });
    });
});

describe('session settings', () => {
    it('renames the session', async () => {
        const renamed: SessionDto = { ...session, name: 'Friday' };
        fake.on('PATCH', `/sessions/${session.id}`, () => {
            listed = [renamed];
            return renamed;
        });
        await renderSettings();
        await openTab('settings.sessionSettings');
        const panel = screen.getByRole('tabpanel');

        const name = within(panel).getByPlaceholderText('common.enterName');
        await waitFor(() => expect(name).toHaveValue(session.name));
        fireEvent.change(name, { target: { value: ' Friday ' } });
        fireEvent.click(button('common.save', panel));

        await waitFor(() => expect(within(panel).getByRole('button', { name: 'common.save' })).toBeDisabled());
        expect(name).toHaveValue('Friday');
        expect(fake.last('PATCH', `/sessions/${session.id}`)?.body).toEqual({ name: 'Friday' });
    });

    it('ends the session once confirmed and shows its recap', async () => {
        fake.on('POST', '/sessions/close', { ...session, active: false });
        await renderSettings();
        await openTab('settings.sessionSettings');

        fireEvent.click(screen.getByText('session.endSession'));
        const dialog = await screen.findByRole('dialog');
        fireEvent.click(button('session.endSession', dialog));

        await waitFor(() => expect(currentPath()).toBe(`/recap/${session.key}`));
        expect(fake.last('POST', '/sessions/close')?.body).toEqual({ key: session.key });
    });

    it("leaves renaming and ending to whoever manages the session", async () => {
        listed = [{ ...session, may_manage: false }];
        await renderSettings();
        await openTab('settings.sessionSettings');
        const panel = screen.getByRole('tabpanel');

        expect(await within(panel).findByText('settings.onlyManagersManage')).toBeInTheDocument();
        expect(within(panel).getByPlaceholderText('common.enterName')).toBeDisabled();
        expect(within(panel).queryByText('session.endSession')).not.toBeInTheDocument();
        expect(button('settings.export', panel)).toBeEnabled();
    });

    it('lets an admin end any session', async () => {
        useAuthStore.setState({ user: { ...me, id: me.id + 1, is_admin: true } });
        await renderSettings();
        await openTab('settings.sessionSettings');

        expect(await within(screen.getByRole('tabpanel')).findByText('session.endSession')).toBeInTheDocument();
    });

    it("exports the session's ingredients and copies them", async () => {
        fake.on('GET', '/ingredients/export', ingredientExport);
        await renderSettings();
        await openTab('settings.sessionSettings');

        fireEvent.click(button('settings.export', screen.getByRole('tabpanel')));

        const json = JSON.stringify(ingredientExport, null, 2);
        await waitFor(() => expect(writeText).toHaveBeenCalledWith(json));
        expect(fake.last('GET', '/ingredients/export')?.query).toEqual({ session_key: session.key });
        expect(within(await screen.findByRole('dialog')).getByRole('textbox')).toHaveValue(json);
    });

    it('imports pasted ingredients after staging them', async () => {
        fake.on('POST', '/ingredients/import', ingredientImport)
            .on('GET', '/ingredients', [])
            .on('GET', '/ingredients/available-counts', {});
        await renderSettings();
        await openTab('settings.sessionSettings');

        fireEvent.click(button('settings.import', screen.getByRole('tabpanel')));
        const dialog = await screen.findByRole('dialog');
        fireEvent.change(within(dialog).getByPlaceholderText('settings.pasteJsonHere'), {
            target: { value: JSON.stringify(ingredientExport) },
        });
        expect(within(dialog).getAllByPlaceholderText('ingredient.ingredientName')).toHaveLength(ingredientExport.ingredients.length);
        fireEvent.click(button('settings.import', dialog));

        await waitFor(() => expect(fake.last('POST', '/ingredients/import')).toBeDefined());
        const request = fake.last('POST', '/ingredients/import');
        expect(request?.query).toEqual({ session_key: session.key });
        expect((request?.body as { ingredients: { name: string }[] }).ingredients.map((i) => i.name))
            .toEqual(ingredientExport.ingredients.map((i) => i.name));
    });

    it('shows which allergens the file leaves open, and a click enters one', async () => {
        useAuthStore.setState({ user: { ...me, nuts: false } });
        fake.on('POST', '/ingredients/import', ingredientImport);
        await renderSettings();
        await openTab('settings.sessionSettings');
        fireEvent.click(button('settings.import', screen.getByRole('tabpanel')));
        const dialog = await screen.findByRole('dialog');
        fireEvent.change(within(dialog).getByPlaceholderText('settings.pasteJsonHere'), {
            target: { value: '{"ingredients": [{"name": "Pesto", "type": 2, "vegan": true, "egg": false, "gluten": true}]}' },
        });

        const chips = within(within(dialog).getByRole('group', { name: 'ingredient.allergens' }));
        expect(chips.getByRole('button', { name: 'tags.egg' })).toHaveAttribute('aria-pressed', 'false');
        expect(chips.getByRole('button', { name: 'tags.gluten' })).toHaveAttribute('aria-pressed', 'true');
        expect(within(dialog).getByText('settings.importUnchecked')).toBeInTheDocument();
        fireEvent.click(chips.getByRole('button', { name: 'tags.nuts, settings.notInFile' }));
        expect(chips.getByRole('button', { name: 'tags.nuts' })).toHaveAttribute('aria-pressed', 'true');

        fireEvent.click(button('settings.import', dialog));
        await waitFor(() => expect(fake.last('POST', '/ingredients/import')).toBeDefined());
        const [sent] = (fake.last('POST', '/ingredients/import')?.body as { ingredients: object[] }).ingredients;
        expect(sent).toMatchObject({ nuts: true, gluten: true, egg: false });
        expect(sent).not.toHaveProperty('shellfish');
    });

    it('shows what a reimport keeps: allergens already entered, which no click takes away', async () => {
        const [stored] = ingredientsForUser;
        fake.on('GET', '/ingredients', [{ ...stored, nuts: true }]);
        await renderSettings();
        await openTab('settings.sessionSettings');
        fireEvent.click(button('settings.import', screen.getByRole('tabpanel')));
        const dialog = await screen.findByRole('dialog');
        const row = { id: stored.id, name: 'Pesto', type: 2, vegan: true, nuts: false, egg: 'traces' };
        fireEvent.change(within(dialog).getByPlaceholderText('settings.pasteJsonHere'), {
            target: { value: JSON.stringify({ ingredients: [row] }) },
        });
        const chips = within(within(dialog).getByRole('group', { name: 'ingredient.allergens' }));
        expect(chips.getByRole('button', { name: 'tags.nuts' })).toHaveAttribute('aria-pressed', 'false');
        expect(chips.getByRole('button', { name: 'tags.egg, settings.unreadableInFile' })).toBeInTheDocument();
        expect(within(dialog).getByText('settings.allergenUnreadable')).toBeInTheDocument();

        fireEvent.click(within(dialog).getByText('settings.importModeUpdate'));

        // Only that they stay: whoever avoids no allergen hears nothing of checks.
        expect(within(dialog).getByText('settings.reimportKeeps')).toBeInTheDocument();
        act(() => useAuthStore.setState({ user: { ...me, nuts: false } }));
        expect(within(dialog).getByText('settings.reimportKeeps settings.reimportUnchecked')).toBeInTheDocument();
        await waitFor(() => expect(chips.getByRole('button', { name: 'tags.nuts' })).toHaveAttribute('aria-pressed', 'true'));
        expect(chips.getByRole('button', { name: 'tags.nuts' })).toBeDisabled();
    });

    it('shows the traits a file and the stored ingredient have, and enters the allergen with egg', async () => {
        const [stored] = ingredientsForUser;
        fake.on('GET', '/ingredients', [{ ...stored, traits: ['potato'] }]).on('POST', '/ingredients/reimport', ingredientReimport);
        await renderSettings();
        await openTab('settings.sessionSettings');
        fireEvent.click(button('settings.import', screen.getByRole('tabpanel')));
        const dialog = await screen.findByRole('dialog');
        const row = { id: stored.id, name: 'Potato', type: 1, vegan: true, egg: false };
        fireEvent.change(within(dialog).getByPlaceholderText('settings.pasteJsonHere'), {
            target: { value: JSON.stringify({ ingredients: [row] }) },
        });
        const traits = within(within(dialog).getByRole('group', { name: 'ingredient.countsAs' }));
        const trait = (name: string) => traits.getByRole('button', { name: `traits.${name}` });
        expect(traits.getByText('settings.traitsNotInFile')).toBeInTheDocument();
        expect(trait('potato')).toHaveAttribute('aria-pressed', 'false');

        fireEvent.click(within(dialog).getByText('settings.importModeUpdate'));
        await waitFor(() => expect(trait('potato')).toHaveAttribute('aria-pressed', 'true'));
        fireEvent.click(trait('egg'));

        const allergens = within(within(dialog).getByRole('group', { name: 'ingredient.allergens' }));
        expect(allergens.getByRole('button', { name: 'tags.egg' })).toHaveAttribute('aria-pressed', 'true');
        expect(allergens.getByRole('button', { name: 'tags.egg' })).toBeDisabled();
        fireEvent.click(button('settings.reimport', dialog));
        await waitFor(() => expect(fake.last('POST', '/ingredients/reimport')).toBeDefined());
        const [sent] = (fake.last('POST', '/ingredients/reimport')?.body as { ingredients: object[] }).ingredients;
        expect(sent).toMatchObject({ traits: ['potato', 'egg'], egg: true });
    });

    it('imports nothing while a pasted name is longer than the backend takes', async () => {
        await renderSettings();
        await openTab('settings.sessionSettings');

        fireEvent.click(button('settings.import', screen.getByRole('tabpanel')));
        const dialog = await screen.findByRole('dialog');
        const [first, ...rest] = ingredientExport.ingredients;
        fireEvent.change(within(dialog).getByPlaceholderText('settings.pasteJsonHere'), {
            target: { value: JSON.stringify({ ingredients: [{ ...first, name: 'x'.repeat(101) }, ...rest] }) },
        });

        expect(await within(dialog).findByText('settings.validationError.nameTooLong')).toBeInTheDocument();
        expect(within(dialog).getAllByPlaceholderText('ingredient.ingredientName')[0]).toHaveAttribute('maxlength', '100');
        expect(button('settings.import', dialog)).toBeDisabled();
    });
});

describe('password', () => {
    const passwordForm = () => screen.getByLabelText('settings.currentPassword').closest('form') as HTMLElement;

    async function fillPasswords(current: string, next: string, confirm = next) {
        await renderSettings();
        fireEvent.change(screen.getByLabelText('settings.currentPassword'), { target: { value: current } });
        fireEvent.change(screen.getByLabelText('settings.newPassword'), { target: { value: next } });
        fireEvent.change(screen.getByLabelText('auth.confirmPassword'), { target: { value: confirm } });
        fireEvent.click(button('settings.changePassword', passwordForm()));
    }

    it('changes the password and keeps this device signed in with the new token', async () => {
        fake.on('POST', '/auth/password', { token: 'new-token' });

        await fillPasswords('old-secret', 'new-secret');

        await waitFor(() => expect(useAuthStore.getState().token).toBe('new-token'));
        expect(fake.last('POST', '/auth/password')?.body).toEqual({ current_password: 'old-secret', new_password: 'new-secret' });
    });

    it('says when the current password is wrong', async () => {
        fake.on('POST', '/auth/password', () => {
            throw Object.assign(new Error('Bad Request'), { status: 400 });
        });

        await fillPasswords('wrong', 'new-secret');

        expect(await screen.findByText('settings.wrongPassword')).toBeInTheDocument();
    });

    it('sends nothing while the new password is too short or not repeated', async () => {
        await fillPasswords('old-secret', 'short');
        expect(await screen.findByText('auth.passwordTooShort')).toBeInTheDocument();

        fireEvent.change(screen.getByLabelText('settings.newPassword'), { target: { value: 'long-enough' } });
        fireEvent.change(screen.getByLabelText('auth.confirmPassword'), { target: { value: 'different' } });
        fireEvent.click(button('settings.changePassword', passwordForm()));
        expect(await screen.findByText('auth.passwordsDoNotMatch')).toBeInTheDocument();

        expect(fake.last('POST', '/auth/password')).toBeUndefined();
    });
});

describe('invites', () => {
    it("lists the user's invites and creates a link", async () => {
        const created = { ...invite, id: 2, token: 'new-token' };
        fake.on('POST', '/invites', () => {
            invites = [created, invite];
            return created;
        });
        await renderSettings();
        await openTab('common.invites');

        expect(await screen.findByText(invite.token)).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: /invite\.generate/ }));

        expect(await screen.findByText(created.token)).toBeInTheDocument();
        expect(fake.last('POST', '/invites')).toBeDefined();
    });

    it('is no tab for a guest, who keeps their account instead of changing a password', async () => {
        useAuthStore.setState({ user: { ...me, is_guest: true } });
        fake.on('GET', '/auth/me', { ...me, is_guest: true });
        await renderSettings();

        expect(screen.queryByText('common.invites')).not.toBeInTheDocument();
        expect(await screen.findByText('guest.keepAccount')).toBeInTheDocument();
        expect(screen.queryByText('settings.changePassword')).not.toBeInTheDocument();
    });
});

describe('admins', () => {
    const [, ben, , dora] = users;

    beforeEach(() => {
        useAuthStore.setState({ user: { ...me, is_admin: true } });
        fake.on('GET', '/users', users);
    });

    const adminSwitch = (name: string) => screen.getByRole('switch', { name });

    it('is a tab for admins only', async () => {
        useAuthStore.setState({ user: me });
        await renderSettings();

        expect(screen.queryByText('settings.admins')).not.toBeInTheDocument();
        expect(fake.last('GET', '/users')).toBeUndefined();
    });

    it("lists every user with their rights and leaves the admin's own to another admin", async () => {
        await renderSettings();
        await openTab('settings.admins');

        await waitFor(() => expect(adminSwitch(dora.name)).toBeChecked());
        expect(adminSwitch(ben.name)).not.toBeChecked();
        expect(adminSwitch(ben.name)).toBeEnabled();
        expect(adminSwitch(me.name)).toBeDisabled();
        expect(screen.getByText('settings.ownAdminLocked')).toBeInTheDocument();
    });

    it('grants admin to a user', async () => {
        fake.on('PATCH', `/users/${ben.id}`, grantedAdmin);
        await renderSettings();
        await openTab('settings.admins');

        fireEvent.click(await screen.findByRole('switch', { name: ben.name }));

        await waitFor(() => expect(adminSwitch(ben.name)).toBeChecked());
        expect(fake.last('PATCH', `/users/${ben.id}`)?.body).toEqual({ is_admin: true });
    });

    it('revokes an admin and keeps the switch when the backend refuses', async () => {
        fake.on('PATCH', `/users/${dora.id}`, () => {
            throw Object.assign(new Error('Forbidden'), { status: 403 });
        });
        await renderSettings();
        await openTab('settings.admins');

        fireEvent.click(await screen.findByRole('switch', { name: dora.name }));

        expect(fake.last('PATCH', `/users/${dora.id}`)?.body).toEqual({ is_admin: false });
        expect(await screen.findByText('settings.adminChangeFailed')).toBeInTheDocument();
        expect(adminSwitch(dora.name)).toBeChecked();
    });
});

describe('the way from the dashboard to the code of a screen', () => {
    beforeEach(() => {
        fake.on('GET', '/displays', []);
        Element.prototype.scrollIntoView = vi.fn();
    });
    afterEach(() => void Reflect.deleteProperty(Element.prototype, 'scrollIntoView'));

    const open = () =>
        renderSessionRoutes([{ path: 'settings', element: <SettingsView /> }], `/${session.id}/settings#screens`, { sharedCache: true });

    it('ends in the field to type it in', async () => {
        open();

        expect(await screen.findByRole('textbox', { name: 'display.code' })).toHaveFocus();
    });

    it('shows no screens to somebody who does not manage the session', async () => {
        listed = [{ ...session, may_manage: false }];
        open();

        expect(await screen.findByText('settings.onlyManagersManage')).toBeInTheDocument();
        expect(screen.queryByText('display.screens')).not.toBeInTheDocument();
        expect(fake.last('GET', '/displays')).toBeUndefined();
    });
});
