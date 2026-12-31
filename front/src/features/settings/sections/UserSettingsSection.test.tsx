import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { useAuthStore } from '../../../AuthSlice';
import { ApiErrorCode, type MeDto } from '../../../api/generated/model';
import { cardFrames, me } from '../../../lib/api/__fixtures__/backendResponses';
import { FakeTransport } from '../../../lib/api/fakeTransport';
import { setTransport, type Transport } from '../../../lib/api/transport';
import { renderRoute } from '../../../testUtils';
import { UserSettingsSection } from './UserSettingsSection';

let fake: FakeTransport;
let previous: Transport;

beforeEach(() => {
    fake = new FakeTransport();
    previous = setTransport(fake);
    fake.on('GET', '/auth/me/frames', cardFrames);
    useAuthStore.setState({ user: me, userLoadFailed: false });
});

afterEach(() => {
    setTransport(previous);
});

const nameInput = () => screen.getByPlaceholderText('common.enterName');
const chip = (flag: string) => screen.getByRole('button', { name: `tags.${flag}` });
const saveButton = () => screen.getByRole('button', { name: 'common.save' });

async function renderSection(user: MeDto = me) {
    useAuthStore.setState({ user });
    renderRoute(<UserSettingsSection />);
    await waitFor(() => expect(nameInput()).toHaveValue(user.name));
}

it('shows a loading state until the user is loaded, with the password form already there', async () => {
    useAuthStore.setState({ user: null });
    renderRoute(<UserSettingsSection />);

    expect(screen.getByRole('status', { name: 'common.loading' })).toBeInTheDocument();
    expect(screen.queryByPlaceholderText('common.enterName')).not.toBeInTheDocument();
    expect(screen.getByLabelText('settings.currentPassword')).toBeInTheDocument();

    act(() => useAuthStore.setState({ user: me }));
    await waitFor(() => expect(nameInput()).toHaveValue(me.name));
});

it("puts keeping the account before everything else for a guest, whom the notice sends here for it", async () => {
    await renderSection({ ...me, is_guest: true });

    const keep = screen.getByRole('button', { name: 'guest.keepAccountButton' });
    expect(keep.compareDocumentPosition(nameInput())).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(screen.queryByLabelText('settings.currentPassword')).not.toBeInTheDocument();
});

it('says so when the user cannot be loaded', async () => {
    useAuthStore.setState({ user: null, userLoadFailed: true });
    renderRoute(<UserSettingsSection />);

    expect(await screen.findByText('settings.loadFailed')).toBeInTheDocument();
});

it('offers saving only while something differs from what was loaded', async () => {
    await renderSection();
    expect(saveButton()).toBeDisabled();

    fireEvent.change(nameInput(), { target: { value: 'Grace' } });
    expect(saveButton()).toBeEnabled();
    expect(screen.getByText('settings.unsavedChanges')).toBeInTheDocument();
    fireEvent.change(nameInput(), { target: { value: me.name } });
    expect(saveButton()).toBeDisabled();
    expect(screen.queryByText('settings.unsavedChanges')).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('tags.gluten'));
    expect(saveButton()).toBeEnabled();
    fireEvent.click(screen.getByText('tags.gluten'));
    expect(saveButton()).toBeDisabled();
});

it('saves a frame option chosen in the frame section', async () => {
    fake.on('GET', '/auth/me/frames', cardFrames.map((option) => ({ ...option, unlocked: true })));
    fake.on('PATCH', '/auth/me', { ...me, border_effect: 'shimmer' });
    await renderSection({ ...me, border_effect: 'none' });

    fireEvent.click(await screen.findByRole('button', { name: /frame\.effect\.shimmer/ }));
    fireEvent.click(saveButton());

    expect(await screen.findByText('common.saved')).toBeInTheDocument();
    expect(fake.last('PATCH', '/auth/me')?.body).toMatchObject({ border_effect: 'shimmer' });
});

it("says why a frame option was refused, in the backend's words", async () => {
    fake.on('GET', '/auth/me/frames', cardFrames.map((option) => ({ ...option, unlocked: true })));
    fake.on('PATCH', '/auth/me', () => {
        throw Object.assign(new Error('Request failed with status code 403'), {
            response: { status: 403, data: { errors: [{ code: ApiErrorCode.frame_locked, title: 'Frame locked' }] } },
        });
    });
    await renderSection({ ...me, border_effect: 'none' });

    fireEvent.click(await screen.findByRole('button', { name: /frame\.effect\.shimmer/ }));
    fireEvent.click(saveButton());

    expect(await screen.findByText('apiError.api_error_code.frame_locked')).toBeInTheDocument();
});

it('limits the name to what the backend takes', async () => {
    await renderSection();

    expect(nameInput()).toHaveAttribute('maxlength', '100');
});

it('saves only what changed in the profile and the diet, and signs the user in as the result', async () => {
    const saved: MeDto = { ...me, name: 'Grace', meat: false };
    fake.on('PATCH', '/auth/me', saved);
    await renderSection();

    fireEvent.change(nameInput(), { target: { value: 'Grace' } });
    fireEvent.click(screen.getByText('tags.meat'));
    fireEvent.click(saveButton());

    expect(await screen.findByText('common.saved')).toBeInTheDocument();
    expect(fake.last('PATCH', '/auth/me')?.body).toEqual({
        name: 'Grace',
        meat: false,
    });
    expect(useAuthStore.getState().user).toEqual(saved);
    await waitFor(() => expect(saveButton()).toBeDisabled());
});

it('leaves an allergen as another device may have set it since', async () => {
    fake.on('PATCH', '/auth/me', { ...me, gluten: false });
    await renderSection();

    fireEvent.click(screen.getByText('tags.gluten'));
    fireEvent.click(saveButton());

    expect(await screen.findByText('common.saved')).toBeInTheDocument();
    expect(fake.last('PATCH', '/auth/me')?.body).toEqual({ gluten: false });
});

it('leaves a color stored before the backend checked colors out of the save', async () => {
    const legacy: MeDto = { ...me, color: '#1890ff80' };
    fake.on('PATCH', '/auth/me', { ...legacy, name: 'Grace' });
    await renderSection(legacy);

    fireEvent.change(nameInput(), { target: { value: 'Grace' } });
    fireEvent.click(saveButton());

    expect(await screen.findByText('common.saved')).toBeInTheDocument();
    expect(fake.last('PATCH', '/auth/me')?.body).not.toHaveProperty('color');
});

it('keeps what is being edited when the user changes meanwhile, and takes over the rest', async () => {
    fake.on('PATCH', '/auth/me', { ...me, name: 'Grace', nuts: false, egg: false, is_guest: false });
    await renderSection({ ...me, is_guest: true });
    fireEvent.change(nameInput(), { target: { value: 'Grace' } });
    fireEvent.click(screen.getByText('tags.nuts'));

    // Keeping the account, and another device, which has avoided egg since.
    act(() => useAuthStore.setState({ user: { ...me, is_guest: false, egg: false } }));

    expect(nameInput()).toHaveValue('Grace');
    expect(chip('nuts')).toHaveAttribute('aria-pressed', 'false');
    expect(chip('egg')).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(saveButton());
    expect(await screen.findByText('common.saved')).toBeInTheDocument();
    expect(fake.last('PATCH', '/auth/me')?.body).toEqual({ name: 'Grace', nuts: false });
    await waitFor(() => expect(saveButton()).toBeDisabled());
});

it('keeps how somebody restricts what they eat when another device allows more', async () => {
    const vegetarian = { ...me, meat: false };
    await renderSection(vegetarian);
    fireEvent.click(chip('vegetarian'));
    expect(chip('vegetarian')).toHaveAttribute('aria-pressed', 'false');

    act(() => useAuthStore.setState({ user: { ...vegetarian, meat: true } }));

    expect(chip('meat')).toHaveAttribute('aria-pressed', 'false');
    expect(chip('vegetarian')).toHaveAttribute('aria-pressed', 'false');
});

it('takes over what another device avoids since, also beside an edit here', async () => {
    fake.on('PATCH', '/auth/me', { ...me, meat: false, vegetarian: false, nuts: false });
    await renderSection({ ...me, meat: true, vegetarian: true, vegan: true });
    fireEvent.click(chip('meat'));

    act(() => useAuthStore.setState({ user: { ...me, meat: false, vegetarian: false, vegan: true, nuts: false } }));

    expect(chip('vegetarian')).toHaveAttribute('aria-pressed', 'false');
    expect(chip('nuts')).toHaveAttribute('aria-pressed', 'false');
    expect(chip('vegan')).toHaveAttribute('aria-pressed', 'true');
    expect(saveButton()).toBeDisabled();
});

it("shows what was stored after saving, though the backend tidied the name", async () => {
    fake.on('PATCH', '/auth/me', { ...me, name: 'Grace' });
    await renderSection();

    fireEvent.change(nameInput(), { target: { value: ' Grace ' } });
    fireEvent.click(saveButton());

    await waitFor(() => expect(nameInput()).toHaveValue('Grace'));
    await waitFor(() => expect(saveButton()).toBeDisabled());
});

it('shows somebody else their own settings, whatever was being edited', async () => {
    await renderSection();
    fireEvent.change(nameInput(), { target: { value: 'Grace' } });

    act(() => useAuthStore.setState({ user: { ...me, id: me.id + 1, name: 'Ben' } }));

    expect(nameInput()).toHaveValue('Ben');
    expect(saveButton()).toBeDisabled();
});

it('keeps the changes when saving fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    fake.on('PATCH', '/auth/me', () => {
        throw Object.assign(new Error('Request failed with status code 500'), { status: 500 });
    });
    await renderSection();

    fireEvent.change(nameInput(), { target: { value: 'Grace' } });
    fireEvent.click(saveButton());

    expect(await screen.findByText('settings.saveFailed')).toBeInTheDocument();
    expect(nameInput()).toHaveValue('Grace');
    await waitFor(() => expect(saveButton()).toBeEnabled());
    expect(useAuthStore.getState().user).toEqual(me);
});
