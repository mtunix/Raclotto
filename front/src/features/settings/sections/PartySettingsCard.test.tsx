import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { useAuthStore } from '../../../AuthSlice';
import type { PartyDto, SessionDto } from '../../../api/generated/model';
import { me, session } from '../../../lib/api/__fixtures__/backendResponses';
import { report } from '../../../lib/api/changes';
import { FakeTransport } from '../../../lib/api/fakeTransport';
import { setTransport, type Transport } from '../../../lib/api/transport';
import { renderRoute } from '../../../testUtils';
import { PartySettingsCard } from './PartySettingsCard';

let fake: FakeTransport;
let previous: Transport;

const summary = ({ id, key, name, active, may_manage }: SessionDto) => ({ id, key, name, active, may_manage });
const kitchen: SessionDto = { ...session, party: null };
const garden: SessionDto = { ...session, id: session.id + 1, key: 'garden', name: 'Garden', party: null };
const attic: SessionDto = { ...session, id: session.id + 2, key: 'attic', name: 'Attic', active: false, party: null };
const bens: SessionDto = { ...session, id: session.id + 3, key: 'bens', name: 'Ben’s', may_manage: false, party: null };
const party = (id: number, ...sessions: SessionDto[]): PartyDto => ({ id, sessions: sessions.map(summary) });

beforeEach(() => {
    fake = new FakeTransport()
        .on('GET', '/sessions', [kitchen, garden, attic, bens])
        .on('GET', '/sessions/by-key', kitchen)
        .on('GET', '/stats', {});
    previous = setTransport(fake);
    useAuthStore.setState({ user: me });
});

afterEach(() => {
    setTransport(previous);
});

const linkButton = () => screen.getByRole('button', { name: /party\.link/ });

async function choose(name: string) {
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'party.choose' }));
    const options = await screen.findAllByText(name);
    fireEvent.click(options[options.length - 1]);
}

async function options(): Promise<string[]> {
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'party.choose' }));
    await waitFor(() => expect(document.querySelector('.ant-select-item-option')).not.toBeNull());
    return [...document.querySelectorAll('.ant-select-item-option')].map((option) => option.textContent ?? '');
}

describe('a session outside a party', () => {
    it('says so and offers the other sessions its manager manages, closed ones marked', async () => {
        renderRoute(<PartySettingsCard session={kitchen} />);

        expect(screen.getByText('party.none')).toBeInTheDocument();
        expect(await options()).toEqual(['Garden', 'Attic (party.closed)']);
        expect(fake.last('GET', '/sessions')?.query).toEqual({ include_inactive: true });
    });

    it('links the chosen session', async () => {
        const linked: SessionDto = { ...kitchen, party: party(1, kitchen, garden) };
        fake.on('POST', `/sessions/${kitchen.id}/party`, linked);
        renderRoute(<PartySettingsCard session={kitchen} />);
        expect(linkButton()).toBeDisabled();

        await choose('Garden');
        fireEvent.click(linkButton());

        expect(await screen.findByText('party.linked')).toBeInTheDocument();
        expect(fake.last('POST', `/sessions/${kitchen.id}/party`)?.body).toEqual({ session_id: garden.id });
    });

    it('keeps the choice while the list changes elsewhere, and drops one that is no longer there', async () => {
        let listed = [kitchen, garden, attic];
        fake.on('GET', '/sessions', () => listed);
        renderRoute(<PartySettingsCard session={kitchen} />, { sharedCache: true });
        await choose('Garden');

        listed = [kitchen, garden];
        await act(() => report({ type: 'sessionChangedElsewhere' }));
        expect(linkButton()).toBeEnabled();

        listed = [kitchen];
        await act(() => report({ type: 'sessionChangedElsewhere' }));
        expect(linkButton()).toBeDisabled();
        expect(screen.getByText('party.choose')).toBeInTheDocument();
    });

    it('says why linking was refused', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        fake.on('POST', `/sessions/${kitchen.id}/party`, () => {
            throw Object.assign(new Error('Request failed with status code 409'), {
                response: { status: 409, data: { errors: [{ code: 'api_error_code.party_conflict' }] } },
            });
        });
        renderRoute(<PartySettingsCard session={kitchen} />);

        await choose('Garden');
        fireEvent.click(linkButton());

        expect(await screen.findByText('apiError.api_error_code.party_conflict')).toBeInTheDocument();
    });
});

describe('a party of two', () => {
    const inParty: SessionDto = { ...kitchen, party: party(1, kitchen, attic) };
    const unlinkAttic = () => fireEvent.click(screen.getByRole('button', { name: 'party.unlink: Attic' }));

    it('is dissolved only once whoever takes a session out was told that this is for good', async () => {
        fake.on('DELETE', `/sessions/${attic.id}/party`, undefined);
        renderRoute(<PartySettingsCard session={inParty} />);

        unlinkAttic();
        const dialog = await screen.findByRole('dialog');
        expect(dialog).toHaveTextContent('party.dissolveMessage');
        fireEvent.click(within(dialog).getByRole('button', { name: 'common.cancel' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        expect(fake.last('DELETE', `/sessions/${attic.id}/party`)).toBeUndefined();

        unlinkAttic();
        fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'party.dissolve' }));

        expect(await screen.findByText('party.unlinked')).toBeInTheDocument();
        expect(fake.last('DELETE', `/sessions/${attic.id}/party`)).toBeDefined();
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });
});

describe('a session in a party', () => {
    const inParty: SessionDto = { ...kitchen, party: party(1, kitchen, attic, bens) };

    it('lists its sessions, marks this one and the closed ones, and offers to unlink only those its viewer manages', async () => {
        renderRoute(<PartySettingsCard session={inParty} />);

        const rows = screen.getAllByRole('listitem').filter((row) => row.classList.contains('item-list-row'));
        expect(rows.map((row) => within(row).getAllByText(/./)[0].textContent)).toEqual([kitchen.name, 'Attic', 'Ben’s']);
        expect(within(rows[0]).getByText('party.thisSession')).toBeInTheDocument();
        expect(within(rows[1]).getByText('party.closed')).toBeInTheDocument();
        expect(screen.getAllByRole('button', { name: /^party\.unlink/ }).map((button) => button.getAttribute('aria-label'))).toEqual([
            `party.unlink: ${kitchen.name}`,
            'party.unlink: Attic',
        ]);
        expect(await options()).toEqual(['Garden']);
    });

    it('unlinks a session', async () => {
        fake.on('DELETE', `/sessions/${attic.id}/party`, undefined);
        renderRoute(<PartySettingsCard session={inParty} />);

        fireEvent.click(screen.getByRole('button', { name: 'party.unlink: Attic' }));

        expect(await screen.findByText('party.unlinked')).toBeInTheDocument();
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        expect(fake.last('DELETE', `/sessions/${attic.id}/party`)).toBeDefined();
    });
});

it('shows the party but no controls to whoever does not manage the session', () => {
    const theirs = { ...kitchen, may_manage: false };
    renderRoute(<PartySettingsCard session={{ ...theirs, party: party(1, theirs, { ...bens, may_manage: true }) }} />);

    expect(screen.getByText('Ben’s')).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^party\.unlink/ })).toHaveLength(1);
    expect(fake.last('GET', '/sessions')).toBeUndefined();
});
