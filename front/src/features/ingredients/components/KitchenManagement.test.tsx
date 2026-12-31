import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { ApiErrorCode, IngredientType, type IngredientForUserDto, type SessionDto } from '../../../api/generated/model';
import { ingredient, ingredientsForUser, me, prepType, prepTypes, session } from '../../../lib/api/__fixtures__/backendResponses';
import { FakeTransport, type RecordedRequest } from '../../../lib/api/fakeTransport';
import { report } from '../../../lib/api/changes';
import { setTransport, type Transport } from '../../../lib/api/transport';
import { useAuthStore } from '../../../AuthSlice';
import { renderInSession, setViewportWidth } from '../../../testUtils';
import { SEARCHABLE_FROM } from '../kitchenSearch';
import { KitchenManagement } from './KitchenManagement';

const [potato, , aioli, leek] = ingredientsForUser;
const [defaultPrepType] = prepTypes;

let fake: FakeTransport;
let previous: Transport;
let stock: IngredientForUserDto[];

beforeEach(() => {
    stock = ingredientsForUser;
    fake = new FakeTransport()
        .on('GET', '/ingredients', () => stock)
        .on('GET', '/ingredients/available-counts', {})
        .on('GET', '/preparation_type', prepTypes);
    previous = setTransport(fake);
    useAuthStore.setState({ user: me });
});

afterEach(() => {
    setTransport(previous);
});

const avoidNuts = () => useAuthStore.setState({ user: { ...me, nuts: false } });
const fetches = (path: string) => fake.requests.filter((r) => r.method === 'GET' && r.path === path).length;
const buttonWith = (label: string, scope: HTMLElement = document.body) =>
    within(scope).getByText(label).closest('button') as HTMLElement;
const itemOf = (name: string) => screen.getByText(name).closest('.item-list-row') as HTMLElement;
const deleteButtonOf = (name: string) => itemOf(name).querySelector('.confirm-delete-button') as HTMLElement;

// Changes refetch through SWR's global cache, so every test gets a session key of its own.
let sessions = 0;
async function renderKitchen(): Promise<SessionDto> {
    sessions += 1;
    const current = { ...session, key: `kitchen-${sessions}` };
    renderInSession(current, <KitchenManagement />, { sharedCache: true });
    await screen.findByText(potato.name as string);
    return current;
}

async function openTab(label: string) {
    fireEvent.click(screen.getByText(label));
    await waitFor(() => expect(screen.getByText(label).closest('.ant-segmented-item')).toHaveClass('ant-segmented-item-selected'));
}

describe('ingredients and sauces', () => {
    it("lists the session's fills, with what the diet rules out folded away", async () => {
        const current = await renderKitchen();

        expect(fake.last('GET', '/ingredients')?.query).toEqual({ session_key: current.key });
        expect(screen.getByText(leek.name as string)).toBeInTheDocument();
        expect(screen.queryByText(aioli.name as string)).not.toBeInTheDocument();
        expect(screen.queryByText('Pork')).not.toBeInTheDocument();

        fireEvent.click(screen.getByText('ingredient.nonApplicable'));

        expect(await screen.findByText('Pork')).toBeInTheDocument();
    });

    it('lists the sauces on their own tab', async () => {
        await renderKitchen();

        await openTab('ingredient.sauces');
        fireEvent.click(screen.getByText('ingredient.nonApplicable'));

        expect(await screen.findByText(aioli.name as string)).toBeInTheDocument();
        expect(screen.queryByText(potato.name as string)).not.toBeInTheDocument();
    });

    it('folds what the user waits for apart from what the diet rules out, and opens the review', async () => {
        avoidNuts();
        stock = stock.map((i) => (i.name === 'Pork' ? { ...i, applicable: false, awaits_check: true } : { ...i, allergens_checked: true }));
        await renderKitchen();

        expect(screen.queryByText('ingredient.nonApplicable')).not.toBeInTheDocument();
        fireEvent.click(screen.getByText('ingredient.unchecked'));
        expect(await screen.findByText('Pork')).toBeInTheDocument();
        fireEvent.click(buttonWith('ingredient.review'));

        expect(await within(await screen.findByRole('dialog')).findByRole('heading', { name: 'Pork' })).toBeInTheDocument();
    });

    it('says nothing of checks to whoever avoids no allergen', async () => {
        stock = stock.map((i) => ({ ...i, allergens_checked: false }));
        await renderKitchen();

        expect(screen.queryByText('ingredient.review')).not.toBeInTheDocument();
        expect(screen.queryByText('ingredient.unchecked')).not.toBeInTheDocument();
    });

    it('offers no review once everything is checked', async () => {
        avoidNuts();
        stock = stock.map((i) => ({ ...i, allergens_checked: true }));
        await renderKitchen();

        expect(screen.queryByText('ingredient.review')).not.toBeInTheDocument();
        expect(screen.queryByText('ingredient.unchecked')).not.toBeInTheDocument();
    });

    /** The server's answer to leaving out or taking back, and the list it gives from then on. */
    function answerTaste(method: 'PUT' | 'DELETE', id: number) {
        fake.on(method, `/ingredients/${id}/left-out`, () => {
            stock = stock.map((i) => (i.id === id ? { ...i, left_out: method === 'PUT', applicable: method === 'DELETE' } : i));
            return undefined;
        });
    }

    it('leaves out what the user does not like, folds it away and says that this is no place for an allergy', async () => {
        await renderKitchen();
        answerTaste('PUT', leek.id);
        const button = within(itemOf(leek.name as string)).getByRole('button', { name: 'ingredient.leaveOut' });
        button.focus();

        fireEvent.click(button);

        expect(await screen.findByText('ingredient.leftOut')).toBeInTheDocument();
        expect(await screen.findByText('ingredient.nowLeftOut')).toBeInTheDocument();
        // Read without unfolding the group.
        expect(screen.getByText('ingredient.leftOutHint')).toBeInTheDocument();
        expect(screen.queryByText(leek.name as string)).not.toBeInTheDocument();
        await waitFor(() => expect(fetches('/ingredients')).toBe(2));
    });

    describe('where the keyboard is once the row has gone', () => {
        const names = ['Mais', 'Birnen', 'Oliven'];
        const tasteOf = (name: string, label = 'ingredient.leaveOut') => within(itemOf(name)).getByRole('button', { name: label });
        /** Presses it as a keyboard does: the button has the focus. */
        const press = (button: HTMLElement) => {
            act(() => button.focus());
            fireEvent.click(button);
        };

        beforeEach(() => {
            stock = names.map((name, i) => ({ ...potato, name, id: 101 + i }));
            for (const { id } of stock) {
                answerTaste('PUT', id);
                answerTaste('DELETE', id);
            }
        });

        async function renderFills() {
            renderInSession({ ...session, key: `focus-${(sessions += 1)}` }, <KitchenManagement />, { sharedCache: true });
            await screen.findByText('Mais');
        }

        it('is on the next one, then on the one before, then on the group they went to', async () => {
            await renderFills();

            press(tasteOf('Birnen'));
            await waitFor(() => expect(tasteOf('Oliven')).toHaveFocus());
            press(tasteOf('Oliven'));
            await waitFor(() => expect(tasteOf('Mais')).toHaveFocus());
            press(tasteOf('Mais'));
            await waitFor(() => expect(screen.getByRole('button', { name: /ingredient\.leftOut / })).toHaveFocus());
        });

        it('is on the next one to take back, and on the one just taken back after the last', async () => {
            stock = stock.map((i) => ({ ...i, applicable: false, left_out: i.name !== 'Oliven', available: i.name !== 'Oliven' }));
            renderInSession({ ...session, key: `focus-${(sessions += 1)}` }, <KitchenManagement />, { sharedCache: true });
            fireEvent.click(await screen.findByText('ingredient.leftOut'));
            await screen.findByText('Mais');

            press(tasteOf('Mais', 'ingredient.takeBack'));
            await waitFor(() => expect(tasteOf('Birnen', 'ingredient.takeBack')).toHaveFocus());
            press(tasteOf('Birnen', 'ingredient.takeBack'));
            await waitFor(() => expect(tasteOf('Birnen')).toHaveFocus());
        });

        it('is on the nearest one before the last', async () => {
            await renderFills();

            press(tasteOf('Oliven'));

            await waitFor(() => expect(tasteOf('Birnen')).toHaveFocus());
        });

        it.each([
            ['scrolls there for a keyboard', true],
            ['leaves the page where a finger or a mouse has scrolled it', false],
        ])('%s', async (_, byKeyboard) => {
            await renderFills();
            const button = tasteOf('Birnen');
            const matches = button.matches.bind(button);
            vi.spyOn(button, 'matches').mockImplementation((selector) => (selector === ':focus-visible' ? byKeyboard : matches(selector)));
            const focus = vi.spyOn(tasteOf('Oliven'), 'focus');

            press(button);

            await waitFor(() => expect(focus).toHaveBeenCalledWith({ preventScroll: !byKeyboard }));
        });

        it('goes nowhere when it failed, whatever the list says later', async () => {
            const key = `focus-${(sessions += 1)}`;
            renderInSession({ ...session, key }, <KitchenManagement />, { sharedCache: true });
            await screen.findByText('Mais');
            fake.on('PUT', `/ingredients/${stock[1].id}/left-out`, () => {
                throw Object.assign(new Error('Request failed with status code 409'), {
                    response: { status: 409, data: { errors: [{ code: ApiErrorCode.session_closed }] } },
                });
            });
            press(tasteOf('Birnen'));
            await screen.findByText('apiError.api_error_code.session_closed');
            act(() => tasteOf('Birnen').blur());

            // Left out in another tab.
            stock = stock.map((i) => (i.name === 'Birnen' ? { ...i, left_out: true, applicable: false } : i));
            await act(() => report({ type: 'catalogChanged', sessionKey: key }));

            expect(await screen.findByText('ingredient.leftOut')).toBeInTheDocument();
            expect(document.body).toHaveFocus();
        });

        it('takes a key that is held down for one press, on a row and on the group it leads to', async () => {
            await renderFills();
            // What the browser does with it unless prevented: a click.
            expect(fireEvent.keyDown(tasteOf('Mais'), { key: 'Enter' })).toBe(true);
            expect(fireEvent.keyDown(tasteOf('Mais'), { key: 'Enter', repeat: true })).toBe(false);
            // Space clicks once, when it is let go, so its repeats need no stopping.
            expect(fireEvent.keyDown(tasteOf('Mais'), { key: ' ', repeat: true })).toBe(true);

            fireEvent.click(tasteOf('Mais'));
            const group = await screen.findByRole('button', { name: /ingredient\.leftOut / });
            fireEvent.keyDown(group, { key: 'Enter', repeat: true });
            expect(group).toHaveAttribute('aria-expanded', 'false');
            fireEvent.keyDown(group, { key: 'Enter' });
            expect(group).toHaveAttribute('aria-expanded', 'true');
        });

        it('stays with whoever has gone on to something else meanwhile', async () => {
            await renderFills();
            press(tasteOf('Birnen'));
            act(() => tasteOf('Mais').focus());

            await screen.findByText('ingredient.leftOut');

            expect(tasteOf('Mais')).toHaveFocus();
        });

        it('keeps to what a search found', async () => {
            stock = [...stock, ...Array.from({ length: 9 }, (_, i) => ({ ...potato, name: `Birne ${i}`, id: 201 + i }))];
            await renderFills();
            fireEvent.change(screen.getByRole('textbox', { name: 'kitchen.search' }), { target: { value: 'Birnen' } });
            await waitFor(() => expect(screen.queryByText('Mais')).not.toBeInTheDocument());
            const found = screen.getAllByRole('button', { name: 'ingredient.leaveOut' });
            expect(found).toHaveLength(1);

            press(found[0]);

            await waitFor(() => expect(screen.getByRole('button', { name: /ingredient\.leftOut / })).toHaveFocus());
            expect(tasteOf('Birnen', 'ingredient.takeBack')).toBeInTheDocument();
        });

        it('says only the last of many quick taps', async () => {
            await renderFills();

            for (const name of names) fireEvent.click(tasteOf(name));

            await waitFor(() => expect(screen.queryByRole('button', { name: 'ingredient.leaveOut' })).not.toBeInTheDocument());
            await waitFor(() => expect(screen.getAllByText('ingredient.nowLeftOut')).toHaveLength(1));
        });
    });

    it('takes back what was left out, which is in no other group', async () => {
        stock = stock.map((i) => ({ ...i, allergens_checked: true, applicable: i.id !== leek.id, left_out: i.id === leek.id }));
        await renderKitchen();
        answerTaste('DELETE', leek.id);
        expect(screen.queryByText('ingredient.nonApplicable')).not.toBeInTheDocument();

        fireEvent.click(screen.getByText('ingredient.leftOut'));
        await screen.findByText(leek.name as string);
        fireEvent.click(within(itemOf(leek.name as string)).getByRole('button', { name: 'ingredient.takeBack' }));

        await waitFor(() => expect(screen.queryByText('ingredient.leftOut')).not.toBeInTheDocument());
        expect(within(itemOf(leek.name as string)).getByRole('button', { name: 'ingredient.leaveOut' })).toBeInTheDocument();
    });

    it('leaves it where it is when the server refuses', async () => {
        await renderKitchen();
        fake.on('PUT', `/ingredients/${leek.id}/left-out`, () => {
            throw Object.assign(new Error('Request failed with status code 409'), {
                response: { status: 409, data: { errors: [{ code: ApiErrorCode.session_closed }] } },
            });
        });

        fireEvent.click(within(itemOf(leek.name as string)).getByRole('button', { name: 'ingredient.leaveOut' }));

        expect(await screen.findByText('apiError.api_error_code.session_closed')).toBeInTheDocument();
        expect(screen.queryByText('ingredient.leftOut')).not.toBeInTheDocument();
        expect(itemOf(leek.name as string)).toBeInTheDocument();
    });

    it('takes an ingredient out of the stock on the second click only', async () => {
        const current = await renderKitchen();
        fake.on('DELETE', `/ingredients/${potato.id}`, () => {
            stock = stock.map((i) => (i.id === potato.id ? { ...i, available: false } : i));
            return undefined;
        });

        fireEvent.click(deleteButtonOf(potato.name as string));
        expect(fake.last('DELETE', `/ingredients/${potato.id}`)).toBeUndefined();
        fireEvent.click(deleteButtonOf(potato.name as string));

        expect(fake.last('DELETE', `/ingredients/${potato.id}`)?.query).toEqual({ session_key: current.key });
        expect(await screen.findByText('ingredient.unavailable')).toBeInTheDocument();
        expect(screen.queryByText(potato.name as string)).not.toBeInTheDocument();
        expect(fetches('/ingredients')).toBe(2);
    });

    it('edits an ingredient, then opens the next one as it is', async () => {
        await renderKitchen();
        fake.on('PATCH', `/ingredients/${leek.id}`, { ...ingredient, name: 'Ramps' });

        fireEvent.click(within(itemOf(leek.name as string)).getByTitle('common.edit'));
        const dialog = await screen.findByRole('dialog');
        expect(within(dialog).getByPlaceholderText('common.enterName')).toHaveValue(leek.name);
        fireEvent.change(within(dialog).getByPlaceholderText('common.enterName'), { target: { value: 'Ramps' } });
        fireEvent.click(buttonWith('common.save', dialog));

        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        expect(fake.last('PATCH', `/ingredients/${leek.id}`)?.body).toEqual({ name: 'Ramps', allergens_checked: true, label_version: leek.label_version });
        await waitFor(() => expect(fetches('/ingredients')).toBe(2));

        fireEvent.click(within(itemOf(potato.name as string)).getByTitle('common.edit'));
        expect(within(await screen.findByRole('dialog')).getByPlaceholderText('common.enterName')).toHaveValue(potato.name);
    });

    it('says in the list which ingredient nobody has checked, to whoever avoids an allergen', async () => {
        avoidNuts();
        stock = stock.map((i) => ({ ...i, allergens_checked: i.name !== leek.name }));
        await renderKitchen();

        expect(within(itemOf(leek.name as string)).queryAllByText('ingredient.unchecked')).not.toHaveLength(0);
        expect(within(itemOf(potato.name as string)).queryAllByText('ingredient.unchecked')).toHaveLength(0);
    });

    /** Someone else's edit reaches the server, but not this list yet; the server refuses a check that missed it. */
    function editElsewhere(id: number, theirs: Partial<IngredientForUserDto>) {
        const stored = { ...(stock.find((i) => i.id === id) as IngredientForUserDto), ...theirs, label_version: 'theirs' };
        fake.on('GET', `/ingredients/${id}`, () => stock.find((i) => i.id === id));
        fake.on('PATCH', `/ingredients/${id}`, (request: RecordedRequest) => {
            const { label_version: read, ...changes } = request.body as { label_version?: string; allergens_checked?: boolean };
            if (stock.every((i) => i.label_version !== 'theirs' && i.label_version !== 'ours')) stock = stock.map((i) => (i.id === id ? stored : i));
            const now = stock.find((i) => i.id === id) as IngredientForUserDto;
            if (changes.allergens_checked && read !== now.label_version) {
                throw Object.assign(new Error('Request failed with status code 409'), {
                    response: { status: 409, data: { errors: [{ code: ApiErrorCode.ingredient_changed }] } },
                });
            }
            stock = stock.map((i) => (i.id === id ? { ...now, allergens_checked: false, ...changes, label_version: 'ours' } : i));
            return now;
        });
    }

    it("never checks over someone else's rename and warning from an older form", async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        await renderKitchen();
        editElsewhere(leek.id, { name: 'Peanut sauce', nuts: true });
        fireEvent.click(within(itemOf(leek.name as string)).getByTitle('common.edit'));
        const dialog = await screen.findByRole('dialog');
        fireEvent.click(within(dialog).getByText('tags.egg'));
        fireEvent.click(buttonWith('common.save', dialog));

        expect(await within(dialog).findByText('ingredient.changedAndRenamed')).toBeInTheDocument();
        expect(stock.find((i) => i.id === leek.id)).toMatchObject({ nuts: true, egg: false });
        expect(within(dialog).getByPlaceholderText('common.enterName')).toHaveValue('Peanut sauce');
        for (const tag of ['tags.nuts', 'tags.egg']) {
            expect(within(dialog).getByRole('button', { name: tag })).toHaveAttribute('aria-pressed', 'true');
        }
        await waitFor(() => expect(buttonWith('common.save', dialog)).toBeEnabled());
        fireEvent.click(buttonWith('common.save', dialog));

        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        expect(stock.find((i) => i.id === leek.id)).toMatchObject({ name: 'Peanut sauce', nuts: true, egg: true, allergens_checked: true });
    });

    it('enters a warning from a refused form at once, and says so only while the form is open', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        stock = stock.map((i) => ({ ...i, allergens_checked: false }));
        await renderKitchen();
        editElsewhere(leek.id, { allergens_checked: true });
        const open = async () => {
            fireEvent.click(within(itemOf(leek.name as string)).getByTitle('common.edit'));
            return screen.findByRole('dialog');
        };
        const dialog = await open();
        fireEvent.click(within(dialog).getByText('tags.egg'));
        fireEvent.click(buttonWith('common.save', dialog));

        expect(await within(dialog).findByText('ingredient.changedAndAdded')).toBeInTheDocument();
        expect(stock.find((i) => i.id === leek.id)).toMatchObject({ egg: true, allergens_checked: false });
        fireEvent.click(buttonWith('common.cancel', dialog));
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        expect(within(await open()).queryByText('ingredient.changedAndAdded')).not.toBeInTheDocument();
    });

    it('checks it on the next save, though the warning is entered already', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        await renderKitchen();
        editElsewhere(leek.id, { nuts: true, allergens_checked: true });
        fireEvent.click(within(itemOf(leek.name as string)).getByTitle('common.edit'));
        const dialog = await screen.findByRole('dialog');
        fireEvent.click(within(dialog).getByText('tags.egg'));
        fireEvent.click(buttonWith('common.save', dialog));
        expect(await within(dialog).findByText('ingredient.changedAndAdded')).toBeInTheDocument();
        await waitFor(() => expect(within(dialog).getByRole('button', { name: 'tags.nuts' })).toHaveAttribute('aria-pressed', 'true'));
        expect(stock.find((i) => i.id === leek.id)).toMatchObject({ nuts: true, egg: true, allergens_checked: false });

        await waitFor(() => expect(buttonWith('common.save', dialog)).toBeEnabled());
        fireEvent.click(buttonWith('common.save', dialog));

        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        expect(stock.find((i) => i.id === leek.id)).toMatchObject({ nuts: true, egg: true, allergens_checked: true });
    });

    it('never checks over a warning the review has not shown yet', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        avoidNuts();
        stock = stock.map((i) => ({ ...i, allergens_checked: i.id !== leek.id }));
        await renderKitchen();
        editElsewhere(leek.id, { nuts: true, allergens_checked: true });
        fireEvent.click(buttonWith('ingredient.review'));
        const dialog = await screen.findByRole('dialog');
        const check = async () => {
            const button = () => within(dialog).getByRole('button', { name: 'ingredient.checkedNext' });
            await waitFor(() => expect(button()).toBeEnabled());
            fireEvent.click(button());
        };
        fireEvent.click(within(dialog).getByRole('button', { name: 'tags.egg' }));
        await check();

        // The warning counts although this user never taps again.
        expect(await within(dialog).findByText('ingredient.changedAndAdded')).toBeInTheDocument();
        expect(stock.find((i) => i.id === leek.id)).toMatchObject({ nuts: true, egg: true, allergens_checked: false });
        await waitFor(() => expect(within(dialog).getByRole('button', { name: 'tags.nuts' })).toHaveAttribute('aria-pressed', 'true'));
        expect(within(dialog).getByRole('button', { name: 'tags.egg' })).toHaveAttribute('aria-pressed', 'true');
        await check();

        expect(await within(dialog).findByText('ingredient.reviewDone')).toBeInTheDocument();
        expect(stock.find((i) => i.id === leek.id)).toMatchObject({ nuts: true, egg: true, allergens_checked: true });
    });

    it('returns the keyboard to the review button, or to the page once that is gone', async () => {
        avoidNuts();
        await renderKitchen();
        fireEvent.click(buttonWith('ingredient.review'));
        fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Close' }));
        await waitFor(() => expect(buttonWith('ingredient.review')).toHaveFocus());

        fireEvent.click(buttonWith('ingredient.review'));
        const dialog = await screen.findByRole('dialog');
        stock = stock.map((i) => ({ ...i, allergens_checked: true }));
        await act(() => report({ type: 'catalogChanged', sessionKey: `kitchen-${sessions}` }));
        fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
        await waitFor(() => expect(document.querySelector('.kitchen')).toHaveFocus());
    });

    it('adds a sauce from the sauces tab', async () => {
        const current = await renderKitchen();
        fake.on('POST', '/ingredients', { ...ingredient, name: 'Chili', type: IngredientType.SAUCE });
        await openTab('ingredient.sauces');

        fireEvent.click(buttonWith('ingredient.addSauce'));
        const dialog = await screen.findByRole('dialog');
        expect(within(dialog).getByRole('radio', { name: 'ingredient.sauce' })).toBeChecked();
        fireEvent.change(within(dialog).getByPlaceholderText('common.enterName'), { target: { value: 'Chili' } });
        fireEvent.click(buttonWith('common.create', dialog));

        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        expect(fake.last('POST', '/ingredients')?.query).toEqual({ session_key: current.key });
        expect(fake.last('POST', '/ingredients')?.body).toMatchObject({ name: 'Chili', type: IngredientType.SAUCE });
    });
});

describe('the search', () => {
    const field = () => screen.getByRole('textbox', { name: 'kitchen.search' });
    const search = (text: string) => fireEvent.change(field(), { target: { value: text } });
    const extra = (name: string, theirs: Partial<IngredientForUserDto> = {}) => ({ ...potato, name, ...theirs });

    beforeEach(() => {
        const names = ['Mais', 'Lauch', 'Birnen', 'Oliven!', 'Zwiebeln', 'Käsekuchen', 'Cornichons'];
        stock = [
            ...ingredientsForUser,
            ...names.map((name) => extra(name)),
            extra('Raclettekäse', { available: false }),
            extra('Ziegenkäse', { applicable: false, left_out: true }),
            extra('Schmelzkäsesoße', { type: IngredientType.SAUCE, applicable: false }),
        ].map((item, i) => ({ ...item, id: i + 1 }));
    });

    it('is offered only once there is enough to search', async () => {
        stock = ingredientsForUser;
        await renderKitchen();

        expect(screen.queryByRole('textbox', { name: 'kitchen.search' })).not.toBeInTheDocument();
    });

    it('finds in every list, unavailable and folded ones too, and clears', async () => {
        fake.on('GET', '/preparation_type', [...prepTypes, { ...prepType, name: 'Käsig' }]);
        await renderKitchen();
        search('KASE');

        for (const name of ['Käsekuchen', 'Raclettekäse', 'Ziegenkäse', 'Schmelzkäsesoße']) expect(screen.getByText(name)).toBeInTheDocument();
        expect(screen.queryByText('Käsig')).not.toBeInTheDocument();
        expect(screen.queryByText(potato.name as string)).not.toBeInTheDocument();
        expect(screen.getByText('kitchen.matches')).toBeInTheDocument();
        expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual(['ingredient.ingredients', 'ingredient.sauces']);

        fireEvent.click(screen.getByRole('button', { name: 'kitchen.clearSearch' }));
        expect(field()).toHaveValue('');
        expect(field()).toHaveFocus();
        expect(screen.getByText(potato.name as string)).toBeInTheDocument();
        expect(screen.queryByText('Raclettekäse')).not.toBeInTheDocument();
    });

    it('says when nothing matches', async () => {
        await renderKitchen();
        search('Trüffel');

        expect(screen.getByText('kitchen.noMatch')).toBeInTheDocument();
    });

    it('filters all three columns of a wide screen', async () => {
        setViewportWidth(1280);
        fake.on('GET', '/preparation_type', [...prepTypes, { ...prepType, name: 'Käse drüber' }]);
        await renderKitchen();
        await screen.findByText(defaultPrepType.name);
        search('käse');

        for (const name of ['Käsekuchen', 'Schmelzkäsesoße', 'Käse drüber']) expect(screen.getByText(name)).toBeInTheDocument();
        for (const name of [potato.name as string, defaultPrepType.name]) expect(screen.queryByText(name)).not.toBeInTheDocument();
        search('Käsekuchen');
        expect(screen.getAllByText('kitchen.noMatchHere')).toHaveLength(2);
    });
});

describe('a name that is there already', () => {
    const typeName = (dialog: HTMLElement, name: string) =>
        fireEvent.change(within(dialog).getByPlaceholderText('common.enterName'), { target: { value: name } });

    it('is said while adding, and can be added all the same', async () => {
        await renderKitchen();
        fake.on('POST', '/ingredients', ingredient);
        fireEvent.click(buttonWith('ingredient.addIngredient'));
        const dialog = await screen.findByRole('dialog');
        typeName(dialog, 'Something else');
        expect(within(dialog).queryByText('kitchen.nameThere')).not.toBeInTheDocument();
        typeName(dialog, ` ${(potato.name as string).toUpperCase()} `);

        expect(within(dialog).getByText('kitchen.nameThere')).toBeInTheDocument();
        expect(within(dialog).queryByText('ingredient.makeAvailable')).not.toBeInTheDocument();
        fireEvent.click(buttonWith('common.create', dialog));
        await waitFor(() => expect(fake.last('POST', '/ingredients')).toBeDefined());
    });

    it('is offered again instead of a new one when it is unavailable', async () => {
        stock = stock.map((i) => (i.id === leek.id ? { ...i, available: false } : i));
        await renderKitchen();
        fake.on('POST', '/ingredients/refill', () => {
            stock = stock.map((i) => (i.id === leek.id ? { ...i, available: true } : i));
            return { ...ingredient, id: leek.id };
        });
        fireEvent.click(buttonWith('ingredient.addIngredient'));
        const dialog = await screen.findByRole('dialog');
        typeName(dialog, leek.name as string);
        expect(within(dialog).getByText('kitchen.nameUnavailable')).toBeInTheDocument();
        fireEvent.click(buttonWith('ingredient.makeAvailable', dialog));

        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        expect(fake.last('POST', '/ingredients/refill')?.body).toEqual({ id: leek.id });
        expect(fake.last('POST', '/ingredients')).toBeUndefined();
        expect(await screen.findByText(leek.name as string)).toBeInTheDocument();
    });

    it('is said while renaming, but not of the ingredient itself', async () => {
        await renderKitchen();
        fireEvent.click(within(itemOf(leek.name as string)).getByTitle('common.edit'));
        const dialog = await screen.findByRole('dialog');
        typeName(dialog, `${leek.name} `);
        expect(within(dialog).queryByText('kitchen.nameThere')).not.toBeInTheDocument();
        typeName(dialog, potato.name as string);

        expect(within(dialog).getByText('kitchen.nameThere')).toBeInTheDocument();
        expect(buttonWith('common.save', dialog)).toBeEnabled();
    });

    it('can be made available while renaming, which keeps the form and what was changed in it', async () => {
        stock = stock.map((i) => (i.id === leek.id ? { ...i, available: false } : i));
        await renderKitchen();
        fake.on('POST', '/ingredients/refill', () => {
            stock = stock.map((i) => (i.id === leek.id ? { ...i, available: true } : i));
            return { ...ingredient, id: leek.id };
        });
        fireEvent.click(within(itemOf(potato.name as string)).getByTitle('common.edit'));
        const dialog = await screen.findByRole('dialog');
        typeName(dialog, leek.name as string);
        fireEvent.click(buttonWith('ingredient.makeAvailable', dialog));

        expect(await within(dialog).findByText('kitchen.nameThere')).toBeInTheDocument();
        expect(within(dialog).getByPlaceholderText('common.enterName')).toHaveValue(leek.name);
    });

    it('is said of a preparation type, and does not keep it from being added', async () => {
        await renderKitchen();
        await openTab('ingredient.preparationTypes');
        fireEvent.click(buttonWith('ingredient.addPreparationType'));
        fireEvent.change(screen.getByPlaceholderText('ingredient.preparationTypeName'), { target: { value: defaultPrepType.name.toUpperCase() } });

        expect(screen.getByText('kitchen.preparationTypeThere')).toBeInTheDocument();
        expect(buttonWith('common.save')).toBeEnabled();
    });
});

describe('preparation types', () => {
    it("lists the defaults and the session's own, and lets only the session's own be deleted", async () => {
        fake.on('GET', '/preparation_type', [...prepTypes, prepType]);
        const current = await renderKitchen();

        await openTab('ingredient.preparationTypes');

        expect(fake.last('GET', '/preparation_type')?.query).toEqual({ session_key: current.key });
        expect(within(itemOf(defaultPrepType.name)).getByText('(ingredient.default)')).toBeInTheDocument();
        expect(deleteButtonOf(defaultPrepType.name)).toBeNull();
        expect(within(itemOf(prepType.name)).queryByText('(ingredient.default)')).not.toBeInTheDocument();
        expect(deleteButtonOf(prepType.name)).toBeInTheDocument();
    });

    it("deletes a session's preparation type on the second click only", async () => {
        let listed = [...prepTypes, prepType];
        fake.on('GET', '/preparation_type', () => listed)
            .on('DELETE', `/preparation_type/${prepType.id}`, () => {
                listed = prepTypes;
                return undefined;
            });
        await renderKitchen();
        await openTab('ingredient.preparationTypes');

        fireEvent.click(deleteButtonOf(prepType.name));
        expect(fake.last('DELETE', `/preparation_type/${prepType.id}`)).toBeUndefined();
        fireEvent.click(deleteButtonOf(prepType.name));

        expect(await screen.findByText('ingredient.preparationTypeDeleted')).toBeInTheDocument();
        expect(fake.last('DELETE', `/preparation_type/${prepType.id}`)).toBeDefined();
        await waitFor(() => expect(screen.queryByText(prepType.name)).not.toBeInTheDocument());
        expect(screen.getByText(defaultPrepType.name)).toBeInTheDocument();
    });

    it('adds a preparation type with a name', async () => {
        let listed = prepTypes;
        fake.on('GET', '/preparation_type', () => listed)
            .on('POST', '/preparation_type', () => {
                listed = [...prepTypes, prepType];
                return prepType;
            });
        const current = await renderKitchen();
        await openTab('ingredient.preparationTypes');

        fireEvent.click(buttonWith('ingredient.addPreparationType'));
        const name = screen.getByPlaceholderText('ingredient.preparationTypeName');
        expect(name).toHaveAttribute('maxlength', '100');
        fireEvent.change(name, { target: { value: '   ' } });
        expect(buttonWith('common.save')).toBeDisabled();
        fireEvent.change(name, { target: { value: ` ${prepType.name} ` } });
        fireEvent.click(buttonWith('common.save'));

        expect(fake.last('POST', '/preparation_type')?.body).toEqual({ name: prepType.name });
        expect(fake.last('POST', '/preparation_type')?.query).toEqual({ session_key: current.key });
        expect(await screen.findByText(prepType.name)).toBeInTheDocument();
        expect(screen.queryByPlaceholderText('ingredient.preparationTypeName')).not.toBeInTheDocument();
        expect(buttonWith('ingredient.addPreparationType')).toBeInTheDocument();
    });

    it('keeps a half-typed preparation type while another list or a search is open', async () => {
        stock = Array.from({ length: SEARCHABLE_FROM }, (_, i) => ({ ...potato, id: i + 1, name: i === 0 ? potato.name : `Nr ${i}` }));
        await renderKitchen();
        await openTab('ingredient.preparationTypes');
        const field = () => screen.queryByPlaceholderText('ingredient.preparationTypeName');
        fireEvent.click(buttonWith('ingredient.addPreparationType'));
        expect(field()).toHaveFocus();
        fireEvent.change(field() as HTMLElement, { target: { value: 'Gri' } });

        await openTab('ingredient.sauces');
        expect(field()).not.toBeInTheDocument();
        await openTab('ingredient.preparationTypes');
        expect(field()).toHaveValue('Gri');

        const search = screen.getByRole('textbox', { name: 'kitchen.search' });
        act(() => search.focus());
        fireEvent.change(search, { target: { value: defaultPrepType.name } });
        // The panel comes back with the search, and leaves it the keyboard.
        expect(search).toHaveFocus();
        fireEvent.change(search, { target: { value: '' } });
        expect(field()).toHaveValue('Gri');
        expect(search).toHaveFocus();
    });

    it('drops an unsaved preparation type on cancel', async () => {
        await renderKitchen();
        await openTab('ingredient.preparationTypes');

        fireEvent.click(buttonWith('ingredient.addPreparationType'));
        fireEvent.change(screen.getByPlaceholderText('ingredient.preparationTypeName'), { target: { value: 'Grill' } });
        fireEvent.click(buttonWith('common.cancel'));
        fireEvent.click(buttonWith('ingredient.addPreparationType'));

        expect(screen.getByPlaceholderText('ingredient.preparationTypeName')).toHaveValue('');
        expect(fake.last('POST', '/preparation_type')).toBeUndefined();
    });

    it('drops an unsaved preparation type on Escape', async () => {
        await renderKitchen();
        await openTab('ingredient.preparationTypes');

        fireEvent.click(buttonWith('ingredient.addPreparationType'));
        const name = screen.getByPlaceholderText('ingredient.preparationTypeName');
        fireEvent.change(name, { target: { value: 'Grill' } });
        fireEvent.keyDown(name, { key: 'Escape' });

        expect(screen.queryByPlaceholderText('ingredient.preparationTypeName')).not.toBeInTheDocument();
        expect(buttonWith('ingredient.addPreparationType')).toBeInTheDocument();
    });
});

describe('on a wide screen', () => {
    beforeEach(() => setViewportWidth(1280));

    it('shows the fills, the sauces and the preparation types side by side, without a switch', async () => {
        await renderKitchen();

        expect(screen.getByRole('heading', { level: 2, name: 'ingredient.ingredients' })).toBeInTheDocument();
        expect(screen.getByRole('heading', { level: 2, name: 'ingredient.sauces' })).toBeInTheDocument();
        expect(screen.getByRole('heading', { level: 2, name: 'ingredient.preparationTypes' })).toBeInTheDocument();
        expect(document.querySelector('.ant-segmented')).toBeNull();
        expect(await screen.findByText(defaultPrepType.name)).toBeInTheDocument();
        expect(screen.getByText(potato.name as string)).toBeInTheDocument();
    });

    it("adds a sauce from the sauces' column", async () => {
        await renderKitchen();

        fireEvent.click(buttonWith('ingredient.addSauce'));

        const dialog = await screen.findByRole('dialog');
        expect(within(dialog).getByRole('radio', { name: 'ingredient.sauce' })).toBeChecked();
    });
});
