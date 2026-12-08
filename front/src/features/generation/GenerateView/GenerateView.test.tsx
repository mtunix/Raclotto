import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { useAppStore } from '../../../AppSlice';
import { useAuthStore } from '../../../AuthSlice';
import type { RollOutcomeDto } from '../../../api/generated/model';
import {
    availableCounts,
    generatedPicture,
    imageGeneration,
    imageGenerationUnavailable,
    ingredientsForUser,
    me,
    rating,
    rollOutcome,
    session,
} from '../../../lib/api/__fixtures__/backendResponses';
import { FakeTransport } from '../../../lib/api/fakeTransport';
import { setTransport, type Transport } from '../../../lib/api/transport';
import { renderRoute } from '../../../testUtils';
import { GenerateView } from './GenerateView';
import { useIngredientStore } from './ingredientStore';

const pan = rollOutcome.pan;
const noLevelUp: RollOutcomeDto = { ...rollOutcome, reward: { ...rollOutcome.reward, leveled_up: false } };

let fake: FakeTransport;
let previous: Transport;

beforeEach(() => {
    localStorage.clear();
    useIngredientStore.setState({ ingredientCount: 0, sauceCount: 0 });
    fake = new FakeTransport()
        .on('GET', '/ingredients', ingredientsForUser)
        .on('GET', '/ingredients/available-counts', availableCounts)
        .on('POST', '/pans/generate', noLevelUp)
        .on('GET', '/images/generation', imageGeneration);
    previous = setTransport(fake);
    useAppStore.setState({ session });
    useAuthStore.setState({ user: me });
});

afterEach(() => {
    setTransport(previous);
    vi.useRealTimers();
    vi.restoreAllMocks();
});

const generateButton = () => screen.getByText('generate.generateButton').closest<HTMLElement>('button')!;
const countInputs = () => screen.getAllByRole<HTMLInputElement>('spinbutton');

async function renderView() {
    const result = renderRoute(<GenerateView />);
    await screen.findByText(`generate.available: ${availableCounts.fill_count} / ${availableCounts.total_fill_count}`);
    return result;
}

/** Clicks generate and lets the roll animation run out. */
async function generate() {
    vi.useFakeTimers();
    fireEvent.click(generateButton());
    await act(async () => {
        await vi.advanceTimersByTimeAsync(15000);
    });
    vi.useRealTimers();
}

it('shows how many fills and sauces are available in the session', async () => {
    await renderView();

    expect(screen.getByText(`generate.available: ${availableCounts.sauce_count} / ${availableCounts.total_sauce_count}`)).toBeInTheDocument();
    expect(fake.last('GET', '/ingredients/available-counts')?.query).toEqual({ session_key: session.key });
});

it('starts from the counts of the last roll', async () => {
    useIngredientStore.setState({ ingredientCount: 2 });
    await renderView();

    expect(countInputs()[0]).toHaveValue('2');
});

it('generates only once something is asked for', async () => {
    await renderView();
    expect(generateButton()).toBeDisabled();

    fireEvent.click(screen.getAllByRole('button', { name: 'generate.increase' })[0]);

    expect(countInputs()[0]).toHaveValue('1');
    expect(generateButton()).toBeEnabled();
});

it('rolls a pan with the chosen counts, shows it and applies the reward', async () => {
    useIngredientStore.setState({ ingredientCount: 2 });
    await renderView();

    await generate();

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(pan.name as string)).toBeInTheDocument();
    expect(fake.last('POST', '/pans/generate')?.query).toEqual({ session_key: session.key });
    expect(fake.last('POST', '/pans/generate')?.body).toEqual({ num_fill: 2, num_sauce: 0, roll_cheese: false });
    expect(useAuthStore.getState().user?.experience_points).toBe(rollOutcome.reward.xp_after);
    expect(useIngredientStore.getState().ingredientCount).toBe(2);
});

it('rolls a preparation type and cheese level when asked to', async () => {
    useIngredientStore.setState({ ingredientCount: 1 });
    await renderView();

    fireEvent.click(screen.getByText('generate.rollPreparationType'));
    fireEvent.click(screen.getByText('generate.rollCheese'));
    await generate();

    await screen.findByRole('dialog');
    // The server rolls the preparation type, so the pan counts as rolled and earns the bonus.
    expect(fake.last('POST', '/pans/generate')?.body).toEqual({
        num_fill: 1,
        num_sauce: 0,
        roll_prep_type: true,
        roll_cheese: true,
    });
});

it('rates the rolled pan and returns to the controls on close', async () => {
    fake.on('POST', '/ratings', rating).on('GET', `/pans/${pan.id}`, pan);
    useIngredientStore.setState({ ingredientCount: 1 });
    await renderView();
    await generate();
    const dialog = await screen.findByRole('dialog');

    const fourthStar = within(dialog).getAllByRole('radio')[3];
    fireEvent.click(fourthStar.querySelector('.ant-rate-star-second') as HTMLElement);
    await waitFor(() => expect(fake.last('POST', '/ratings')?.body).toEqual({ pan_id: pan.id, rating: 4 }));
    fireEvent.click(within(dialog).getByText('common.close'));

    expect(await screen.findByText('generate.generateButton')).toBeInTheDocument();
});

it('offers the level-up picture once the result of a level-up closes', async () => {
    fake.on('POST', '/pans/generate', rollOutcome)
        .on('POST', '/images/generate-profile-picture', generatedPicture)
        .on('GET', '/auth/me', me);
    useIngredientStore.setState({ ingredientCount: 1 });
    await renderView();
    await generate();
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/level.leveledUp/)).toBeInTheDocument();
    expect(fake.last('POST', '/images/generate-profile-picture')).toBeUndefined();

    fireEvent.click(within(dialog).getByText('common.close'));

    await waitFor(() => expect(fake.last('POST', '/images/generate-profile-picture')?.body)
        .toEqual({ level_id: rollOutcome.reward.level?.id }));
});

it("levels up without a picture when the server can't generate one", async () => {
    fake.on('POST', '/pans/generate', rollOutcome).on('GET', '/images/generation', imageGenerationUnavailable);
    const consoleError = vi.spyOn(console, 'error');
    useIngredientStore.setState({ ingredientCount: 1 });
    await renderView();
    await waitFor(() => expect(fake.last('GET', '/images/generation')).toBeDefined());
    await generate();
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/level.leveledUp/)).toBeInTheDocument();
    expect(useAuthStore.getState().user?.experience_points).toBe(rollOutcome.reward.xp_after);

    fireEvent.click(within(dialog).getByText('common.close'));

    expect(await screen.findByText('generate.generateButton')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(fake.last('POST', '/images/generate-profile-picture')).toBeUndefined();
    expect(screen.queryByText('image.profilePictureError')).not.toBeInTheDocument();
    expect(consoleError).not.toHaveBeenCalled();
});

it('returns to the controls when the roll fails', async () => {
    fake.on('POST', '/pans/generate', () => {
        throw new Error('no ingredients left');
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    useIngredientStore.setState({ ingredientCount: 1 });
    await renderView();

    await generate();

    expect(screen.getByText('generate.generateButton')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(useAuthStore.getState().user).toEqual(me);
});

const sessionClosed = () => {
    throw Object.assign(new Error('Request failed with status code 409'), {
        response: { status: 409, data: { errors: [{ code: 'api_error_code.session_closed' }] } },
    });
};

it('says why the roll was refused, such as a closed session', async () => {
    fake.on('POST', '/pans/generate', sessionClosed);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    useIngredientStore.setState({ ingredientCount: 1 });
    await renderView();

    await generate();

    expect(await screen.findByText('apiError.api_error_code.session_closed')).toBeInTheDocument();
});

it('says why the rating was refused, such as a closed session', async () => {
    fake.on('POST', '/ratings', sessionClosed);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    useIngredientStore.setState({ ingredientCount: 1 });
    await renderView();
    await generate();
    const dialog = await screen.findByRole('dialog');

    fireEvent.click(within(dialog).getAllByRole('radio')[3].querySelector('.ant-rate-star-second') as HTMLElement);

    expect(await screen.findByText('apiError.api_error_code.session_closed')).toBeInTheDocument();
});
