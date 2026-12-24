import { useState } from 'react';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { message } from 'antd';
import { ApiErrorCode, type IngredientForUserDto } from '../../../api/generated/model';
import { ingredientsForUser } from '../../../lib/api/__fixtures__/backendResponses';
import { FakeTransport, type RecordedRequest } from '../../../lib/api/fakeTransport';
import { setTransport, type Transport } from '../../../lib/api/transport';
import { renderRoute } from '../../../testUtils';
import { toReview } from '../allergenReview';
import { AllergenReviewModal } from './AllergenReviewModal';

const [potato, pork, aioli] = ingredientsForUser;
const onClose = vi.fn();

let fake: FakeTransport;
let previous: Transport;
let update: (ingredients: IngredientForUserDto[]) => void;

function Table({ initial }: { initial: IngredientForUserDto[] }) {
    const [ingredients, setIngredients] = useState(initial);
    update = setIngredients;
    return <AllergenReviewModal ingredients={ingredients} sessionKey="s1" onClose={onClose} />;
}

beforeEach(() => {
    fake = new FakeTransport();
    for (const { id } of ingredientsForUser) fake.on('PATCH', `/ingredients/${id}`, potato);
    previous = setTransport(fake);
    onClose.mockClear();
});

afterEach(() => {
    setTransport(previous);
});

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const heading = (ingredient: IngredientForUserDto) => screen.findByRole('heading', { name: ingredient.name as string });
const sent = (ingredient: IngredientForUserDto) => fake.last('PATCH', `/ingredients/${ingredient.id}`)?.body;
const status = () => screen.getByRole('status');
async function check() {
    await waitFor(() => expect(button('ingredient.checkedNext')).toBeEnabled());
    fireEvent.click(button('ingredient.checkedNext'));
}

it('puts what the user waits for first and leaves out what no roll draws or somebody checked', () => {
    const waiting = { ...aioli, awaits_check: true };
    const rest = [{ ...pork, available: false }, { ...pork, name: null }, { ...pork, allergens_checked: true }];

    expect(toReview([potato, ...rest, waiting])).toEqual([waiting, potato]);
});

it('checks one ingredient after the other, stating what was read', async () => {
    renderRoute(<Table initial={[potato, aioli]} />);
    expect(await heading(potato)).toBeInTheDocument();
    const chips = within(screen.getByRole('group', { name: 'ingredient.contains' }));

    fireEvent.click(chips.getByRole('button', { name: 'tags.nuts' }));
    await check();

    const next = await heading(aioli);
    // The focus follows in an effect, which may run after the heading is there.
    await waitFor(() => expect(next).toHaveFocus());
    expect(sent(potato)).toEqual({ nuts: true, allergens_checked: true, label_version: potato.label_version });
    // The second tap of a double tap must not check what nobody has read yet.
    fireEvent.click(button(/ingredient.checkedNext/));
    expect(sent(aioli)).toBeUndefined();

    await check();
    await waitFor(() => expect(status()).toHaveTextContent('ingredient.reviewDone'));
    await waitFor(() => expect(status()).toHaveFocus());
    expect(sent(aioli)).toEqual({ allergens_checked: true, label_version: aioli.label_version });
    fireEvent.click(button('common.close'));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
});

it('keeps the allergen egg on for what counts as a whole egg', async () => {
    renderRoute(<Table initial={[{ ...potato, egg: true, traits: ['egg'] }]} />);
    await heading(potato);

    expect(button('tags.egg')).toBeDisabled();
    expect(button('tags.nuts')).toBeEnabled();
    expect(screen.getByText('ingredient.eggStays')).toBeInTheDocument();
    await check();
    await waitFor(() => expect(sent(potato)).toEqual({ allergens_checked: true, label_version: potato.label_version }));
});

it('shows the allergen egg on once someone calls it a whole egg, whatever was tapped', async () => {
    const withEgg = { ...potato, egg: true };
    renderRoute(<Table initial={[withEgg]} />);
    await heading(potato);
    fireEvent.click(button('tags.egg'));
    expect(button('tags.egg')).toHaveAttribute('aria-pressed', 'false');

    act(() => update([{ ...withEgg, traits: ['egg'] }]));

    expect(button('tags.egg')).toBeDisabled();
    expect(button('tags.egg')).toHaveAttribute('aria-pressed', 'true');
});

it('skipping checks nothing but keeps an allergen already found', async () => {
    renderRoute(<Table initial={[potato, aioli]} />);
    await heading(potato);
    fireEvent.click(button('ingredient.reviewSkip'));

    await heading(aioli);
    expect(sent(potato)).toBeUndefined();
    fireEvent.click(button('tags.egg'));
    fireEvent.click(button('ingredient.reviewSkip'));

    expect(await screen.findByText('ingredient.reviewDone')).toBeInTheDocument();
    expect(sent(aioli)).toEqual({ egg: true });
});

it('stays on an ingredient someone else checked meanwhile instead of moving another under the finger', async () => {
    renderRoute(<Table initial={[potato, aioli]} />);
    await heading(potato);

    act(() => update([{ ...potato, allergens_checked: true, label_version: 'checked' }, aioli]));

    expect(await heading(potato)).toBeInTheDocument();
    expect(status()).toHaveTextContent('ingredient.reviewSettled');
    await waitFor(() => expect(status()).toHaveFocus());
    expect(screen.queryByRole('button', { name: 'ingredient.checkedNext' })).not.toBeInTheDocument();
    fireEvent.click(button('ingredient.reviewNext'));
    expect(await heading(aioli)).toBeInTheDocument();
    expect(sent(potato)).toBeUndefined();
});

it('stays on the ingredient when saving fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    fake.on('PATCH', `/ingredients/${potato.id}`, () => {
        throw new Error('offline');
    });
    renderRoute(<Table initial={[potato]} />);
    await heading(potato);

    await check();

    expect(await screen.findByText('ingredient.updateFailed')).toBeInTheDocument();
    expect(await heading(potato)).toBeInTheDocument();
});

it('keeps what the user taps while the news arrives that someone else has just checked the ingredient', async () => {
    renderRoute(<Table initial={[potato, aioli]} />);
    await heading(potato);

    act(() => update([{ ...potato, allergens_checked: true, label_version: 'checked' }, aioli]));
    fireEvent.click(button('tags.nuts'));
    await check();

    expect(await heading(aioli)).toBeInTheDocument();
    expect(sent(potato)).toEqual({ nuts: true, allergens_checked: true, label_version: 'checked' });
});

it("asks for a new check after someone else's edit, with their allergen and the user's own", async () => {
    const toast = vi.spyOn(message, 'error');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const theirs = { ...potato, name: 'Peanut sauce', nuts: true, label_version: 'theirs' };
    fake.on('PATCH', `/ingredients/${potato.id}`, (request: RecordedRequest) => {
        if ((request.body as { label_version: string }).label_version !== theirs.label_version) {
            throw Object.assign(new Error('Request failed with status code 409'), {
                response: { status: 409, data: { errors: [{ code: ApiErrorCode.ingredient_changed }] } },
            });
        }
        return theirs;
    });
    fake.on('GET', `/ingredients/${potato.id}`, theirs);
    renderRoute(<Table initial={[potato, aioli]} />);
    await heading(potato);
    fireEvent.click(button('tags.egg'));
    await check();
    await waitFor(() => expect(status()).toHaveTextContent('ingredient.changedAndRenamed'));

    // The refetch comes late: until then nothing but a refused check can happen.
    act(() => update([theirs, aioli]));

    expect(await heading(theirs)).toBeInTheDocument();
    expect(status()).toHaveTextContent('ingredient.changedAndRenamed');
    expect(button('tags.nuts')).toHaveAttribute('aria-pressed', 'true');
    expect(button('tags.egg')).toHaveAttribute('aria-pressed', 'true');
    expect(button('ingredient.checkedNext')).toBeDisabled();
    await check();
    expect(await heading(aioli)).toBeInTheDocument();
    expect(sent(potato)).toEqual({ egg: true, allergens_checked: true, label_version: theirs.label_version });
    // The dialog has said it, so no toast does.
    expect(toast).not.toHaveBeenCalled();
});

it('says that a tap could not be saved after a refused check, and keeps it', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    fake.on('GET', `/ingredients/${potato.id}`, { ...potato, allergens_checked: true });
    fake.on('PATCH', `/ingredients/${potato.id}`, (request: RecordedRequest) => {
        if (!(request.body as { allergens_checked?: boolean }).allergens_checked) throw new Error('offline');
        throw Object.assign(new Error('409'), {
            response: { status: 409, data: { errors: [{ code: ApiErrorCode.ingredient_changed }] } },
        });
    });
    renderRoute(<Table initial={[potato]} />);
    await heading(potato);
    fireEvent.click(button('tags.egg'));
    await check();

    await waitFor(() => expect(status()).toHaveTextContent('ingredient.changedNotSaved'));
    expect(button('tags.egg')).toHaveAttribute('aria-pressed', 'true');
});

it('says when an ingredient became unavailable, and still keeps what was found', async () => {
    renderRoute(<Table initial={[potato, aioli]} />);
    await heading(potato);
    expect(status()).toBeEmptyDOMElement();
    fireEvent.click(button('tags.egg'));

    act(() => update([{ ...potato, available: false }, aioli]));

    expect(status()).toHaveTextContent('ingredient.reviewGone');
    expect(screen.queryByRole('button', { name: 'ingredient.checkedNext' })).not.toBeInTheDocument();
    fireEvent.click(button('ingredient.reviewNext'));
    expect(await heading(aioli)).toBeInTheDocument();
    expect(sent(potato)).toEqual({ egg: true });
});

const closeModal = () => fireEvent.click(button('Close'));

it('closing keeps an allergen already found, without a check', async () => {
    renderRoute(<Table initial={[potato]} />);
    await heading(potato);
    fireEvent.click(button('tags.nuts'));

    closeModal();

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(sent(potato)).toEqual({ nuts: true });
});

it('stays open once when closing could not save what was found', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    fake.on('PATCH', `/ingredients/${potato.id}`, () => {
        throw new Error('offline');
    });
    renderRoute(<Table initial={[potato]} />);
    await heading(potato);
    fireEvent.click(button('tags.nuts'));

    closeModal();
    expect(await screen.findByText('ingredient.updateFailed')).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(button('tags.nuts')).toHaveAttribute('aria-pressed', 'true');

    closeModal();
    await waitFor(() => expect(onClose).toHaveBeenCalled());
});

it("keeps an allergen someone else has just confirmed, though this user had taken it off", async () => {
    const nutty = { ...potato, nuts: true };
    renderRoute(<Table initial={[nutty, aioli]} />);
    await heading(potato);
    fireEvent.click(button('tags.nuts'));
    expect(button('tags.nuts')).toHaveAttribute('aria-pressed', 'false');

    act(() => update([{ ...nutty, allergens_checked: true, label_version: 'confirmed' }, aioli]));

    expect(button('tags.nuts')).toHaveAttribute('aria-pressed', 'true');
    expect(status()).toHaveTextContent('ingredient.reviewSettled');
});

it('going to another page keeps an allergen already found, without a check', async () => {
    const { unmount } = renderRoute(<Table initial={[potato]} />);
    await heading(potato);
    fireEvent.click(button('tags.shellfish'));

    unmount();

    await waitFor(() => expect(sent(potato)).toEqual({ shellfish: true }));
});

it('leaving after closing or without a tap sends nothing more', async () => {
    const first = renderRoute(<Table initial={[potato]} />);
    await heading(potato);
    first.unmount();
    expect(fake.requests).toEqual([]);

    const second = renderRoute(<Table initial={[potato]} />);
    await heading(potato);
    fireEvent.click(button('tags.nuts'));
    closeModal();
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    second.unmount();
    expect(fake.requests).toHaveLength(1);
});
