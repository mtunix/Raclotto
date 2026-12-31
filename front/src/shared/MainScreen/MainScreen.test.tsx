import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { type RouteObject } from 'react-router';
import { useAppStore } from '../../AppSlice';
import { useAuthStore } from '../../AuthSlice';
import type { BingoGameDto, CheerData, EventDto, SessionDto } from '../../api/generated/model';
import { bingo, events as recorded, me, session } from '../../lib/api/__fixtures__/backendResponses';
import { announcedAt, sessionEvent } from '../../lib/api/__fixtures__/sessionEvents';
import { report } from '../../lib/api/changes';
import { FakeTransport } from '../../lib/api/fakeTransport';
import { setTransport, type Transport } from '../../lib/api/transport';
import { renderRoutes, settle } from '../../testUtils';
import { useBingo } from '../bingo/useBingo';
import { CurrentSessionProvider } from '../currentSession';
import { MainScreen } from './MainScreen';

let fake: FakeTransport;
let previous: Transport;
// Announced just now: a trade is over after ten minutes.
const events = recorded.map((event) => announcedAt(new Date().toISOString(), event));
const swap = events.find((event) => event.event_type === 'pan_swap')!;
let pendingEvents = events;
const hourEvent = events.find((event) => event.event_type === 'ingredient_of_the_hour')!;

beforeEach(() => {
    pendingEvents = events;
    fake = new FakeTransport()
        .on('GET', '/events', () => pendingEvents)
        .on('GET', '/bingo', { game: null })
        .on('POST', `/events/${hourEvent.id}/dismiss`, undefined)
        .on('POST', `/events/${events[0].id}/dismiss`, undefined);
    previous = setTransport(fake);
    useAuthStore.setState({ user: null });
    useAppStore.setState({ removeWidthCap: false });
});

afterEach(() => {
    setTransport(previous);
});

// Events are invalidated through SWR's global cache, so every test gets a session key of its own.
let sessions = 0;
let routes: RouteObject[];
function inSession(): SessionDto {
    sessions += 1;
    const current = { ...session, key: `main-screen-${sessions}` };
    routes = [{
        path: '/:sessionId',
        element: <CurrentSessionProvider session={current}><MainScreen /></CurrentSessionProvider>,
        children: [
            { index: true, element: <p>home</p> },
            { path: 'dashboard', element: <p>big screen</p> },
            { path: 'generate', element: <p>roll</p> },
            { path: 'history', element: <p>pans</p> },
            { path: 'settings', element: <p>form</p> },
        ],
    }];
    return current;
}

it("shows the session's header and loads its events", async () => {
    const current = inSession();
    renderRoutes(routes, `/${current.id}`, { sharedCache: true });

    expect(screen.getAllByText(current.name).length).toBeGreaterThan(0);
    expect(screen.getByText('home')).toBeInTheDocument();
    expect(await screen.findByText(/^events\.types\.pan_swap\.message/)).toBeInTheDocument();
    expect(fake.last('GET', '/events')?.query).toEqual({ session_key: current.key });
});

it('lifts the width cap when a view asks for it', async () => {
    const current = inSession();
    useAppStore.setState({ removeWidthCap: true });
    const { container } = renderRoutes(routes, `/${current.id}`, { sharedCache: true });

    expect(container.querySelector('.main-screen')).toHaveClass('main-screen-wide');
    await settle();
});

it("heads a view with its route's title", async () => {
    const current = inSession();
    renderRoutes(routes, `/${current.id}/history`, { sharedCache: true });

    expect(screen.getByRole('heading', { level: 1, name: 'toolbar.historyTitle' })).toBeInTheDocument();
    expect(screen.getByText('pans')).toBeInTheDocument();
    await settle();
});

it('dismisses the newest event and refetches the rest', async () => {
    const current = inSession();
    fake.on('POST', `/events/${events[0].id}/dismiss`, () => {
        pendingEvents = [];
        return undefined;
    });
    renderRoutes(routes, `/${current.id}`, { sharedCache: true });

    fireEvent.click(await screen.findByText('events.dismiss'));

    await waitFor(() => expect(screen.queryByText(/^events\.types\.pan_swap\.message/)).not.toBeInTheDocument());
    expect(fake.last('POST', `/events/${events[0].id}/dismiss`)).toBeDefined();
});

it('keeps what a roll set off to itself while the pan is still being drawn', async () => {
    const current = inSession();
    pendingEvents = [];
    renderRoutes(routes, `/${current.id}`, { sharedCache: true });
    await settle();
    act(() => useAppStore.getState().setRoll("drawing"));
    pendingEvents = events;
    await act(() => report({ type: 'eventDismissed', sessionKey: current.key }));
    await settle();
    expect(screen.queryByText(/^events\.types\.pan_swap\.message/)).not.toBeInTheDocument();

    act(() => useAppStore.getState().setRoll("none"));

    expect(screen.getByText(/^events\.types\.pan_swap\.message/)).toBeInTheDocument();
    await settle();
});

it('announces the ingredient of the hour once as a toast and keeps it out of the notice', async () => {
    const current = inSession();
    renderRoutes(routes, `/${current.id}`, { sharedCache: true });

    expect(await screen.findByText('events.types.ingredient_of_the_hour.message')).toBeInTheDocument();
    await waitFor(() => expect(fake.last('POST', `/events/${hourEvent.id}/dismiss`)).toBeDefined());
    expect(screen.getByRole('status')).toHaveTextContent('events.types.pan_swap.message');
    expect(fake.requests.filter((request) => request.method === 'POST')).toHaveLength(1);
});

describe('a greeting from another table', () => {
    const cheer = (id: number, greeting: CheerData['greeting'], secondsAgo: number) =>
        sessionEvent('cheer', { greeting, user_name: 'Ines', session_name: 'Garden' }, { id, created_at: new Date(Date.now() - secondsAgo * 1000).toISOString() });
    const golden = sessionEvent('golden_pan', { user_id: 1, user_name: 'Ada' }, { id: 800, created_at: new Date(Date.now() - 60_000).toISOString() });

    it('stands beside what else there is, the newest of them, and goes with those before it', async () => {
        const current = inSession();
        pendingEvents = [cheer(903, 'cheers', 5), cheer(902, 'more_cheese', 30), cheer(901, 'doing_great', 125), golden];
        for (const { id } of pendingEvents) fake.on('POST', `/events/${id}/dismiss`, undefined);
        renderRoutes(routes, `/${current.id}`, { sharedCache: true });

        expect(await screen.findByText(/^events\.cheer\.message/)).toBeInTheDocument();
        const [first, second, ...more] = screen.getAllByRole('status');
        expect(more).toEqual([]);
        expect(first).toHaveTextContent('events.types.golden_pan.message');
        fireEvent.click(within(second).getByRole('button', { name: /events\.dismiss/ }));

        await waitFor(() => expect(fake.requests.filter(({ method }) => method === 'POST').map(({ path }) => path)).toEqual([
            '/events/903/dismiss', '/events/902/dismiss',
        ]));
        await settle();
    });

    it('is told on the dashboard at once, as it is about no pan', async () => {
        const current = inSession();
        pendingEvents = [cheer(903, 'cheers', 1)];
        renderRoutes(routes, `/${current.id}/dashboard`, { sharedCache: true });

        expect(await screen.findByText(/^events\.cheer\.message/)).toBeInTheDocument();
        await settle();
    });

    it('waits until the pan is drawn', async () => {
        const current = inSession();
        pendingEvents = [];
        renderRoutes(routes, `/${current.id}`, { sharedCache: true });
        await settle();
        act(() => useAppStore.getState().setRoll('drawing'));
        pendingEvents = [cheer(903, 'cheers', 1)];
        await act(() => report({ type: 'eventDismissed', sessionKey: current.key }));
        await settle();
        expect(screen.queryByText(/^events\.cheer\.message/)).not.toBeInTheDocument();

        act(() => useAppStore.getState().setRoll('none'));

        expect(screen.getByText(/^events\.cheer\.message/)).toBeInTheDocument();
    });
});

it('keeps a cheese strike in view beside the newest event, with no way to dismiss it, and drops one that is over', async () => {
    const current = inSession();
    const strike = sessionEvent('cheese_strike', { minutes: 15 }, { id: 900 });
    pendingEvents = [strike, events[0]];
    renderRoutes(routes, `/${current.id}`, { sharedCache: true });

    expect(await screen.findByText('events.cheeseStrikeUntil')).toBeInTheDocument();
    expect(screen.getByText(/^events\.types\.pan_swap\.message/)).toBeInTheDocument();
    expect(screen.getAllByText('events.dismiss')).toHaveLength(1);

    pendingEvents = [announcedAt('2026-01-01T20:00:00+01:00', strike)];
    fireEvent.click(screen.getByText('events.dismiss'));
    await waitFor(() => expect(screen.queryAllByRole('status')).toEqual([]));
});

it('keeps a trade of the user in view though a golden pan came after it', async () => {
    useAuthStore.setState({ user: me });
    const golden = sessionEvent('golden_pan', { user_id: me.id + 1, user_name: 'Ada' }, { id: 901 });
    pendingEvents = [golden, { ...swap, data: { ...swap.data!, pan2_user_id: me.id } }];
    const current = inSession();
    renderRoutes(routes, `/${current.id}`, { sharedCache: true });

    expect((await screen.findAllByRole('status')).map((notice) => notice.textContent)).toEqual(['events.types.pan_swap.message events.tradedPansevents.dismiss']);
});

it('warns of every allergen somebody added to a pan of theirs, above the other notice and until each is dismissed', async () => {
    const added = (id: number, ingredient_name: string) => sessionEvent(
        'allergen_added', { ingredient_name, allergens: ['egg'], pan_name: 'Crispy' }, { id },
    );
    pendingEvents = [events[0], added(902, 'Aioli'), added(901, 'Quiche')];
    fake.on('POST', '/events/902/dismiss', undefined);
    const current = inSession();
    renderRoutes(routes, `/${current.id}`, { sharedCache: true });

    const warnings = await screen.findAllByRole('alert');
    expect(warnings.map((warning) => warning.textContent)).toEqual(Array(2).fill('events.allergenAdded.yoursevents.dismiss'));
    expect(warnings[1].compareDocumentPosition(screen.getByRole('status'))).toBe(Node.DOCUMENT_POSITION_FOLLOWING);

    fireEvent.click(within(warnings[0]).getByText('events.dismiss'));
    await waitFor(() => expect(fake.last('POST', '/events/902/dismiss')).toBeDefined());
});

it('says on the dashboard, which the table may see, only that there is a message', async () => {
    pendingEvents = [sessionEvent('allergen_added', { ingredient_name: 'Aioli', allergens: ['egg'], pan_name: 'Crispy', eater_name: 'Oma' }, { id: 902 })];
    const current = inSession();
    renderRoutes(routes, `/${current.id}/dashboard`, { sharedCache: true });

    expect((await screen.findByRole('alert')).textContent).toBe('events.allergenAdded.hiddenevents.allergenAdded.show');
    fireEvent.click(screen.getByText('events.allergenAdded.show'));

    expect(await screen.findByText('events.allergenAdded.theirs')).toBeInTheDocument();
    expect(screen.getByText('pans')).toBeInTheDocument();
});

it('tells the user in the second person of what is about them, but not on the dashboard, which speaks to the table', async () => {
    useAuthStore.setState({ user: me });
    const created_at = new Date(Date.now() - 60_000).toISOString();
    pendingEvents = [sessionEvent('golden_pan', { user_id: me.id, user_name: 'Ada' }, { id: 903, created_at })];
    const current = inSession();
    const { router } = renderRoutes(routes, `/${current.id}/history`, { sharedCache: true });
    expect(await screen.findByText('events.yours.golden_pan')).toBeInTheDocument();

    await act(() => router.navigate(`/${current.id}/dashboard`));

    expect(screen.getByText('events.types.golden_pan.message')).toBeInTheDocument();
});

it('keeps an event from the table for as long as its pan is kept from the dashboard', async () => {
    const current = inSession();
    pendingEvents = [announcedAt(new Date().toISOString(), swap)];
    const { router } = renderRoutes(routes, `/${current.id}/history`, { sharedCache: true });
    expect(await screen.findByText(/^events\.types\.pan_swap\.message/)).toBeInTheDocument();

    await act(() => router.navigate(`/${current.id}/dashboard`));

    expect(screen.queryByText(/^events\.types\.pan_swap\.message/)).not.toBeInTheDocument();
});

describe("a bingo won with a pan another phone rolled", () => {
    const later: EventDto = sessionEvent('bingo', { winners: [{ user_id: 77, user_name: 'Ada' }], pans: 5, game: 'game' }, { id: 950 });
    let game: BingoGameDto;

    function Winners() {
        const shown = useBingo();
        return <p>{`won: ${shown?.winners.map(({ user }) => user.name).join() ?? 'unknown'}`}</p>;
    }

    beforeEach(() => {
        vi.useFakeTimers();
        pendingEvents = [];
        game = { ...bingo.game!, key: 'game', turn: 4, winners: [] };
        fake.on('GET', '/bingo', () => ({ game }));
    });
    afterEach(() => vi.useRealTimers());

    const pass = (seconds: number) => act(() => vi.advanceTimersByTimeAsync(seconds * 1000));
    const notice = () => screen.queryByText(/^events\.bingo\.message/) !== null;
    const won = () => screen.queryByText('won: Ada') !== null;

    async function open(view: '' | '/dashboard') {
        const current = inSession();
        routes[0].children = [{ index: true, element: <Winners /> }, { path: 'dashboard', element: <Winners /> }];
        renderRoutes(routes, `/${current.id}${view}`, { sharedCache: true });
        await pass(0);
        expect(screen.getByText('won:')).toBeInTheDocument();
        return current;
    }

    function win() {
        pendingEvents = [announcedAt(new Date().toISOString(), later)];
        game = { ...game, turn: 5, winners: [{ user: { ...bingo.game!.winners[0].user, name: 'Ada' }, turn: 5 }] };
    }

    it.each([
        ['the events', '', 'eventDismissed'],
        ['the game', '', 'bingoChanged'],
        ['the events, on the dashboard', '/dashboard', 'eventDismissed'],
        ['the game, on the dashboard', '/dashboard', 'bingoChanged'],
    ] as const)('is told with the game five seconds after %s heard of it', async (_, view, type) => {
        const { key } = await open(view);
        win();

        await act(() => report({ type, sessionKey: key }));
        await pass(4.9);
        expect([notice(), won()]).toEqual([false, false]);

        await pass(0.2);
        expect([notice(), won()]).toEqual([true, true]);
    });

    it('holds back no other event', async () => {
        const { key } = await open('');
        win();
        pendingEvents = [...pendingEvents, ...events];

        await act(() => report({ type: 'eventDismissed', sessionKey: key }));
        await pass(0);

        expect(screen.getByText(/^events\.types\.pan_swap\.message/)).toBeInTheDocument();
        expect(notice()).toBe(false);
    });
});

it('reminds a guest to keep their account and leads to the settings', async () => {
    useAuthStore.setState({ user: { ...me, is_guest: true } });
    const current = inSession();
    const { router } = renderRoutes(routes, `/${current.id}`, { sharedCache: true });

    expect(screen.getByText('guest.notice')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'guest.keepAccountButton' }));

    await waitFor(() => expect(router.state.location.pathname).toBe(`/${current.id}/settings`));
});

it('reminds no one with an account', async () => {
    useAuthStore.setState({ user: me });
    const current = inSession();
    renderRoutes(routes, `/${current.id}`, { sharedCache: true });

    expect(screen.queryByText('guest.notice')).not.toBeInTheDocument();
    await settle();
});

describe('the notice about new allergens', () => {
    const due = { ...me, allergen_notice_due: true };

    beforeEach(() => fake.on('PATCH', '/auth/me', me));

    it('shows to whoever had an account before them, and to no one else', async () => {
        useAuthStore.setState({ user: due });
        const current = inSession();
        renderRoutes(routes, `/${current.id}`, { sharedCache: true });
        expect(screen.getByText('diet.newAllergens')).toBeInTheDocument();

        act(() => useAuthStore.setState({ user: me }));

        expect(screen.queryByText('diet.newAllergens')).not.toBeInTheDocument();
        await settle();
    });

    it('is settled on the server by closing it', async () => {
        useAuthStore.setState({ user: due });
        const current = inSession();
        renderRoutes(routes, `/${current.id}`, { sharedCache: true });

        fireEvent.click(screen.getByRole('button', { name: 'common.close' }));

        expect(screen.queryByText('diet.newAllergens')).not.toBeInTheDocument();
        await waitFor(() => expect(fake.last('PATCH', '/auth/me')?.body).toEqual({ allergen_notice_due: false }));
        expect(useAuthStore.getState().user?.allergen_notice_due).toBe(false);
    });

    it('leads to the settings without being settled, and has no copy above them', async () => {
        useAuthStore.setState({ user: due });
        const current = inSession();
        const { router } = renderRoutes(routes, `/${current.id}/history`, { sharedCache: true });

        fireEvent.click(screen.getByRole('button', { name: 'diet.newAllergensSettings' }));

        await waitFor(() => expect(router.state.location.pathname).toBe(`/${current.id}/settings`));
        expect(screen.queryByText('diet.newAllergens')).not.toBeInTheDocument();
        expect(fake.last('PATCH', '/auth/me')).toBeUndefined();
        await act(() => router.navigate(`/${current.id}/history`));
        expect(screen.getByText('diet.newAllergens')).toBeInTheDocument();
    });

    it('stays closed even when the request fails', async () => {
        fake.on('PATCH', '/auth/me', () => {
            throw new Error('offline');
        });
        useAuthStore.setState({ user: due });
        const current = inSession();
        renderRoutes(routes, `/${current.id}`, { sharedCache: true });

        fireEvent.click(screen.getByRole('button', { name: 'common.close' }));

        await waitFor(() => expect(fake.last('PATCH', '/auth/me')).toBeDefined());
        expect(screen.queryByText('diet.newAllergens')).not.toBeInTheDocument();
        await settle();
    });
});

it.each([['history', false], ['generate', true]])("leads whoever a round got a pan to that pan, from %s", async (page, staysPut) => {
    const round = sessionEvent('round', { round_id: 'round', user_name: 'Ada', count: 1, pans: [{ user_id: 5, pan_id: 70 }] });
    useAuthStore.setState({ user: { ...me, id: 5 } });
    pendingEvents = [round];
    const current = inSession();
    const { router } = renderRoutes(routes, `/${current.id}/${page}`, { sharedCache: true });

    expect(await screen.findByText('events.round.ready')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'events.round.show' }));

    await waitFor(() => expect(router.state.location).toMatchObject({ pathname: `/${current.id}/generate`, search: '?pan=70' }));
    expect(router.state.preventScrollReset).toBe(staysPut);
});

it("puts older rounds away with the one dismissed, so the notice changes", async () => {
    useAuthStore.setState({ user: { ...me, id: 7 } });
    const round = (id: number, panId: number) => sessionEvent('round', { round_id: 'round', user_name: 'Ada', count: 1, pans: [{ user_id: 7, pan_id: panId }] }, { id });
    pendingEvents = [round(9, 90), round(8, 80)];
    for (const id of [8, 9]) {
        fake.on('POST', `/events/${id}/dismiss`, () => {
            pendingEvents = pendingEvents.filter((event) => event.id !== id);
        });
    }
    renderRoutes(routes, `/${inSession().id}`, { sharedCache: true });

    expect(await screen.findByText('events.round.ready')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /events\.dismiss$/ }));

    await waitFor(() => expect(screen.queryByText('events.round.ready')).not.toBeInTheDocument());
    expect(pendingEvents).toEqual([]);
});

describe("the last seconds of the year", () => {
    const newYear = () => document.querySelector(".new-year");
    const at = async (path: string, current: SessionDto) => {
        renderRoutes(routes, `/${current.id}${path}`, { sharedCache: true });
        await act(() => vi.advanceTimersByTimeAsync(10));
    };

    beforeEach(() => {
        vi.useFakeTimers({ now: new Date(2027, 0, 1).getTime() - 8_000 });
        localStorage.clear();
        pendingEvents = [];
    });
    afterEach(() => void vi.useRealTimers());

    it("are counted on the pages of an active session", async () => {
        await at("/history", inSession());

        expect(newYear()).toHaveTextContent("newYear.untilMidnight8");
    });

    it("are left to the dashboard's own countdown there", async () => {
        await at("/dashboard", inSession());

        expect(screen.getByText("big screen")).toBeInTheDocument();
        expect(newYear()).toBeNull();
    });

    it("pass by a closed session", async () => {
        const current = inSession();
        routes[0].element = <CurrentSessionProvider session={{ ...current, active: false }}><MainScreen /></CurrentSessionProvider>;
        await at("/history", current);

        expect(newYear()).toBeNull();
    });
});
