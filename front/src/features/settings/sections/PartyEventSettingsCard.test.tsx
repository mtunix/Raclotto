import { fireEvent, screen, waitFor } from '@testing-library/react';
import { useAuthStore } from '../../../AuthSlice';
import type { EventConfigDto, PartyDto } from '../../../api/generated/model';
import { eventConfig, me, partySession } from '../../../lib/api/__fixtures__/backendResponses';
import { FakeTransport } from '../../../lib/api/fakeTransport';
import { setTransport, type Transport } from '../../../lib/api/transport';
import { renderRoute } from '../../../testUtils';
import { PartyEventSettingsCard } from './PartyEventSettingsCard';

let fake: FakeTransport;
let previous: Transport;

const own = partySession.party as PartyDto;
const TWIN = 'settings.partyEvents: events.types.twin_pan.name';
const HOUR = 'settings.partyEvents: events.types.ingredient_of_the_hour.name';
const twinOff: EventConfigDto = { ...eventConfig, id: 7, event_type: 'twin_pan', session_id: null, party_id: own.id, enabled: false };

beforeEach(() => {
    fake = new FakeTransport().on('GET', '/events/party-configs', [twinOff]).on('POST', '/events/party-configs', twinOff);
    previous = setTransport(fake);
    useAuthStore.setState({ user: { ...me, id: own.sessions[0].created_by_user_id ?? me.id, is_admin: false } });
});

afterEach(() => {
    setTransport(previous);
});

const saveButton = () => screen.getByRole('button', { name: 'common.save' });

it("shows the party's own configs and the defaults where it has none", async () => {
    renderRoute(<PartyEventSettingsCard party={own} />);

    await waitFor(() => expect(screen.getByRole('switch', { name: TWIN })).not.toBeChecked());
    expect(fake.last('GET', '/events/party-configs')?.query).toEqual({ party_id: own.id });
    expect(screen.getByRole('switch', { name: HOUR })).toBeChecked();
    expect(saveButton()).toBeDisabled();
});

it('saves every shared type for the party once something changed', async () => {
    renderRoute(<PartyEventSettingsCard party={own} />);
    await waitFor(() => expect(screen.getByRole('switch', { name: TWIN })).not.toBeChecked());

    fireEvent.click(screen.getByRole('switch', { name: HOUR }));
    fireEvent.click(saveButton());

    expect(await screen.findByText('common.saved')).toBeInTheDocument();
    const bodies = fake.requests.filter((r) => r.method === 'POST' && r.path === '/events/party-configs').map((r) => r.body);
    expect(bodies).toEqual([
        { party_id: own.id, event_type: 'ingredient_of_the_hour', enabled: false, frequency_minutes: 60 },
        { party_id: own.id, event_type: 'twin_pan', enabled: false, frequency_minutes: 30 },
    ]);
});

it('is read-only to whoever does not manage every session of the party', async () => {
    const mixed: PartyDto = { ...own, sessions: [own.sessions[0], { ...own.sessions[1], created_by_user_id: 999 }] };
    renderRoute(<PartyEventSettingsCard party={mixed} />);

    await waitFor(() => expect(screen.getByRole('switch', { name: TWIN })).toBeDisabled());
    expect(screen.getByText('settings.onlyPartyManagersManage')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'common.save' })).not.toBeInTheDocument();
});
