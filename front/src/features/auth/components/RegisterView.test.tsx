import { fireEvent, screen, waitFor } from '@testing-library/react';
import { useAuthStore } from '../../../AuthSlice';
import { inviteLookup, registration } from '../../../lib/api/__fixtures__/backendResponses';
import { FakeTransport } from '../../../lib/api/fakeTransport';
import { setTransport, type Transport } from '../../../lib/api/transport';
import { currentPath, renderRoutes } from '../../../testUtils';
import { RegisterView } from './RegisterView';

const routes = [{ path: '/register', element: <RegisterView /> }];
const failure = (status: number) => () => {
    throw Object.assign(new Error(`Request failed with status code ${status}`), { status });
};

let fake: FakeTransport;
let previous: Transport;

beforeEach(() => {
    fake = new FakeTransport().on('POST', '/auth/register', registration);
    previous = setTransport(fake);
    useAuthStore.setState({ token: null, user: null, userId: null, isAuthenticated: false });
});

afterEach(() => {
    setTransport(previous);
});

const field = (label: string) => screen.getByLabelText(label);
const type = (label: string, value: string) => fireEvent.change(field(label), { target: { value } });

async function submit({ token = 'invite-token', email = 'carl@example.com', name = registration.user.name, password = 'carl-secret', confirm = password }: {
    token?: string;
    email?: string;
    name?: string;
    password?: string;
    confirm?: string;
} = {}) {
    if (!(field('auth.inviteToken') as HTMLInputElement).disabled) {
        type('auth.inviteToken', token);
    }
    type('auth.email', email);
    type('auth.name', name);
    type('auth.password', password);
    type('auth.confirmPassword', confirm);
    // The button reads `loading auth.register` while the invite is still being looked up.
    fireEvent.click(await screen.findByRole('button', { name: 'auth.register' }));
}

it('registers with an invite token, sends the diet picked and signs the new user in', async () => {
    renderRoutes(routes, '/register');

    expect(field('auth.name')).toHaveAttribute('maxlength', '100');
    fireEvent.click(screen.getByText('tags.fish'));
    await submit();

    await waitFor(() => expect(currentPath()).toBe('/'));
    expect(fake.last('POST', '/auth/register')?.body).toEqual({
        token: 'invite-token',
        email: 'carl@example.com',
        name: registration.user.name,
        password: 'carl-secret',
        meat: false,
        vegetarian: true,
        vegan: true,
        fish: true,
        gluten: true,
        histamine: true,
        fructose: true,
        lactose: true,
        nuts: true,
        egg: true,
        shellfish: true,
    });
    expect(useAuthStore.getState()).toMatchObject({ token: registration.token, user: registration.user, isAuthenticated: true });
});

it('sends the diet by its hierarchy', async () => {
    renderRoutes(routes, '/register');

    fireEvent.click(screen.getByText('tags.meat'));
    fireEvent.click(screen.getByText('tags.vegan'));
    await submit();

    await waitFor(() => expect(fake.last('POST', '/auth/register')).toBeDefined());
    expect(fake.last('POST', '/auth/register')?.body).toMatchObject({ meat: true, vegetarian: true, vegan: true });
});

it('takes the token from the invite link, says the user is invited and locks it', async () => {
    const token = 'a/b+c';
    fake.on('GET', `/auth/invite/${encodeURIComponent(token)}`, inviteLookup);
    renderRoutes(routes, `/register?token=${encodeURIComponent(token)}`);

    await waitFor(() => expect(field('auth.inviteToken')).toHaveValue(token));
    expect(field('auth.inviteToken')).toBeDisabled();
    expect(screen.getByText('auth.invited')).toBeInTheDocument();
    await submit();

    await waitFor(() => expect(currentPath()).toBe('/'));
    expect(fake.last('POST', '/auth/register')?.body).toMatchObject({ token, email: 'carl@example.com' });
});

it('registers without an email', async () => {
    renderRoutes(routes, '/register');

    await submit({ email: '' });

    await waitFor(() => expect(currentPath()).toBe('/'));
    expect(fake.last('POST', '/auth/register')?.body).not.toHaveProperty('email');
});

it('says when the invite link is not valid and leaves the fields open', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    fake.on('GET', '/auth/invite/spent', failure(400));
    renderRoutes(routes, '/register?token=spent');

    expect(await screen.findByText('auth.inviteTokenInvalid')).toBeInTheDocument();
    expect(field('auth.inviteToken')).toBeEnabled();
    expect(field('auth.inviteToken')).toHaveValue('');
});

it.each([
    ['too many attempts', failure(429), 'apiError.api_error_code.too_many_requests'],
    ['no connection', () => { throw new Error('Network Error'); }, 'auth.inviteNotChecked'],
])('does not call the invite invalid after %s, and keeps its token to try', async (_, answer, text) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    fake.on('GET', '/auth/invite/good', answer);
    renderRoutes(routes, '/register?token=good');

    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(field('auth.inviteToken')).toHaveValue('good');
});

it('sends nothing for a name of blanks', async () => {
    renderRoutes(routes, '/register');

    await submit({ name: '  ' });

    expect(await screen.findByText('auth.nameRequired')).toBeInTheDocument();
    expect(fake.last('POST', '/auth/register')).toBeUndefined();
});

it('sends nothing while the passwords differ', async () => {
    renderRoutes(routes, '/register');

    await submit({ password: 'carl-secret', confirm: 'carl-secrets' });

    expect(await screen.findByText('auth.passwordsDoNotMatch')).toBeInTheDocument();
    expect(fake.last('POST', '/auth/register')).toBeUndefined();
});

it('says when registering fails and stays signed out', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    fake.on('POST', '/auth/register', failure(400));
    renderRoutes(routes, '/register');

    await submit();

    expect(await screen.findByText('auth.registrationFailed')).toBeInTheDocument();
    expect(screen.queryByTestId('current-path')).not.toBeInTheDocument();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
});
