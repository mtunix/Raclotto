import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { IngredientType, type ImportIngredientsBody, type IngredientForUserDto } from '../../../api/generated/model';
import { ingredient, ingredientsForUser, me, session } from '../../../lib/api/__fixtures__/backendResponses';
import { ANSWER_MS } from '../../../lib/api/changes';
import { FakeTransport, type RecordedRequest } from '../../../lib/api/fakeTransport';
import { setTransport, type Transport } from '../../../lib/api/transport';
import de from '../../../locales/de/translation.json';
import { useAuthStore } from '../../../AuthSlice';
import { renderInSession } from '../../../testUtils';
import { RETRY_MS, SLOW_MS } from '../addSeveral';
import { KitchenManagement } from './KitchenManagement';
import { MAX_LISTED } from '../nameList';

const [stored] = ingredientsForUser;

let fake: FakeTransport;
let previous: Transport;
let stock: IngredientForUserDto[];

beforeEach(() => {
    stock = [];
    fake = new FakeTransport()
        .on('GET', '/ingredients', () => stock)
        .on('GET', '/ingredients/available-counts', {})
        .on('GET', '/preparation_type', [])
        .on('POST', '/ingredients/import', (request: RecordedRequest) => {
            const added = (request.body as ImportIngredientsBody).ingredients.map((item, i) => ({ ...stored, ...item, id: 100 + i, allergens_checked: false }));
            stock = [...stock, ...(added as IngredientForUserDto[])];
            return { created: added.length, ingredients: added };
        });
    previous = setTransport(fake);
    useAuthStore.setState({ user: me });
});

afterEach(() => {
    setTransport(previous);
});

let sessions = 0;
/** The kitchen, with the dialog `button` opens. */
async function open(button: string) {
    sessions += 1;
    renderInSession({ ...session, key: `several-${sessions}` }, <KitchenManagement />, { sharedCache: true });
    fireEvent.click(await screen.findByRole('button', { name: button }));
    return within(await screen.findByRole('dialog'));
}

const avoidNuts = () => useAuthStore.setState({ user: { ...me, nuts: false } });
const sent = () => (fake.last('POST', '/ingredients/import')?.body as ImportIngredientsBody).ingredients;

describe('the starter list', () => {
    it('is the first step in an empty kitchen, and adds what is ticked in one request', async () => {
        const dialog = await open('kitchen.fromSuggestions');
        const add = () => dialog.getByRole('button', { name: /^kitchen\.add(Count)?$/ });

        expect(dialog.getByText('kitchen.suggestionsHint')).toBeInTheDocument();
        expect(add()).toBeDisabled();
        fireEvent.click(dialog.getByRole('checkbox', { name: /^starter\.prawns/ }));
        fireEvent.click(dialog.getByRole('checkbox', { name: 'starter.potatoes' }));
        fireEvent.click(add());

        expect(await dialog.findByText('kitchen.added')).toBeInTheDocument();
        expect(sent()).toEqual([
            expect.objectContaining({ name: 'starter.potatoes', vegan: true, traits: ['potato'] }),
            expect.objectContaining({ name: 'starter.prawns', fish: true, shellfish: true }),
        ]);
        expect(fake.requests.filter((request) => request.method === 'POST')).toHaveLength(1);
        for (const item of sent()) expect(item).not.toHaveProperty('allergens_checked');
    });

    it('ticks all, none, or a group', async () => {
        const dialog = await open('kitchen.fromSuggestions');
        const ticked = () => dialog.getAllByRole('checkbox', { name: /^starter\./ }).filter((box) => (box as HTMLInputElement).checked).length;
        const all = dialog.getAllByRole('checkbox', { name: /^starter\./ }).length;

        fireEvent.click(dialog.getByRole('button', { name: 'kitchen.all' }));
        expect(ticked()).toBe(all);
        fireEvent.click(dialog.getByRole('button', { name: 'kitchen.none' }));
        expect(ticked()).toBe(0);
        fireEvent.click(dialog.getByRole('checkbox', { name: 'tags.fish' }));
        expect(ticked()).toBe(within(dialog.getByRole('group', { name: 'tags.fish' })).getAllByRole('checkbox').length - 1);
        fireEvent.click(dialog.getByRole('checkbox', { name: 'tags.fish' }));
        expect(ticked()).toBe(0);
    });

    it('leaves out what the kitchen has, and is there from the list of names too', async () => {
        stock = [{ ...stored, name: 'Kartoffeln', available: true }];
        const dialog = await open('kitchen.severalFills');
        fireEvent.click(dialog.getByText('kitchen.suggestions'));

        expect(await dialog.findByRole('checkbox', { name: /^starter\.mushrooms/ })).toBeInTheDocument();
        expect(dialog.queryByRole('checkbox', { name: /^starter\.potatoes/ })).not.toBeInTheDocument();
        expect(dialog.getByText('kitchen.alreadyThere')).toBeInTheDocument();
        expect(dialog.queryByText('kitchen.usedUp')).not.toBeInTheDocument();
    });

    it('says which it leaves out as used up, and makes them available again', async () => {
        stock = [{ ...stored, id: 7, name: 'Kartoffeln', available: false }];
        fake.on('POST', '/ingredients/refill', () => {
            stock = [{ ...stock[0], available: true }];
            return stock[0];
        });
        const dialog = await open('kitchen.severalFills');
        fireEvent.click(dialog.getByText('kitchen.suggestions'));

        expect(await dialog.findByText('kitchen.usedUp')).toBeInTheDocument();
        expect(dialog.queryByText('kitchen.alreadyThere')).not.toBeInTheDocument();
        expect(dialog.queryByRole('checkbox', { name: /^starter\.potatoes/ })).not.toBeInTheDocument();
        fireEvent.click(dialog.getByRole('button', { name: 'kitchen.makeAvailableNamed' }));

        expect(await dialog.findByText('kitchen.alreadyThere')).toBeInTheDocument();
        expect(dialog.queryByText('kitchen.usedUp')).not.toBeInTheDocument();
        expect(dialog.getByText('kitchen.alreadyThere').parentElement).toHaveFocus();
    });

    it('says that everything arrives unchecked, before and after, to whoever avoids an allergen', async () => {
        avoidNuts();
        const dialog = await open('kitchen.fromSuggestions');
        expect(dialog.getByText('kitchen.suggestionsUnchecked')).toBeInTheDocument();
        fireEvent.click(dialog.getByRole('checkbox', { name: 'starter.potatoes' }));
        fireEvent.click(dialog.getByRole('button', { name: 'kitchen.addCount' }));

        expect(await dialog.findByText('kitchen.addedSuggestionsHint')).toBeInTheDocument();
    });

    it('says only that the allergens are suggested to whoever avoids none, and ends without a review', async () => {
        const dialog = await open('kitchen.fromSuggestions');
        expect(dialog.getByText('kitchen.suggestionsHint')).toBeInTheDocument();
        expect(dialog.queryByText('kitchen.suggestionsUnchecked')).not.toBeInTheDocument();
        fireEvent.click(dialog.getByRole('checkbox', { name: 'starter.potatoes' }));
        fireEvent.click(dialog.getByRole('button', { name: 'kitchen.addCount' }));

        expect(await dialog.findByText('kitchen.added')).toBeInTheDocument();
        expect(dialog.queryByText('kitchen.addedSuggestionsHint')).not.toBeInTheDocument();
        expect(dialog.queryByRole('button', { name: 'kitchen.checkNow' })).not.toBeInTheDocument();
        fireEvent.click(dialog.getByRole('button', { name: 'common.close' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        expect(document.querySelector('.kitchen')).toHaveFocus();
    });

    it('offers the review once what was added is in the list', async () => {
        avoidNuts();
        const dialog = await open('kitchen.fromSuggestions');
        fireEvent.click(dialog.getByRole('checkbox', { name: 'starter.potatoes' }));
        fireEvent.click(dialog.getByRole('button', { name: 'kitchen.addCount' }));
        await dialog.findByText('kitchen.added');
        await waitFor(() => expect(dialog.getByRole('button', { name: 'kitchen.checkNow' })).not.toHaveClass('ant-btn-loading'));
        fireEvent.click(dialog.getByRole('button', { name: 'kitchen.checkNow' }));

        expect(await screen.findByRole('heading', { name: 'starter.potatoes' })).toBeInTheDocument();
        expect(screen.getByText('ingredient.reviewTitle')).toBeInTheDocument();
    });

    it('gives the keyboard to the review button when what opened it is gone', async () => {
        avoidNuts();
        const dialog = await open('kitchen.fromSuggestions');
        fireEvent.click(dialog.getByRole('checkbox', { name: 'starter.potatoes' }));
        fireEvent.click(dialog.getByRole('button', { name: 'kitchen.addCount' }));
        await dialog.findByText('kitchen.added');
        await screen.findByText('ingredient.review');
        fireEvent.click(dialog.getByRole('button', { name: 'kitchen.later' }));

        await waitFor(() => expect(screen.getByText('ingredient.review').closest('button')).toHaveFocus());
        expect(screen.queryByText('kitchen.emptyTitle')).not.toBeInTheDocument();
    });

    it('keeps what was ticked when adding is refused', async () => {
        fake.on('POST', '/ingredients/import', () => { throw Object.assign(new Error('refused'), { status: 422 }); });
        const dialog = await open('kitchen.fromSuggestions');
        fireEvent.click(dialog.getByRole('checkbox', { name: 'starter.potatoes' }));
        fireEvent.click(dialog.getByRole('button', { name: 'kitchen.addCount' }));

        expect(await screen.findByText('kitchen.addFailed')).toBeInTheDocument();
        expect(dialog.getByRole('checkbox', { name: 'starter.potatoes' })).toBeChecked();
        await waitFor(() => expect(dialog.getByRole('button', { name: 'kitchen.addCount' })).toBeEnabled());
        expect(dialog.queryByText(/maybeArrived/)).not.toBeInTheDocument();
    });
});

const type = (dialog: Awaited<ReturnType<typeof open>>, text: string) =>
    fireEvent.change(dialog.getByLabelText('kitchen.names'), { target: { value: text } });

describe('a list of names', () => {
    it('adds the names under one type and category, without a word about allergens', async () => {
        const dialog = await open('kitchen.fromList');
        type(dialog, '- Zucchini\r\n- Lauch,');
        const add = dialog.getByRole('button', { name: 'kitchen.addCount' });
        // Guessing one would put meat on a vegetarian's plate.
        expect(add).toBeDisabled();
        expect(dialog.getByText('ingredient.categoryRequired')).toBeInTheDocument();
        fireEvent.click(dialog.getByRole('button', { name: 'tags.vegan' }));
        fireEvent.click(add);

        expect(await dialog.findByText('kitchen.added')).toBeInTheDocument();
        const same = { type: IngredientType.FILL, meat: false, vegetarian: false, vegan: true, fish: false };
        expect(sent()).toEqual([{ name: 'Zucchini', ...same }, { name: 'Lauch', ...same }]);
    });

    it('shows what stays out and why, and lets the user add it all the same', async () => {
        stock = [{ ...stored, ...ingredient, name: 'Mais' }];
        const dialog = await open('kitchen.severalFills');
        type(dialog, `mais\nLauch\nlauch\n${'x'.repeat(101)}`);
        const box = (name: RegExp) => dialog.getByRole('checkbox', { name });

        expect(box(/^mais.*problem\.there/)).not.toBeChecked();
        expect(box(/^Lauch$/)).toBeChecked();
        expect(box(/^lauch.*problem\.repeated/)).not.toBeChecked();
        expect(box(/^x+.*problem\.tooLong/)).toBeDisabled();
        fireEvent.click(box(/^mais/));
        fireEvent.click(dialog.getByRole('button', { name: 'tags.vegan' }));
        fireEvent.click(dialog.getByRole('button', { name: 'kitchen.addCount' }));

        await dialog.findByText('kitchen.added');
        expect(sent().map(({ name }) => name)).toEqual(['mais', 'Lauch']);
    });

    it.each([['tells whoever avoids an allergen', true], ['does not tell anybody else', false]])('%s that the names arrive unchecked', async (_, avoids) => {
        if (avoids) avoidNuts();
        const dialog = await open('kitchen.fromList');
        type(dialog, 'Lauch');
        expect(dialog.queryAllByText('kitchen.uncheckedHint')).toHaveLength(avoids ? 1 : 0);
        fireEvent.click(dialog.getByRole('button', { name: 'tags.vegan' }));
        fireEvent.click(dialog.getByRole('button', { name: 'kitchen.addCount' }));

        await dialog.findByText('kitchen.added');
        expect(dialog.queryAllByText('kitchen.addedHint')).toHaveLength(avoids ? 1 : 0);
    });

    it('says when there are too many', async () => {
        const dialog = await open('kitchen.fromList');
        fireEvent.click(dialog.getByRole('button', { name: 'tags.vegan' }));
        const names = Array.from({ length: MAX_LISTED }, (_, i) => `Nr ${i}`).join('\n');
        type(dialog, names);
        expect(dialog.getByRole('button', { name: 'kitchen.addCount' })).toBeEnabled();
        type(dialog, `${names}\nLauch`);

        expect(dialog.getByText('kitchen.tooMany')).toBeInTheDocument();
        expect(dialog.getByRole('button', { name: 'kitchen.addCount' })).toBeDisabled();
    });
});

describe('nothing arrives twice', () => {
    const imports = () => fake.requests.filter(({ path }) => path === '/ingredients/import').length;
    const inKitchen = (name: string, id: number): IngredientForUserDto => ({ ...stored, id, name, available: true });
    const tick = (dialog: Awaited<ReturnType<typeof open>>, key: string) =>
        fireEvent.click(dialog.getByRole('checkbox', { name: new RegExp(`^starter\\.${key}`) }));
    const offline = () => { throw new Error('offline'); };

    /** `names` of the import arrive, but no answer does; the kitchen can't be read either until the connection is `back`. */
    function loseTheAnswer(names: string[]) {
        let gone = false;
        fake.on('POST', '/ingredients/import', () => {
            stock = [...stock, ...names.map((name, i) => inKitchen(name, 200 + i))];
            gone = true;
            offline();
        }).on('GET', '/ingredients', () => (gone ? offline() : stock));
        return {
            back: () => {
                fake.on('GET', '/ingredients', () => stock);
                window.dispatchEvent(new Event('online'));
            },
        };
    }

    beforeEach(() => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    it('sends nothing more after a lost answer until the kitchen is fetched, and then only what is missing', async () => {
        const connection = loseTheAnswer([de.starter.potatoes]);
        const dialog = await open('kitchen.fromSuggestions');
        tick(dialog, 'potatoes');
        tick(dialog, 'mushrooms');
        fireEvent.click(dialog.getByRole('button', { name: 'kitchen.addCount' }));

        expect(await dialog.findByText('kitchen.maybeArrived kitchen.reloading kitchen.reloadNoAnswer')).toBeInTheDocument();
        const add = dialog.getByRole('button', { name: 'kitchen.addCount' });
        expect(add).toBeDisabled();
        expect(add).toHaveAccessibleDescription('kitchen.maybeArrived kitchen.reloading kitchen.reloadNoAnswer');
        expect(await screen.findByText('kitchen.addUnclear')).toBeInTheDocument();
        connection.back();

        await waitFor(() => expect(add).toBeEnabled());
        expect(dialog.getByText('kitchen.maybeArrived kitchen.notTwice')).toBeInTheDocument();
        expect(dialog.queryByRole('checkbox', { name: /^starter\.potatoes/ })).not.toBeInTheDocument();
        expect(imports()).toBe(1);

        fake.on('POST', '/ingredients/import', { created: 1, ingredients: [inKitchen('Champignons', 300)] });
        fireEvent.click(add);
        await dialog.findByText('kitchen.added');
        expect(sent().map(({ name }) => name)).toEqual(['starter.mushrooms']);
    });

    it('keeps trying to fetch the kitchen by itself', async () => {
        loseTheAnswer([]);
        const dialog = await open('kitchen.fromSuggestions');
        tick(dialog, 'potatoes');
        vi.useFakeTimers({ shouldAdvanceTime: true });
        try {
            fireEvent.click(dialog.getByRole('button', { name: 'kitchen.addCount' }));
            await dialog.findByText('kitchen.maybeArrived kitchen.reloading kitchen.reloadNoAnswer');
            fake.on('GET', '/ingredients', () => stock);
            await vi.advanceTimersByTimeAsync(RETRY_MS);
            await waitFor(() => expect(dialog.getByRole('button', { name: 'kitchen.addCount' })).toBeEnabled());
        } finally {
            vi.useRealTimers();
        }
    });

    it('fetches the kitchen at once when the connection is back', async () => {
        const connection = loseTheAnswer([]);
        const dialog = await open('kitchen.fromSuggestions');
        tick(dialog, 'potatoes');
        // The clock stands still, so no retry of its own comes first.
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
        try {
            fireEvent.click(dialog.getByRole('button', { name: 'kitchen.addCount' }));
            const passed = () => act(async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); });
            await passed();
            expect(dialog.getByText('kitchen.maybeArrived kitchen.reloading kitchen.reloadNoAnswer')).toBeInTheDocument();
            connection.back();
            await passed();
            expect(dialog.getByRole('button', { name: 'kitchen.addCount' })).toBeEnabled();
        } finally {
            vi.useRealTimers();
        }
    });

    it('asks again for a name the kitchen had already, once an answer got lost', async () => {
        stock = [inKitchen('Mais', 1)];
        const connection = loseTheAnswer(['Mais']);
        const dialog = await open('kitchen.severalFills');
        type(dialog, 'Mais');
        fireEvent.click(await dialog.findByRole('checkbox', { name: /^Mais.*problem\.there/ }));
        fireEvent.click(dialog.getByRole('button', { name: 'tags.vegan' }));
        fireEvent.click(dialog.getByRole('button', { name: 'kitchen.addCount' }));
        await dialog.findByText('kitchen.maybeArrived kitchen.reloading kitchen.reloadNoAnswer');
        connection.back();

        expect(await dialog.findByText('kitchen.maybeArrived kitchen.notTwice')).toBeInTheDocument();
        expect(dialog.getByRole('checkbox', { name: /^Mais/ })).not.toBeChecked();
        expect(dialog.getByRole('button', { name: 'kitchen.add' })).toBeDisabled();
    });

    it('sends nothing without a connection', async () => {
        const dialog = await open('kitchen.fromSuggestions');
        tick(dialog, 'potatoes');
        fake.on('GET', '/ingredients', offline);
        fireEvent.click(dialog.getByRole('button', { name: 'kitchen.addCount' }));

        expect(await dialog.findByText('kitchen.reloading kitchen.reloadNoAnswer')).toBeInTheDocument();
        expect(await screen.findByText('kitchen.addFailed')).toBeInTheDocument();
        expect(dialog.getByRole('button', { name: 'kitchen.addCount' })).toBeDisabled();
        expect(imports()).toBe(0);
    });

    it('gives up on a fetch that hangs, and goes on once one is answered', async () => {
        const dialog = await open('kitchen.fromSuggestions');
        tick(dialog, 'potatoes');
        fake.on('GET', '/ingredients', () => new Promise(() => {}));
        vi.useFakeTimers({ shouldAdvanceTime: true });
        try {
            fireEvent.click(dialog.getByRole('button', { name: 'kitchen.addCount' }));
            await act(() => vi.advanceTimersByTimeAsync(2 * ANSWER_MS));
            expect(dialog.getByText('kitchen.reloading kitchen.reloadNoAnswer')).toBeInTheDocument();
            // The dialog says it already.
            expect(screen.queryByText('kitchen.addFailed')).not.toBeInTheDocument();
            expect(console.error).not.toHaveBeenCalled();
            fake.on('GET', '/ingredients', () => stock);
            await act(() => vi.advanceTimersByTimeAsync(ANSWER_MS + RETRY_MS));
            await waitFor(() => expect(dialog.getByRole('button', { name: 'kitchen.addCount' })).toBeEnabled());
            expect(imports()).toBe(0);
        } finally {
            vi.useRealTimers();
        }
    });

    it.each([
        ['tries again while the server fails', 503, 'kitchen.reloading kitchen.reloadFailing', 3],
        ['asks no more once the server refuses', 403, 'kitchen.reloadRefused', 0],
    ])('%s', async (_, status, text, retries) => {
        const dialog = await open('kitchen.fromSuggestions');
        tick(dialog, 'potatoes');
        fake.on('GET', '/ingredients', () => { throw Object.assign(new Error('no'), { status }); });
        vi.useFakeTimers({ shouldAdvanceTime: true });
        try {
            fireEvent.click(dialog.getByRole('button', { name: 'kitchen.addCount' }));
            expect(await dialog.findByText(text)).toBeInTheDocument();
            await act(() => vi.advanceTimersByTimeAsync(RETRY_MS / 2));
            const fetched = () => fake.requests.filter(({ method, path }) => method === 'GET' && path === '/ingredients').length;
            const before = fetched();
            await act(() => vi.advanceTimersByTimeAsync(3 * RETRY_MS));

            expect(fetched() - before).toBe(retries);
            expect(dialog.getByText(text)).toBeInTheDocument();
            expect(dialog.getByRole('button', { name: 'kitchen.addCount' })).toBeDisabled();
            expect(imports()).toBe(0);
        } finally {
            vi.useRealTimers();
        }
    });

    it('shows what someone else added before the dialog was opened', async () => {
        sessions += 1;
        renderInSession({ ...session, key: `several-${sessions}` }, <KitchenManagement />, { sharedCache: true });
        const button = await screen.findByRole('button', { name: 'kitchen.fromSuggestions' });
        stock = [inKitchen('Kartoffeln', 1)];
        fireEvent.click(button);
        const dialog = within(await screen.findByRole('dialog'));

        await waitFor(() => expect(dialog.queryByRole('checkbox', { name: /^starter\.potatoes/ })).not.toBeInTheDocument());
        expect(dialog.getByRole('checkbox', { name: /^starter\.mushrooms/ })).toBeInTheDocument();
    });

    it('sends nothing when someone else was faster, and shows what is left', async () => {
        const dialog = await open('kitchen.fromSuggestions');
        tick(dialog, 'potatoes');
        tick(dialog, 'mushrooms');
        stock = [inKitchen('Potatoes', 1)];
        fireEvent.click(dialog.getByRole('button', { name: 'kitchen.addCount' }));

        expect(await dialog.findByText('kitchen.changedMeanwhile')).toBeInTheDocument();
        expect(dialog.queryByRole('checkbox', { name: /^starter\.potatoes/ })).not.toBeInTheDocument();
        expect(imports()).toBe(0);
        fireEvent.click(dialog.getByRole('button', { name: 'kitchen.addCount' }));

        await dialog.findByText('kitchen.added');
        expect(sent().map(({ name }) => name)).toEqual(['starter.mushrooms']);
    });

    it('sends a list anyway when someone else added something it does not have', async () => {
        const dialog = await open('kitchen.fromList');
        type(dialog, 'Lauch');
        fireEvent.click(dialog.getByRole('button', { name: 'tags.vegan' }));
        stock = [inKitchen('Mais', 1)];
        fireEvent.click(dialog.getByRole('button', { name: 'kitchen.addCount' }));

        await dialog.findByText('kitchen.added');
        expect(sent().map(({ name }) => name)).toEqual(['Lauch']);
    });

    it('sends nothing once the dialog was closed', async () => {
        const dialog = await open('kitchen.fromSuggestions');
        tick(dialog, 'potatoes');
        let answer: (kitchen: IngredientForUserDto[]) => void = () => {};
        fake.on('GET', '/ingredients', () => new Promise((resolve) => { answer = resolve; }));
        fireEvent.click(dialog.getByRole('button', { name: 'kitchen.addCount' }));
        fireEvent.click(dialog.getByRole('button', { name: 'common.cancel' }));
        await act(() => { answer([]); return Promise.resolve(); });

        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        expect(imports()).toBe(0);
    });

    describe('while the import of a dialog closed meanwhile is under way', () => {
        type Settle = { arrive: () => void; fail: (error: Error) => void };

        /** Sends potatoes and closes the dialog; `reopen` opens the next one, which has mushrooms ticked too. */
        async function closeWhileSending(leavePage: boolean) {
            let settle: Settle = { arrive: () => {}, fail: () => {} };
            fake.on('POST', '/ingredients/import', () => new Promise((resolve, reject) => {
                settle = {
                    arrive: () => {
                        const added = [inKitchen(de.starter.potatoes, 200)];
                        stock = [...stock, ...added];
                        resolve({ created: 1, ingredients: added });
                    },
                    fail: reject,
                };
            }));
            sessions += 1;
            const current = { ...session, key: `several-${sessions}` };
            const page = renderInSession(current, <KitchenManagement />, { sharedCache: true });
            fireEvent.click(await screen.findByRole('button', { name: 'kitchen.fromSuggestions' }));
            const first = within(await screen.findByRole('dialog'));
            tick(first, 'potatoes');
            fireEvent.click(first.getByRole('button', { name: 'kitchen.addCount' }));
            await waitFor(() => expect(imports()).toBe(1));
            if (leavePage) page.unmount();
            else fireEvent.click(first.getByRole('button', { name: 'common.cancel' }));

            if (leavePage) renderInSession(current, <KitchenManagement />, { sharedCache: true });
            fireEvent.click(await screen.findByRole('button', { name: 'kitchen.fromSuggestions' }));
            const dialog = within(await screen.findByRole('dialog'));
            tick(dialog, 'potatoes');
            tick(dialog, 'mushrooms');
            return { dialog, settle };
        }

        it.each([['closing and reopening', false], ['leaving the page and coming back', true]])('%s waits for it, then adds only what is missing', async (_, leavePage) => {
            const { dialog, settle } = await closeWhileSending(leavePage);
            const add = dialog.getByRole('button', { name: 'kitchen.addCount' });

            expect(add).toBeDisabled();
            expect(add).toHaveAccessibleDescription('kitchen.stillAdding');
            fireEvent.click(add);
            await act(() => { settle.arrive(); return Promise.resolve(); });

            expect(await dialog.findByText('kitchen.earlierArrived kitchen.notTwice')).toBeInTheDocument();
            expect(dialog.queryByRole('checkbox', { name: /^starter\.potatoes/ })).not.toBeInTheDocument();
            expect(imports()).toBe(1);

            fake.on('POST', '/ingredients/import', { created: 1, ingredients: [inKitchen('Champignons', 300)] });
            fireEvent.click(dialog.getByRole('button', { name: 'kitchen.addCount' }));
            await dialog.findByText('kitchen.added');
            expect(sent().map(({ name }) => name)).toEqual(['starter.mushrooms']);
        });

        it('says that reloading helps when it takes too long, but never goes on by itself', async () => {
            vi.useFakeTimers({ shouldAdvanceTime: true });
            try {
                const { dialog, settle } = await closeWhileSending(false);
                await act(() => vi.advanceTimersByTimeAsync(SLOW_MS / 2));
                expect(dialog.getByText('kitchen.stillAdding')).toBeInTheDocument();
                await act(() => vi.advanceTimersByTimeAsync(SLOW_MS));
                expect(dialog.getByText('kitchen.stillAdding kitchen.stillAddingLong')).toBeInTheDocument();
                await act(() => vi.advanceTimersByTimeAsync(20 * SLOW_MS));
                expect(dialog.getByRole('button', { name: 'kitchen.addCount' })).toBeDisabled();
                expect(imports()).toBe(1);

                await act(() => { settle.arrive(); return Promise.resolve(); });
                expect(await dialog.findByText('kitchen.earlierArrived kitchen.notTwice')).toBeInTheDocument();
                await act(() => vi.advanceTimersByTimeAsync(SLOW_MS));
                expect(dialog.queryByText(/stillAdding/)).not.toBeInTheDocument();
            } finally {
                vi.useRealTimers();
            }
        });

        it('says that it may have arrived when no answer comes', async () => {
            const { dialog, settle } = await closeWhileSending(false);
            await act(() => { settle.fail(new Error('offline')); return Promise.resolve(); });

            expect(await dialog.findByText('kitchen.maybeArrived kitchen.notTwice')).toBeInTheDocument();
            expect(dialog.getByRole('button', { name: 'kitchen.addCount' })).toBeEnabled();
        });

        it('goes on without a word when it was refused', async () => {
            const { dialog, settle } = await closeWhileSending(false);
            await act(() => { settle.fail(Object.assign(new Error('refused'), { status: 422 })); return Promise.resolve(); });

            await waitFor(() => expect(dialog.getByRole('button', { name: 'kitchen.addCount' })).toBeEnabled());
            expect(dialog.queryByText(/maybeArrived|earlierArrived/)).not.toBeInTheDocument();
        });
    });
});

describe('a slip of the hand', () => {
    const beside = () => {
        const around = document.querySelector('.ant-modal-wrap') as HTMLElement;
        fireEvent.mouseDown(around);
        fireEvent.mouseUp(around);
        fireEvent.click(around);
    };
    const escape = () => fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape', code: 'Escape', keyCode: 27 });

    it.each([['a tap beside the dialog', beside], ['Escape', escape]])('%s closes it only while there is nothing to lose', async (_, slip) => {
        const dialog = await open('kitchen.fromList');
        type(dialog, 'Lauch');
        slip();
        expect(dialog.getByLabelText('kitchen.names')).toHaveValue('Lauch');
        expect(screen.getByRole('dialog')).toBeInTheDocument();

        type(dialog, '');
        slip();
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });

    it.each([['a tap beside the dialog', beside], ['Escape', escape]])('%s keeps what was ticked', async (_, slip) => {
        const dialog = await open('kitchen.fromSuggestions');
        fireEvent.click(dialog.getByRole('checkbox', { name: 'starter.potatoes' }));
        slip();

        expect(screen.getByRole('dialog')).toBeInTheDocument();
        expect(dialog.getByRole('checkbox', { name: 'starter.potatoes' })).toBeChecked();
    });
});
