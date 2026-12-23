import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { type RouteObject } from 'react-router';
import { useAppStore } from '../../AppSlice';
import { useAuthStore } from '../../AuthSlice';
import type { SessionDto } from '../../api/generated/model';
import { events, me, session } from '../../lib/api/__fixtures__/backendResponses';
import { FakeTransport } from '../../lib/api/fakeTransport';
import { setTransport, type Transport } from '../../lib/api/transport';
import { renderRoutes, settle } from '../../testUtils';
import { CurrentSessionProvider } from '../currentSession';
import { MainScreen } from './MainScreen';

let fake: FakeTransport;
let previous: Transport;
let pendingEvents = events;
const hourEvent = events.find((event) => event.event_type === 'ingredient_of_the_hour')!;

beforeEach(() => {
    pendingEvents = events;
    fake = new FakeTransport()
        .on('GET', '/events', () => pendingEvents)
        .on('POST', `/events/${hourEvent.id}/dismiss`, undefined);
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
    expect(await screen.findByText('events.types.pan_swap.message')).toBeInTheDocument();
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

    await waitFor(() => expect(screen.queryByText('events.types.pan_swap.message')).not.toBeInTheDocument());
    expect(fake.last('POST', `/events/${events[0].id}/dismiss`)).toBeDefined();
});

it('announces the ingredient of the hour once as a toast and keeps it out of the notice', async () => {
    const current = inSession();
    renderRoutes(routes, `/${current.id}`, { sharedCache: true });

    expect(await screen.findByText('events.types.ingredient_of_the_hour.message')).toBeInTheDocument();
    await waitFor(() => expect(fake.last('POST', `/events/${hourEvent.id}/dismiss`)).toBeDefined());
    expect(screen.getByRole('status')).toHaveTextContent('events.types.pan_swap.message');
    expect(fake.requests.filter((request) => request.method === 'POST')).toHaveLength(1);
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
