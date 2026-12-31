import { fireEvent, screen, waitFor } from '@testing-library/react';
import { useAuthStore } from '../../../AuthSlice';
import type { EventConfigDto, SessionDto } from '../../../api/generated/model';
import { eventConfig, eventConfigs, eventTypes, me, partySession, session } from '../../../lib/api/__fixtures__/backendResponses';
import { FakeTransport } from '../../../lib/api/fakeTransport';
import { setTransport, type Transport } from '../../../lib/api/transport';
import { renderInSession } from '../../../testUtils';
import { EventSettingsSection } from './EventSettingsSection';

let fake: FakeTransport;
let previous: Transport;

beforeEach(() => {
    fake = new FakeTransport().on('GET', '/events/types', eventTypes);
    previous = setTransport(fake);
    useAuthStore.setState({ user: me });
});

afterEach(() => {
    setTransport(previous);
});

const configFetches = () => fake.requests.filter((r) => r.method === 'GET' && r.path === '/events/configs').length;
// A session in a party also shows the party's card, whose save comes after the session's.
const saveButton = () => screen.getAllByText('common.save')[0].closest('button') as HTMLElement;
const PAN_SWAP = 'events.types.pan_swap.name';
const toggle = () => screen.getByRole('switch', { name: PAN_SWAP });
const savedPanSwap = () =>
    fake.requests
        .filter((r) => r.method === 'POST' && r.path === '/events/configs')
        .map((r) => r.body as { event_type?: string })
        .filter((body) => body.event_type === 'pan_swap')
        .at(-1);
const frequency = () => screen.getByRole('spinbutton', { name: `${PAN_SWAP}: settings.shortestPause (settings.minutes)` });

// Saving refetches through SWR's global cache, so every test gets a session key of its own.
let sessions = 0;
async function renderSection(configs: EventConfigDto[], seenAs: Partial<SessionDto> = {}): Promise<SessionDto> {
    sessions += 1;
    const current = { ...session, ...seenAs, key: `events-${sessions}` };
    fake.on('GET', '/events/configs', configs);
    renderInSession(current, <EventSettingsSection />, { sharedCache: true });
    await waitFor(() => expect(configFetches()).toBe(1));
    await screen.findByText('events.types.pan_swap.name');
    return current;
}

describe('a session creator', () => {
    it("shows the session's config and offers no save until something changes", async () => {
        const current = await renderSection(eventConfigs);

        expect(fake.last('GET', '/events/configs')?.query).toEqual({ session_key: current.key });
        expect(toggle()).not.toBeChecked();
        expect(screen.queryByRole('spinbutton', { name: `${PAN_SWAP}: settings.shortestPause (settings.minutes)` })).not.toBeInTheDocument();
        expect(saveButton()).toBeDisabled();
    });

    it('shows the global config the session inherits and saves a change as its own', async () => {
        const current = await renderSection([{ ...eventConfig, session_id: null, enabled: true, frequency_minutes: 15 }]);
        fake.on('POST', '/events/configs', eventConfig);

        expect(toggle()).toBeChecked();
        expect(frequency()).toHaveValue('15');

        fireEvent.click(toggle());
        fireEvent.click(saveButton());

        expect(await screen.findByText('common.saved')).toBeInTheDocument();
        expect(savedPanSwap()).toEqual({
            event_type: 'pan_swap',
            enabled: false,
            frequency_minutes: 15,
            session_key: current.key,
        });
    });
});

it('lets a pause last up to a day, and says what the event has of its own', async () => {
    await renderSection([{ ...eventConfig, enabled: true, frequency_minutes: 90 }]);

    expect(frequency()).toHaveValue('90');
    expect(frequency()).toHaveAttribute('aria-valuemax', '1440');
    expect(frequency()).toHaveAccessibleDescription('settings.ownPause');
});

it('shows the configs read-only to whoever does not manage the session', async () => {
    await renderSection([], { may_manage: false });

    expect(screen.getByText('settings.onlyManagersManage')).toBeInTheDocument();
    expect(screen.queryByText('common.save')).not.toBeInTheDocument();
    expect(toggle()).toBeDisabled();
    expect(frequency()).toBeDisabled();
});

describe('a session in a party', () => {
    const HOUR = 'events.types.ingredient_of_the_hour.name';

    it("locks the shared types the party set and shows the party's card", async () => {
        const party = partySession.party;
        if (!party) throw new Error('The fixture session is in a party');
        fake.on('GET', '/events/party-configs', []);
        sessions += 1;
        fake.on('GET', '/events/configs', [
            ...eventConfigs,
            { ...eventConfig, id: 9, event_type: 'ingredient_of_the_hour', session_id: null, party_id: party.id, enabled: false },
        ]);
        renderInSession({ ...partySession, key: `events-${sessions}` }, <EventSettingsSection />, { sharedCache: true });
        await screen.findByText('settings.setByParty');

        expect(screen.getByRole('switch', { name: HOUR })).toBeDisabled();
        expect(screen.getByRole('switch', { name: HOUR })).not.toBeChecked();
        expect(toggle()).toBeEnabled();
        expect(screen.getByText('settings.partyEvents')).toBeInTheDocument();
    });
});
