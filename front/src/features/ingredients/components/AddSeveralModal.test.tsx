import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { IngredientType, type ImportIngredientsBody, type IngredientForUserDto } from '../../../api/generated/model';
import { ingredient, ingredientsForUser, session } from '../../../lib/api/__fixtures__/backendResponses';
import { FakeTransport, type RecordedRequest } from '../../../lib/api/fakeTransport';
import { setTransport, type Transport } from '../../../lib/api/transport';
import { renderInSession } from '../../../testUtils';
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

    it('leaves out what the kitchen has, unavailable or not, and is there from the list of names too', async () => {
        stock = [{ ...stored, name: 'Kartoffeln', available: false }];
        const dialog = await open('kitchen.severalFills');
        fireEvent.click(dialog.getByText('kitchen.suggestions'));

        expect(await dialog.findByRole('checkbox', { name: /^starter\.mushrooms/ })).toBeInTheDocument();
        expect(dialog.queryByRole('checkbox', { name: /^starter\.potatoes/ })).not.toBeInTheDocument();
        expect(dialog.getByText('kitchen.alreadyThere')).toBeInTheDocument();
    });

    it('offers the review once what was added is in the list', async () => {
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
        const dialog = await open('kitchen.fromSuggestions');
        fireEvent.click(dialog.getByRole('checkbox', { name: 'starter.potatoes' }));
        fireEvent.click(dialog.getByRole('button', { name: 'kitchen.addCount' }));
        await dialog.findByText('kitchen.added');
        await screen.findByText('ingredient.review');
        fireEvent.click(dialog.getByRole('button', { name: 'kitchen.later' }));

        await waitFor(() => expect(screen.getByText('ingredient.review').closest('button')).toHaveFocus());
        expect(screen.queryByText('kitchen.emptyTitle')).not.toBeInTheDocument();
    });

    it('keeps what was ticked when adding fails', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        fake.on('POST', '/ingredients/import', () => { throw new Error('offline'); });
        const dialog = await open('kitchen.fromSuggestions');
        fireEvent.click(dialog.getByRole('checkbox', { name: 'starter.potatoes' }));
        fireEvent.click(dialog.getByRole('button', { name: 'kitchen.addCount' }));

        expect(await screen.findByText('kitchen.addFailed')).toBeInTheDocument();
        expect(dialog.getByRole('checkbox', { name: 'starter.potatoes' })).toBeChecked();
    });
});

describe('a list of names', () => {
    const type = (dialog: Awaited<ReturnType<typeof open>>, text: string) =>
        fireEvent.change(dialog.getByLabelText('kitchen.names'), { target: { value: text } });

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
