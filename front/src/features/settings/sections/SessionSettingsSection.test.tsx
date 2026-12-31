import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { mutate } from 'swr';
import { useAuthStore } from '../../../AuthSlice';
import type { SessionDto } from '../../../api/generated/model';
import { me, session } from '../../../lib/api/__fixtures__/backendResponses';
import { report } from '../../../lib/api/changes';
import { FakeTransport } from '../../../lib/api/fakeTransport';
import { setTransport, type Transport } from '../../../lib/api/transport';
import { currentPath, renderSessionRoutes } from '../../../testUtils';
import { INGREDIENT_PROMPT } from '../ingredientPrompt';
import { SessionSettingsSection } from './SessionSettingsSection';

let fake: FakeTransport;
let previous: Transport;
let listed: SessionDto[];
const writeText = vi.fn((_text: string) => Promise.resolve());

beforeAll(() => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
});

beforeEach(async () => {
    // Changes refetch the session list through SWR's global cache.
    await mutate(() => true, undefined, { revalidate: false });
    writeText.mockClear();
    listed = [session];
    fake = new FakeTransport().on('GET', '/sessions', () => listed).on('GET', `/sessions/${session.id}/members`, []);
    previous = setTransport(fake);
    useAuthStore.setState({ user: me });
});

afterEach(() => {
    setTransport(previous);
});

const nameInput = () => screen.getByPlaceholderText('common.enterName');
const saveButton = () => screen.getByRole('button', { name: 'common.save' });
const endButton = () => screen.getByRole('button', { name: 'session.endSession' });
const sessionClosed = () => {
    throw Object.assign(new Error('Request failed with status code 409'), {
        response: { status: 409, data: { errors: [{ code: 'api_error_code.session_closed' }] } },
    });
};

async function renderSection() {
    renderSessionRoutes([{ index: true, element: <SessionSettingsSection /> }], `/${session.id}`, { sharedCache: true });
    await waitFor(() => expect(nameInput()).toHaveValue(session.name));
}

describe('whoever manages the session', () => {
    it('may save a new name only when it differs and is not blank', async () => {
        await renderSection();
        expect(saveButton()).toBeDisabled();
        expect(nameInput()).toHaveAttribute('maxlength', '100');

        fireEvent.change(nameInput(), { target: { value: '   ' } });
        expect(saveButton()).toBeDisabled();
        fireEvent.change(nameInput(), { target: { value: 'Friday' } });
        expect(saveButton()).toBeEnabled();
    });

    it('renames the session with the name trimmed, also by pressing enter, and shows it renamed', async () => {
        const renamed: SessionDto = { ...session, name: 'Friday' };
        fake.on('PATCH', `/sessions/${session.id}`, () => {
            listed = [renamed];
            return renamed;
        });
        await renderSection();

        fireEvent.change(nameInput(), { target: { value: ' Friday ' } });
        fireEvent.keyDown(nameInput(), { key: 'Enter', code: 'Enter', keyCode: 13 });

        expect(await screen.findByText('common.saved')).toBeInTheDocument();
        expect(fake.last('PATCH', `/sessions/${session.id}`)?.body).toEqual({ name: 'Friday' });
        expect(nameInput()).toHaveValue('Friday');
        expect(saveButton()).toBeDisabled();
    });

    it('follows a name somebody else gives the session, but never over what is being typed', async () => {
        const renameElsewhere = async (name: string) => {
            listed = [{ ...session, name }];
            await act(() => report({ type: 'sessionChangedElsewhere' }));
        };
        await renderSection();

        await renameElsewhere('Saturday');
        expect(nameInput()).toHaveValue('Saturday');

        fireEvent.change(nameInput(), { target: { value: 'Fri' } });
        await renameElsewhere('Sunday');
        expect(nameInput()).toHaveValue('Fri');
        expect(saveButton()).toBeEnabled();
    });

    it.each([
        ['blanks between its words', 'Küche  und   Flur', 'Küche und Flur'],
        ['an umlaut in two parts and a character nobody sees', 'Ka\u0308se\u200B', 'Käse'],
    ])('settles on the name as it is stored, without %s', async (_, typed, stored) => {
        fake.on('PATCH', `/sessions/${session.id}`, () => {
            listed = [{ ...session, name: stored }];
            return listed[0];
        });
        await renderSection();

        fireEvent.change(nameInput(), { target: { value: typed } });
        fireEvent.click(saveButton());

        expect(await screen.findByText('common.saved')).toBeInTheDocument();
        expect(fake.last('PATCH', `/sessions/${session.id}`)?.body).toEqual({ name: stored });
        expect(nameInput()).toHaveValue(stored);
        expect(saveButton()).toBeDisabled();
    });

    it('shows the name somebody else gave the session right after one was saved here', async () => {
        fake.on('PATCH', `/sessions/${session.id}`, () => {
            listed = [{ ...session, name: 'Sunday' }];
            return { ...session, name: 'Friday' };
        });
        await renderSection();

        fireEvent.change(nameInput(), { target: { value: 'Friday' } });
        fireEvent.click(saveButton());

        expect(await screen.findByText('common.saved')).toBeInTheDocument();
        await waitFor(() => expect(nameInput()).toHaveValue('Sunday'));
        expect(saveButton()).toBeDisabled();
    });

    it('shows the stored name instead of a typed one to whoever may no longer manage the session', async () => {
        await renderSection();
        fireEvent.change(nameInput(), { target: { value: 'Fri' } });

        listed = [{ ...session, may_manage: false }];
        await act(() => report({ type: 'sessionChangedElsewhere' }));

        expect(nameInput()).toBeDisabled();
        expect(nameInput()).toHaveValue(session.name);
    });

    it('says why renaming was refused, such as a closed session', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        fake.on('PATCH', `/sessions/${session.id}`, sessionClosed);
        await renderSection();

        fireEvent.change(nameInput(), { target: { value: 'Friday' } });
        fireEvent.click(saveButton());

        expect(await screen.findByText('apiError.api_error_code.session_closed')).toBeInTheDocument();
    });

    it('keeps the old name when renaming fails', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        fake.on('PATCH', `/sessions/${session.id}`, () => {
            throw Object.assign(new Error('Request failed with status code 500'), { status: 500 });
        });
        await renderSection();

        fireEvent.change(nameInput(), { target: { value: 'Friday' } });
        fireEvent.click(saveButton());

        expect(await screen.findByText('common.saveFailed')).toBeInTheDocument();
        expect(nameInput()).toHaveValue('Friday');
        await waitFor(() => expect(saveButton()).toBeEnabled());
    });

    it('ends the session only once confirmed, then shows its recap', async () => {
        fake.on('POST', '/sessions/close', { ...session, active: false });
        await renderSection();

        fireEvent.click(endButton());
        const dialog = await screen.findByRole('dialog');
        fireEvent.click(within(dialog).getByRole('button', { name: 'common.cancel' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        expect(fake.last('POST', '/sessions/close')).toBeUndefined();

        fireEvent.click(endButton());
        fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'session.endSession' }));

        await waitFor(() => expect(currentPath()).toBe(`/recap/${session.key}`));
        expect(fake.last('POST', '/sessions/close')?.body).toEqual({ key: session.key });
    });

    it('stays in the session when ending it fails', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        fake.on('POST', '/sessions/close', () => {
            throw Object.assign(new Error('Request failed with status code 500'), { status: 500 });
        });
        await renderSection();

        fireEvent.click(endButton());
        fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'session.endSession' }));

        expect(await screen.findByText('session.closeFailed')).toBeInTheDocument();
        expect(screen.getByRole('dialog')).toBeInTheDocument();
    });
});

describe('anyone else', () => {
    beforeEach(() => {
        listed = [{ ...session, may_manage: false, may_delete: false }];
    });

    it('sees the session read-only, without renaming or ending it', async () => {
        await renderSection();

        expect(screen.getByText('settings.onlyManagersManage')).toBeInTheDocument();
        expect(nameInput()).toBeDisabled();
        expect(screen.queryByRole('button', { name: 'common.save' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'session.endSession' })).not.toBeInTheDocument();
        expect(screen.queryByText('coHosts.title')).not.toBeInTheDocument();
        expect(fake.last('GET', `/sessions/${session.id}/members`)).toBeUndefined();
    });

    it('still shows the recap and exports and imports ingredients', async () => {
        await renderSection();

        expect(screen.getByRole('button', { name: /settings.export/ })).toBeEnabled();
        expect(screen.getByRole('button', { name: /settings.import/ })).toBeEnabled();
        fireEvent.click(screen.getByRole('button', { name: /recap.show/ }));

        expect(currentPath()).toBe(`/recap/${session.key}`);
    });
});

it('shows the prompt for generating ingredients and copies it', async () => {
    await renderSection();

    fireEvent.click(screen.getByRole('button', { name: /settings.viewPrompt/ }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('textbox')).toHaveValue(INGREDIENT_PROMPT);
    fireEvent.click(within(dialog).getByRole('button', { name: /settings.copyPrompt/ }));

    await waitFor(() => expect(writeText).toHaveBeenCalledWith(INGREDIENT_PROMPT));
    expect(await screen.findByText('settings.copiedToClipboard')).toBeInTheDocument();
});
