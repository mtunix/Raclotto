import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { mutate } from 'swr';
import { useAuthStore } from '../../../AuthSlice';
import type { SessionDto } from '../../../api/generated/model';
import { me, session } from '../../../lib/api/__fixtures__/backendResponses';
import { FakeTransport } from '../../../lib/api/fakeTransport';
import { setTransport, type Transport } from '../../../lib/api/transport';
import { currentPath, renderSessionRoutes } from '../../../testUtils';
import { INGREDIENT_PROMPT } from '../ingredientPrompt';
import { SessionSettingsSection } from './SessionSettingsSection';

let fake: FakeTransport;
let previous: Transport;
let listed: SessionDto[];
const writeText = vi.fn((_text: string) => Promise.resolve());
const other = { ...me, id: me.id + 1 };

beforeAll(() => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
});

beforeEach(async () => {
    // Changes refetch the session list through SWR's global cache.
    await mutate(() => true, undefined, { revalidate: false });
    writeText.mockClear();
    listed = [session];
    fake = new FakeTransport().on('GET', '/sessions', () => listed);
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

describe('the creator', () => {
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

describe('anyone but the creator', () => {
    beforeEach(() => {
        useAuthStore.setState({ user: other });
    });

    it('sees the session read-only, without renaming or ending it', async () => {
        await renderSection();

        expect(screen.getByText('settings.onlyCreatorManages')).toBeInTheDocument();
        expect(nameInput()).toBeDisabled();
        expect(screen.queryByRole('button', { name: 'common.save' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'session.endSession' })).not.toBeInTheDocument();
    });

    it('still shows the recap and exports and imports ingredients', async () => {
        await renderSection();

        expect(screen.getByRole('button', { name: /settings.export/ })).toBeEnabled();
        expect(screen.getByRole('button', { name: /settings.import/ })).toBeEnabled();
        fireEvent.click(screen.getByRole('button', { name: /recap.show/ }));

        expect(currentPath()).toBe(`/recap/${session.key}`);
    });

    it('may manage the session as an admin', async () => {
        useAuthStore.setState({ user: { ...other, is_admin: true } });
        await renderSection();

        expect(screen.queryByText('settings.onlyCreatorManages')).not.toBeInTheDocument();
        expect(nameInput()).toBeEnabled();
        expect(endButton()).toBeInTheDocument();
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
