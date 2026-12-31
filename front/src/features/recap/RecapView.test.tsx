import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { useAuthStore } from '../../AuthSlice';
import type { SessionRecapDto } from '../../api/generated/model';
import { bingo, me, sessionRecap } from '../../lib/api/__fixtures__/backendResponses';
import { FakeTransport } from '../../lib/api/fakeTransport';
import { setTransport, type Transport } from '../../lib/api/transport';
import { currentPath, renderRoutes, settle, setViewportWidth } from '../../testUtils';
import { RecapView } from './RecapView';
import { FROM_RECAP } from './story/openedFrom';

let fake: FakeTransport;
let previous: Transport;

beforeEach(() => {
    fake = new FakeTransport().on('GET', '/bingo', { game: null });
    previous = setTransport(fake);
});

afterEach(() => {
    setTransport(previous);
});

function renderRecap(recap: SessionRecapDto | (() => never)) {
    fake.on('GET', '/sessions/recap', recap);
    return renderRoutes([{ path: '/recap/:sessionKey', element: <RecapView /> }], `/recap/${sessionRecap.session.key}`);
}

it('shows the best and the boldest pan and ranks the participants by XP', async () => {
    renderRecap(sessionRecap);

    expect(await screen.findByText(sessionRecap.session.name)).toBeInTheDocument();
    expect(fake.last('GET', '/sessions/recap')?.query).toEqual({ session_key: sessionRecap.session.key });
    expect(screen.getByText('recap.bestPan')).toBeInTheDocument();
    expect(screen.getByText('recap.boldestPan')).toBeInTheDocument();
    expect(screen.getByText(`${sessionRecap.boldest_pan?.xp} XP`)).toBeInTheDocument();
    expect(screen.queryByText('recap.worstPan')).not.toBeInTheDocument();

    const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(sessionRecap.participants.length);
    sessionRecap.participants.forEach((participant, rank) => {
        expect(within(rows[rank]).getByText(participant.user.name)).toBeInTheDocument();
    });
    expect(within(rows[0]).getAllByRole('cell')[0]).toHaveTextContent(/^1$/);
});

it('names who won the last bingo, and says nothing of one that nobody won or played', async () => {
    fake.on('GET', '/bingo', bingo);
    const { unmount } = renderRecap(sessionRecap);
    const winners = await screen.findByRole('list', { name: 'bingo.winners' });
    expect(winners).toHaveTextContent(bingo.game!.winners[0].user.name);
    // Nobody plays on in a session that is over.
    expect(screen.queryByText(/bingo\.players/)).not.toBeInTheDocument();
    expect(fake.last('GET', '/bingo')?.query).toEqual({ session_key: sessionRecap.session.key });
    unmount();

    for (const game of [null, { ...bingo.game!, winners: [] }]) {
        fake.on('GET', '/bingo', { game });
        const { unmount: leave } = renderRecap(sessionRecap);
        await screen.findByText(sessionRecap.session.name);
        await settle();
        expect(screen.queryByText('bingo.title')).not.toBeInTheDocument();
        leave();
    }
});

it('puts the figures under the name on a phone, so the table fits without scrolling', async () => {
    setViewportWidth(390);
    renderRecap(sessionRecap);

    const table = await screen.findByRole('table');
    expect(within(table).getAllByRole('columnheader').map((header) => header.textContent)).toEqual(['', 'recap.who', 'XP']);
    const first = within(table).getAllByRole('row')[1];
    expect(within(first).getByText(sessionRecap.participants[0].user.name)).toBeInTheDocument();
    expect(within(first).getByText(/dashboard\.panCount/)).toBeInTheDocument();
    expect(within(first).getByText(/recap\.ratingsGivenCount/)).toBeInTheDocument();
});

it('says so when nobody rolled', async () => {
    renderRecap({
        ...sessionRecap,
        pan_count: 0,
        rating_count: 0,
        best_pan: null,
        worst_pan: null,
        boldest_pan: null,
        favorite_ingredient: null,
        participants: [],
    });

    expect(await screen.findByText('recap.nothingRolled')).toBeInTheDocument();
});

it('goes back to an open session, or to the sessions once it is closed', async () => {
    renderRecap({ ...sessionRecap, session: { ...sessionRecap.session, active: true } });
    fireEvent.click(await screen.findByText('recap.backToSession'));
    await waitFor(() => expect(currentPath()).toBe(`/${sessionRecap.session.id}/dashboard`));
});

it('goes back to the sessions from a closed one', async () => {
    renderRecap({ ...sessionRecap, session: { ...sessionRecap.session, active: false } });
    fireEvent.click(await screen.findByText('session.backToSessions'));
    await waitFor(() => expect(currentPath()).toBe('/'));
});

it('says the session is unknown when the recap fails', async () => {
    renderRecap(() => {
        throw Object.assign(new Error('Not Found'), { status: 404 });
    });

    expect(await screen.findByText('session.sessionNotFound')).toBeInTheDocument();
});

it("shows the photos of its pans, and lets whoever manages the session remove one once it is closed", async () => {
    useAuthStore.setState({ user: { ...me, is_admin: false } });
    const best = { ...sessionRecap.best_pan!, user_id: me.id + 1, session_active: false, may_remove_photo: true };
    renderRecap({ ...sessionRecap, best_pan: { ...best, photo: '/api/pictures/best' }, boldest_pan: null });

    expect(await screen.findByRole('img', { name: 'panPhoto.alt' })).toHaveAttribute('src', '/api/pictures/best');
    fireEvent.click(screen.getByRole('button', { name: 'panPhoto.title' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('button', { name: /panPhoto\.remove/ })).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: /panPhoto\.take/ })).not.toBeInTheDocument();
});

it('drops a photo that was removed meanwhile when the user comes back, and keeps the page when asking fails', async () => {
    const withPhoto = { ...sessionRecap, best_pan: { ...sessionRecap.best_pan!, photo: '/api/pictures/best' } };
    renderRecap(withPhoto);
    await screen.findByRole('img', { name: 'panPhoto.alt' });

    // SWR asks again on focus at most every five seconds.
    const now = Date.now();
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => now + 10_000);
    fake.on('GET', '/sessions/recap', sessionRecap);
    fireEvent.focus(window);
    await waitFor(() => expect(screen.queryByRole('img', { name: 'panPhoto.alt' })).not.toBeInTheDocument());

    clock.mockImplementation(() => now + 20_000);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const asked = fake.requests.length;
    fake.on('GET', '/sessions/recap', () => {
        throw new Error('offline');
    });
    fireEvent.focus(window);
    await waitFor(() => expect(fake.requests.length).toBeGreaterThan(asked));
    await settle();
    expect(screen.getByText(sessionRecap.session.name)).toBeInTheDocument();
    expect(screen.queryByText('session.sessionNotFound')).not.toBeInTheDocument();
});

it('leads whoever rolled there to their own evening, and nobody else', async () => {
    const [ada, ...others] = sessionRecap.participants;
    useAuthStore.setState({ user: { ...me, id: ada.user.id } });
    const { router, unmount } = renderRecap({ ...sessionRecap, participants: [{ ...ada, pan_count: 1 }, ...others] });
    fireEvent.click(await screen.findByRole('button', { name: /myRecap\.open/ }));
    await waitFor(() => expect(currentPath()).toBe(`/recap/${sessionRecap.session.key}/me`));
    // By which closing knows to go back here.
    expect(router.state.location.state).toEqual(FROM_RECAP);
    unmount();

    renderRecap({ ...sessionRecap, participants: [{ ...ada, pan_count: 0 }, ...others] });
    expect(await screen.findByRole('table')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /myRecap\.open/ })).not.toBeInTheDocument();
});
