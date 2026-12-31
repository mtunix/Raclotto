import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { type RouteObject } from 'react-router';
import { useAuthStore } from '../../AuthSlice';
import type { SessionDto } from '../../api/generated/model';
import { me, session, userProfile } from '../../lib/api/__fixtures__/backendResponses';
import { FakeTransport } from '../../lib/api/fakeTransport';
import { setTransport, type Transport } from '../../lib/api/transport';
import { currentPath, renderRoutes, settle } from '../../testUtils';
import { CurrentSessionProvider } from '../currentSession';
import { TabBar, Toolbar } from './Toolbar';

let fake: FakeTransport;
let previous: Transport;
let current: SessionDto;

beforeEach(() => {
    fake = new FakeTransport().on('GET', `/users/${me.id}`, userProfile);
    previous = setTransport(fake);
    current = session;
    useAuthStore.setState({ user: me, token: 'token', isAuthenticated: true });
});

afterEach(() => {
    setTransport(previous);
});

const views: [string, string][] = [
    ['nav.dashboard', 'dashboard'],
    ['nav.draw', 'generate'],
    ['nav.history', 'history'],
    ['nav.ingredients', 'add'],
    ['nav.achievements', 'achievements'],
];

function renderAt(path: string) {
    const routes: RouteObject[] = [{
        path: '/:sessionId/:view?',
        element: <CurrentSessionProvider session={current}><Toolbar /><TabBar /></CurrentSessionProvider>,
    }];
    return renderRoutes(routes, path);
}

const header = () => screen.getByRole('banner');
const tabBar = () => within(screen.getAllByRole('navigation', { name: 'nav.main' })[1]);

async function openAccountMenu() {
    fireEvent.click(within(header()).getByRole('button', { name: 'nav.account' }));
    return screen.findByRole('menu');
}

it("shows the session's name and links to each view, in the header and the tab bar", async () => {
    renderAt(`/${session.id}`);

    expect(within(header()).getByText(session.name)).toBeInTheDocument();
    for (const [label, view] of views) {
        expect(within(header()).getByRole('link', { name: label })).toHaveAttribute('href', `/${session.id}/${view}`);
        expect(tabBar().getByRole('link', { name: label })).toHaveAttribute('href', `/${session.id}/${view}`);
    }
    await settle();
});

it.each(views)('%s opens the %s view', async (label, view) => {
    const { router } = renderAt(`/${session.id}`);

    fireEvent.click(tabBar().getByRole('link', { name: label }));

    await waitFor(() => expect(router.state.location.pathname).toBe(`/${session.id}/${view}`));
});

it('marks the open view as the current page', async () => {
    renderAt(`/${session.id}/history`);

    expect(within(header()).getByRole('link', { name: 'nav.history' })).toHaveAttribute('aria-current', 'page');
    expect(within(header()).getByRole('link', { name: 'nav.draw' })).not.toHaveAttribute('aria-current');
    await settle();
});

it.each([
    ['nav.profile', `/${session.id}/profile/${me.id}`],
    ['bingo.title', `/${session.id}/bingo`],
    ['nav.settings', `/${session.id}/settings`],
    ['nav.rules', '/rules'],
])('opens %s from the account menu', async (label, path) => {
    const { router } = renderAt(`/${session.id}`);

    fireEvent.click(within(await openAccountMenu()).getByText(label));

    await waitFor(() => expect(router.state.location.pathname).toBe(path));
});

it("shows the profile's current picture rather than the one the user signed in with", async () => {
    const picture = 'data:image/png;base64,bmV3';
    fake.on('GET', `/users/${me.id}`, { ...userProfile, profile_picture: picture });
    renderAt(`/${session.id}`);

    await waitFor(() => expect(header().querySelector('.user-avatar img')).toHaveAttribute('src', picture));
});

it('leaves the session for the start screen', async () => {
    renderAt(`/${session.id}`);

    fireEvent.click(within(await openAccountMenu()).getByText('nav.leave'));

    await waitFor(() => expect(currentPath()).toBe('/'));
    expect(useAuthStore.getState().user).toEqual(me);
});

it('signs out to the login page', async () => {
    const { router } = renderAt(`/${session.id}`);

    fireEvent.click(within(await openAccountMenu()).getByText('nav.logout'));

    // `/login` matches the routes under test too, as a session's path.
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
    expect(useAuthStore.getState().user).toBeNull();
});

it("shows the session's join link as a QR code to scan", async () => {
    renderAt(`/${session.id}`);

    fireEvent.click(within(header()).getByRole('button', { name: 'join.inviteToTable' }));

    expect(await screen.findByText(`${window.location.origin}/join/${session.join_code}`)).toBeInTheDocument();
    expect(document.querySelector('.join-qr-code svg')).not.toBeNull();
});

it('offers no join link without the join code, which only members and admins receive', async () => {
    current = { ...session, join_code: null };
    renderAt(`/${session.id}`);

    expect(within(header()).getByText(session.name)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'join.inviteToTable' })).not.toBeInTheDocument();
    await settle();
});

it('asks a guest before logging out, since they could not sign in again', async () => {
    useAuthStore.setState({ user: { ...me, is_guest: true } });
    renderAt(`/${session.id}`);

    fireEvent.click(within(await openAccountMenu()).getByText('nav.logout'));

    expect(await screen.findByRole('dialog', { name: 'guest.logoutWarning' })).toBeInTheDocument();
    expect(useAuthStore.getState().isAuthenticated).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'nav.logout' }));
    await waitFor(() => expect(useAuthStore.getState().isAuthenticated).toBe(false));
});
