import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { useAuthStore } from '../../../AuthSlice';
import { ApiErrorCode, type RollOutcomeDto } from '../../../api/generated/model';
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
import { announcedAt, sessionEvent } from '../../../lib/api/__fixtures__/sessionEvents';
import { FakeTransport } from '../../../lib/api/fakeTransport';
import { setTransport, type Transport } from '../../../lib/api/transport';
import { currentPath, renderInSession, settle } from '../../../testUtils';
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
    useAuthStore.setState({ user: me });
});

afterEach(() => {
    setTransport(previous);
    vi.useRealTimers();
    vi.restoreAllMocks();
});

const generateButton = () => screen.getByText('generate.generateButton').closest<HTMLElement>('button')!;
const countInputs = () => screen.getAllByRole<HTMLInputElement>('spinbutton');

async function renderView(options?: Parameters<typeof renderInSession>[2]) {
    const result = renderInSession(session, <GenerateView />, options);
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
    expect(fake.last('POST', '/pans/generate')?.body).toEqual({ num_fill: 2, num_sauce: 0, roll_cheese: false, roll_id: expect.any(String) as string });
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
        roll_id: expect.any(String) as string,
    });
});

describe('during a cheese strike', () => {
    const strike = sessionEvent('cheese_strike', { minutes: 15 });
    const cheeseSwitch = () => within(screen.getByText('generate.rollCheese').closest('label')!).getByRole('switch');

    beforeEach(() => useIngredientStore.setState({ ingredientCount: 1 }));

    it('the cheese switch is off and says until when', async () => {
        let called: (events: unknown) => void = () => {};
        fake.on('GET', '/events', () => new Promise((resolve) => { called = resolve; }));
        await renderView();
        fireEvent.click(screen.getByText('generate.rollCheese'));
        expect(cheeseSwitch()).toBeChecked();

        act(() => called([announcedAt(new Date().toISOString(), strike)]));

        expect(await screen.findByText('generate.cheeseStrikeUntil')).toBeInTheDocument();
        expect(cheeseSwitch()).toHaveAccessibleName(/^generate\.rollCheese\s*generate\.cheeseStrikeUntil$/);
        expect(cheeseSwitch()).toBeDisabled();
        expect(cheeseSwitch()).not.toBeChecked();
    });

    it('a roll still asks for the cheese the user wanted, and its result says why there is none', async () => {
        const struck = { ...noLevelUp, pan: { ...pan, rolled_cheese: false, cheese_level: 0, cheese_on_strike: true } };
        fake.on('GET', '/events', []).on('POST', '/pans/generate', struck);
        await renderView();
        fireEvent.click(screen.getByText('generate.rollCheese'));
        // Called since this phone last asked.
        await generate();

        expect(fake.last('POST', '/pans/generate')?.body).toMatchObject({ roll_cheese: true });
        expect(within(await screen.findByRole('dialog')).getByText('generate.cheeseStruck')).toBeInTheDocument();
    });

    it('nothing remains of one that is over', async () => {
        fake.on('GET', '/events', [announcedAt('2026-01-01T20:00:00+01:00', strike)]);
        await renderView();
        await waitFor(() => expect(fake.last('GET', '/events')).toBeDefined());
        await settle();

        expect(cheeseSwitch()).toBeEnabled();
        expect(screen.queryByText('generate.cheeseStrikeUntil')).not.toBeInTheDocument();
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

it('asks for the same pan again when the answer to a roll got lost', async () => {
    fake.on('POST', '/pans/generate', () => {
        throw new Error('Network Error');
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    useIngredientStore.setState({ ingredientCount: 1 });
    await renderView();
    const rolls = () => fake.requests.filter(({ path }) => path === '/pans/generate').map(({ body }) => (body as { roll_id: string }).roll_id);

    await generate();
    fake.on('POST', '/pans/generate', noLevelUp);
    await generate();

    const [first, again] = rolls();
    expect(first).toHaveLength(32);
    expect(again).toBe(first);
});

it('says how much nobody checked for allergens and leads to where that is done', async () => {
    fake.on('GET', '/ingredients/available-counts', { ...availableCounts, unchecked_fill_count: 2, unchecked_sauce_count: 1 });
    await renderView();

    const notice = (await screen.findByText('generate.unchecked')).closest<HTMLElement>('[role="alert"]')!;
    fireEvent.click(within(notice).getByRole('button', { name: 'generate.checkThem' }));

    await waitFor(() => expect(currentPath()).toBe(`/${session.id}/add`));
});

it('notices a sauce alone, and when others have checked it', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let unchecked = 1;
    fake.on('GET', '/ingredients/available-counts', () => ({ ...availableCounts, unchecked_sauce_count: unchecked }));
    await renderView();
    expect(await screen.findByText('generate.unchecked')).toBeInTheDocument();

    unchecked = 0;
    await act(() => vi.advanceTimersByTimeAsync(10_000));

    await waitFor(() => expect(screen.queryByText('generate.unchecked')).not.toBeInTheDocument());
    vi.useRealTimers();
});

it('says nothing about checks to someone who avoids no allergen', async () => {
    await renderView();

    expect(screen.queryByText('generate.unchecked')).not.toBeInTheDocument();
});

it('says so when nothing is left to draw because the user left it out, and leads to where they take it back', async () => {
    const nothing = { ...availableCounts, fill_count: 0, sauce_count: 0 };
    fake.on('GET', '/ingredients', ingredientsForUser.map((i) => ({ ...i, applicable: false, left_out: true })));
    fake.on('GET', '/ingredients/available-counts', nothing);
    renderInSession(session, <GenerateView />);

    const notice = (await screen.findByText('generate.allLeftOut')).closest<HTMLElement>('[role="alert"]')!;
    fireEvent.click(within(notice).getByRole('button', { name: 'generate.takeBack' }));

    await waitFor(() => expect(currentPath()).toBe(`/${session.id}/add`));
});

it.each([
    ['a fill is left to draw', { fill_count: 1, sauce_count: 0 }, { left_out: true }],
    ['a sauce is left to draw', { fill_count: 0, sauce_count: 1 }, { left_out: true }],
    ['the diet alone rules it all out', { fill_count: 0, sauce_count: 0 }, { left_out: false }],
    ['what they left out has run out anyway', { fill_count: 0, sauce_count: 0 }, { left_out: true, available: false }],
])('says nothing about what they left out while %s', async (_, left, theirs) => {
    const counts = { ...availableCounts, ...left };
    fake.on('GET', '/ingredients', ingredientsForUser.map((i) => ({ ...i, applicable: false, ...theirs })));
    fake.on('GET', '/ingredients/available-counts', counts);
    renderInSession(session, <GenerateView />);
    await screen.findByText(`generate.available: ${counts.fill_count} / ${counts.total_fill_count}`);
    await settle();

    expect(screen.queryByText('generate.allLeftOut')).not.toBeInTheDocument();
});

it('says why nothing could be rolled, and how much is left out by now', async () => {
    useIngredientStore.setState({ ingredientCount: 2 });
    fake.on('POST', '/pans/generate', () => {
        throw Object.assign(new Error('Request failed with status code 409'), {
            response: { status: 409, data: { errors: [{ code: ApiErrorCode.allergens_unchecked }] } },
        });
    });
    await renderView({ sharedCache: true });
    fake.on('GET', '/ingredients/available-counts', { ...availableCounts, unchecked_fill_count: 2 });

    fireEvent.click(generateButton());

    expect(await screen.findByText('apiError.api_error_code.allergens_unchecked')).toBeInTheDocument();
    expect(await screen.findByText('generate.unchecked')).toBeInTheDocument();
});
