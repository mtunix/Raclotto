import { fireEvent, screen, waitFor } from '@testing-library/react';
import { useAuthStore } from '../../../AuthSlice';
import { joinLookup, joinResult, me } from '../../../lib/api/__fixtures__/backendResponses';
import { FakeTransport } from '../../../lib/api/fakeTransport';
import { setTransport, type Transport } from '../../../lib/api/transport';
import { currentPath, renderRoutes } from '../../../testUtils';
import { DEFAULT_DIET_PREFERENCES } from '../../../model/diet';
import { JoinView } from './JoinView';

const routes = [{ path: '/join/:code', element: <JoinView /> }];
const CODE = 'a+b/c';
const failure = (status: number) => () => {
    throw Object.assign(new Error(`Request failed with status code ${status}`), { status });
};

let fake: FakeTransport;
let previous: Transport;

beforeEach(() => {
    fake = new FakeTransport()
        .on('GET', `/auth/join/${encodeURIComponent(CODE)}`, joinLookup)
        .on('POST', '/auth/join', joinResult);
    previous = setTransport(fake);
    useAuthStore.setState({ token: null, user: null, userId: null, isAuthenticated: false });
});

afterEach(() => {
    setTransport(previous);
});

const open = () => renderRoutes(routes, `/join/${encodeURIComponent(CODE)}`);

it('joins as a guest with a name and the diet picked, then opens the session', async () => {
    open();

    const name = await screen.findByLabelText('auth.name');
    expect(name).toHaveAttribute('maxlength', '100');
    fireEvent.change(name, { target: { value: ' Eve ' } });
    fireEvent.click(screen.getByText('tags.fish'));
    fireEvent.click(screen.getByText('tags.nuts'));
    fireEvent.click(screen.getByRole('button', { name: 'join.join' }));

    await waitFor(() => expect(currentPath()).toBe(`/${joinResult.session.id}/generate`));
    expect(fake.last('POST', '/auth/join')?.body).toEqual({
        join_code: CODE,
        name: 'Eve',
        join_id: expect.any(String) as string,
        ...DEFAULT_DIET_PREFERENCES,
        fish: true,
        nuts: false,
    });
    expect(useAuthStore.getState()).toMatchObject({ token: joinResult.token, isAuthenticated: true });
});

it('sends someone already signed in straight to the session', async () => {
    useAuthStore.setState({ token: 'token', user: me, userId: me.id, isAuthenticated: true });
    open();

    await waitFor(() => expect(currentPath()).toBe(`/${joinLookup.session_id}/generate`));
    expect(fake.last('POST', '/auth/join')).toBeUndefined();
});

it('offers signing in instead and comes back to the link afterwards', async () => {
    const { router } = open();

    fireEvent.click(await screen.findByText('join.haveAccount'));

    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
    expect(new URLSearchParams(router.state.location.search).get('next')).toBe(`/join/${CODE}`);
});

it('says when the link is not valid', async () => {
    fake.on('GET', `/auth/join/${encodeURIComponent(CODE)}`, failure(400));
    open();

    expect(await screen.findByText('join.invalidLink')).toBeInTheDocument();
    expect(screen.queryByLabelText('auth.name')).not.toBeInTheDocument();
});

it.each([
    ['too many attempts', failure(429), 'apiError.api_error_code.too_many_requests'],
    ['no connection', () => { throw new Error('Network Error'); }, 'join.notChecked'],
])('does not call the link invalid after %s, and looks again', async (_, answer, text) => {
    fake.on('GET', `/auth/join/${encodeURIComponent(CODE)}`, answer);
    open();

    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(screen.queryByText('join.invalidLink')).not.toBeInTheDocument();

    fake.on('GET', `/auth/join/${encodeURIComponent(CODE)}`, joinLookup);
    fireEvent.click(screen.getByRole('button', { name: 'join.checkAgain' }));

    expect(await screen.findByLabelText('auth.name')).toBeInTheDocument();
});

it('joins again as the same guest when the answer got lost, whatever the diet is by then', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    fake.on('POST', '/auth/join', () => { throw new Error('Network Error'); });
    open();
    const joined = () => fake.requests.filter(({ path }) => path === '/auth/join').map(({ body }) => body as { join_id: string; nuts: boolean });
    fireEvent.change(await screen.findByLabelText('auth.name'), { target: { value: 'Eve' } });
    fireEvent.click(screen.getByRole('button', { name: 'join.join' }));
    expect(await screen.findByText('join.failed')).toBeInTheDocument();

    fake.on('POST', '/auth/join', joinResult);
    fireEvent.click(screen.getByText('tags.nuts'));
    fireEvent.click(await screen.findByRole('button', { name: 'join.join' }));

    await waitFor(() => expect(currentPath()).toBe(`/${joinResult.session.id}/generate`));
    const [first, again] = joined();
    expect(again.join_id).toBe(first.join_id);
    expect([first.nuts, again.nuts]).toEqual([true, false]);
});

it('takes no guests into a closed session', async () => {
    fake.on('GET', `/auth/join/${encodeURIComponent(CODE)}`, { ...joinLookup, active: false });
    open();

    expect(await screen.findByText('join.closedSession')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'join.join' })).not.toBeInTheDocument();
});

it("shows why joining failed, such as a taken name, and stays", async () => {
    fake.on('POST', '/auth/join', () => {
        throw Object.assign(new Error('Request failed with status code 400'), {
            response: { status: 400, data: { errors: [{ code: 'api_error_code.incorrect_parameters' }] } },
        });
    });
    const { router } = open();

    fireEvent.change(await screen.findByLabelText('auth.name'), { target: { value: 'Ada' } });
    fireEvent.click(screen.getByRole('button', { name: 'join.join' }));

    expect(await screen.findByText('apiError.api_error_code.incorrect_parameters')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(`/join/${encodeURIComponent(CODE)}`);
});
