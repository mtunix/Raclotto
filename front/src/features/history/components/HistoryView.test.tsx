import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { type RouteObject } from 'react-router';
import i18n from '../../../i18n';
import { useAppStore } from '../../../AppSlice';
import { useAuthStore } from '../../../AuthSlice';
import { ApiErrorCode, type PanDto, type PanPageDto, type SessionDto } from '../../../api/generated/model';
import { handPickedOutcome, imageGeneration, me, panFilterOptions, panPage, rating, session } from '../../../lib/api/__fixtures__/backendResponses';
import { FakeTransport, type RecordedRequest } from '../../../lib/api/fakeTransport';
import { setTransport, type Transport } from '../../../lib/api/transport';
import { CurrentSessionProvider } from '../../../shared/currentSession';
import { currentPath, renderRoutes, setViewportWidth, settle } from '../../../testUtils';
import { HistoryView } from './HistoryView';

const [newest] = panPage.items;
const pan = (id: number, overrides: Partial<PanDto> = {}): PanDto => ({ ...newest, id, name: `Pan ${id}`, ...overrides });

/** `total` pans with ids total..1, newest first, a page at a time. */
function backend(total: number) {
    return (request: RecordedRequest): PanPageDto => {
        const { limit, offset } = request.query as { limit: number; offset: number };
        const ids = Array.from({ length: total }, (_, i) => total - i).slice(offset, offset + limit);
        return { items: ids.map((id) => pan(id)), total, limit, offset, has_more: offset + ids.length < total };
    };
}

let fake: FakeTransport;
let previous: Transport;

beforeEach(async () => {
    await i18n.changeLanguage('de');
    fake = new FakeTransport();
    fake.on('GET', '/pans/filters', panFilterOptions).on('GET', '/images/generation', imageGeneration);
    previous = setTransport(fake);
    useAuthStore.setState({ user: me });
});

afterEach(() => {
    setTransport(previous);
});


// Pan lists are invalidated through SWR's global cache, so every test gets a session key of its own.
let sessions = 0;
function renderHistory(search = ''): SessionDto & { router: ReturnType<typeof renderRoutes>['router'] } {
    sessions += 1;
    const current = { ...session, key: `history-${sessions}` };
    const routes: RouteObject[] = [{
        path: '/:sessionId/history',
        element: <CurrentSessionProvider session={current}><HistoryView /></CurrentSessionProvider>,
    }];
    const { router } = renderRoutes(routes, `/${current.id}/history${search}`, { sharedCache: true });
    return { ...current, router };
}

const cardOf = (name: string) => screen.getByText(name).closest('.ant-card') as HTMLElement;

it('says the first page is loading while it does', async () => {
    fake.on('GET', '/pans', () => new Promise(() => {}));
    renderHistory();

    expect(screen.getByRole('status', { name: 'common.loading' })).toBeInTheDocument();
    await settle();
});

it('says so when the session has no pans yet, and leads to rolling the first', async () => {
    fake.on('GET', '/pans', { ...panPage, items: [], total: 0, has_more: false });
    const current = renderHistory();

    expect(await screen.findByText('history.noPans')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /history\.rollFirst/ }));
    expect(current.router.state.location.pathname).toBe(`/${current.id}/generate`);
});

it("lists the session's pans with their author, ingredients and average rating", async () => {
    fake.on('GET', '/pans', { ...panPage, has_more: false });
    const current = renderHistory();

    const card = await screen.findByText(newest.name as string).then(() => cardOf(newest.name as string));
    expect(fake.last('GET', '/pans')?.query).toEqual({
        session_key: current.key,
        sort: 'time',
        direction: 'desc',
        limit: 12,
        offset: 0,
    });
    expect(within(card).getByText(newest.author!.name)).toBeInTheDocument();
    for (const ingredient of newest.ingredients) {
        expect(within(card).getByText(ingredient.name as string)).toBeInTheDocument();
    }
    expect(newest.rating).toBe(4.5);
    expect(within(card).getByText('4,5')).toBeInTheDocument();
});

it('marks what makes a pan stand out on its card', async () => {
    fake.on('GET', '/pans', { ...panPage, items: [pan(1, { highlights: ['top_rated', 'twin_pan'] }), pan(2, { highlights: [] })] });
    renderHistory();

    const highlights = within(await screen.findByText('Pan 1').then(() => cardOf('Pan 1'))).getByRole('list', {
        name: 'panCard.highlights',
    });
    expect(within(highlights).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
        'panCard.highlight.top_rated',
        'panCard.highlight.twin_pan',
    ]);
    expect(within(cardOf('Pan 2')).queryByRole('list', { name: 'panCard.highlights' })).not.toBeInTheDocument();
});

it('loads the next page on demand', async () => {
    fake.on('GET', '/pans', backend(14));
    renderHistory();

    await screen.findByText('Pan 14');
    expect(screen.queryByText('Pan 2')).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('history.loadMore'));

    expect(await screen.findByText('Pan 2')).toBeInTheDocument();
    expect(screen.getByText('Pan 14')).toBeInTheDocument();
    expect(fake.last('GET', '/pans')?.query).toMatchObject({ offset: 12 });
    expect(screen.queryByText('history.loadMore')).not.toBeInTheDocument();
});

it('rates a pan and shows its fresh average', async () => {
    let average = newest.rating;
    fake.on('GET', '/pans', () => ({ ...panPage, has_more: false, items: [{ ...newest, rating: average }] }))
        .on('POST', '/ratings', () => {
            average = 3.8;
            return { ...rating, pan_id: newest.id, rating: 3 };
        })
        .on('GET', `/pans/${newest.id}`, () => ({ ...newest, rating: average }));
    renderHistory();
    const card = await screen.findByText(newest.name as string).then(() => cardOf(newest.name as string));

    const thirdStar = within(card).getAllByRole('radio')[2];
    fireEvent.click(thirdStar.querySelector('.ant-rate-star-second') as HTMLElement);

    expect(await within(card).findByText('3,8')).toBeInTheDocument();
    expect(fake.last('POST', '/ratings')?.body).toEqual({ pan_id: newest.id, rating: 3 });
    expect(fake.last('GET', `/pans/${newest.id}`)).toBeDefined();
});

it('rolls a copy of a pan after asking, which earns no XP', async () => {
    fake.on('GET', '/pans', { ...panPage, has_more: false })
        .on('POST', '/pans', handPickedOutcome);
    const current = renderHistory();
    const card = await screen.findByText(newest.name as string).then(() => cardOf(newest.name as string));

    fireEvent.click(within(card).getByText('history.iWantThisToo'));
    const confirm = await screen.findByRole('dialog');
    // Nothing of allergens and checks, since this user avoids none.
    expect(within(confirm).getByText('history.cloneConfirmMessage')).toBeInTheDocument();
    fireEvent.click(within(confirm).getByText('OK'));

    await waitFor(() => expect(fake.last('POST', '/pans')).toBeDefined());
    const request = fake.last('POST', '/pans');
    expect(request?.query).toEqual({ session_key: current.key });
    expect(request?.body).toEqual({ name: newest.name, ingredients: newest.ingredients.map((i) => i.id), roll_id: expect.any(String) as string });
    expect(await screen.findByText('history.panCloned')).toBeInTheDocument();
    expect(useAuthStore.getState().user?.experience_points).toBe(me.experience_points);
    expect(useAppStore.getState().xpNotification.visible).toBe(false);
});

it('says which ingredients keep a copy from the user until they close that', async () => {
    fake.on('GET', '/pans', { ...panPage, has_more: false }).on('POST', '/pans', () => {
        throw Object.assign(new Error('Request failed with status code 409'), {
            response: { status: 409, data: { errors: [{ code: ApiErrorCode.not_tolerated, refused: { not_tolerated: ['Walnut'], unchecked: ['Potato'] } }] } },
        });
    });
    useAuthStore.setState({ user: { ...me, nuts: false } });
    renderHistory();
    const card = await screen.findByText(newest.name as string).then(() => cardOf(newest.name as string));

    fireEvent.click(within(card).getByText('history.iWantThisToo'));
    const confirm = await screen.findByRole('dialog');
    expect(within(confirm).getByText('history.cloneConfirmMessage history.cloneConfirmAllergens')).toBeInTheDocument();
    fireEvent.click(within(confirm).getByText('OK'));

    const names = await screen.findByText('common.refusedNotTolerated common.refusedUnchecked');
    const refusal = names.closest('.ant-modal') as HTMLElement;
    fireEvent.click(within(refusal).getByText('common.close'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
});

it("shows the copy without a level-up, and offers no picture once it closes", async () => {
    fake.on('GET', '/pans', { ...panPage, has_more: false })
        .on('POST', '/pans', handPickedOutcome);
    renderHistory();
    const card = await screen.findByText(newest.name as string).then(() => cardOf(newest.name as string));
    fireEvent.click(within(card).getByText('history.iWantThisToo'));
    const confirm = await screen.findByRole('dialog');
    fireEvent.click(within(confirm).getByText('OK'));

    const result = (await screen.findByText('common.close')).closest('.ant-modal') as HTMLElement;
    expect(within(result).getByText(handPickedOutcome.pan.name as string)).toBeInTheDocument();
    expect(within(result).queryByText(/level.leveledUp/)).not.toBeInTheDocument();
    fireEvent.click(within(result).getByText('common.close'));

    await settle();
    expect(fake.last('POST', '/images/generate-profile-picture')).toBeUndefined();
});

it("lets the author delete their own pan after confirming, and drops it from the list", async () => {
    const mine = pan(2, { user_id: me.id, name: 'Mine' });
    const theirs = pan(1, { user_id: me.id + 1, name: 'Theirs' });
    let stored = [mine, theirs];
    fake.on('GET', '/pans', () => ({ ...panPage, items: stored, total: stored.length, has_more: false }))
        .on('DELETE', `/pans/${mine.id}`, () => {
            stored = [theirs];
        });
    renderHistory();
    await screen.findByText('Mine');

    expect(within(cardOf('Theirs')).queryByRole('button', { name: 'history.panActions' })).not.toBeInTheDocument();
    fireEvent.click(within(cardOf('Mine')).getByRole('button', { name: 'history.panActions' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: /history.deletePan/ }));
    const confirm = await screen.findByRole('dialog');
    expect(fake.last('DELETE', `/pans/${mine.id}`)).toBeUndefined();
    fireEvent.click(within(confirm).getByRole('button', { name: 'history.deleteConfirm' }));

    await waitFor(() => expect(screen.queryByText('Mine')).not.toBeInTheDocument());
    expect(screen.getByText('Theirs')).toBeInTheDocument();
    expect(await screen.findByText('history.panDeleted')).toBeInTheDocument();
});

it("opens the author's profile from their avatar", async () => {
    fake.on('GET', '/pans', { ...panPage, has_more: false });
    renderHistory();
    const card = await screen.findByText(newest.name as string).then(() => cardOf(newest.name as string));

    fireEvent.click(card.querySelector('.ant-avatar') as HTMLElement);

    await waitFor(() => expect(currentPath()).toBe(`/${session.id}/profile/${newest.author!.id}`));
});

function choose(current: string, option: string) {
    fireEvent.mouseDown(screen.getByText(current).closest('.ant-select') as HTMLElement);
    const options = screen.getAllByText(option);
    fireEvent.click(options[options.length - 1]);
}

it('asks the server for the best-rated pans first, whatever is loaded', async () => {
    fake.on('GET', '/pans', (request: RecordedRequest) =>
        (request.query as { sort: string }).sort === 'rating'
            ? { ...panPage, has_more: false, items: [pan(1, { rating: 5 }), pan(14)] }
            : backend(14)(request));
    renderHistory();
    await screen.findByText('Pan 14');
    expect(screen.queryByText('Pan 1')).not.toBeInTheDocument();

    choose('history.time', 'history.rating');

    expect(await screen.findByText('Pan 1')).toBeInTheDocument();
    expect(fake.last('GET', '/pans')?.query).toMatchObject({ sort: 'rating', direction: 'desc', offset: 0 });
    const names = screen.getAllByRole('heading', { level: 4 }).map((heading) => heading.textContent);
    expect(names).toEqual(['Pan 1', 'Pan 14']);
});

it('shows sorting and filters open on a desktop', async () => {
    setViewportWidth(1280);
    fake.on('GET', '/pans', { ...panPage, has_more: false });
    renderHistory();
    await screen.findByText(newest.name as string);

    expect(screen.getByText('history.time')).toBeInTheDocument();
    expect(screen.getByText('history.users')).toBeInTheDocument();
    expect(screen.queryByText('history.sortAndFilters')).not.toBeInTheDocument();
});

it('folds sorting and filters behind a toggle on a phone', async () => {
    setViewportWidth(390);
    fake.on('GET', '/pans', { ...panPage, has_more: false });
    renderHistory();
    await screen.findByText(newest.name as string);
    expect(screen.queryByText('history.time')).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('history.sortAndFilters'));

    expect(screen.getByText('history.time')).toBeInTheDocument();
    expect(screen.getByText('history.users')).toBeInTheDocument();
});

it("offers every user of the session to filter by, and keeps the filters when nothing matches", async () => {
    const [ada, ben] = panFilterOptions.users;
    fake.on('GET', '/pans', (request: RecordedRequest) =>
        (request.query as { user_id?: number[] }).user_id
            ? { ...panPage, items: [], total: 0, has_more: false }
            : { ...panPage, has_more: false, items: [pan(1, { author: ada, user_id: ada.id })] });
    const current = renderHistory();
    await screen.findByText('Pan 1');

    fireEvent.click(screen.getByText('history.users'));
    fireEvent.click(await screen.findByText(ben.name));

    expect(await screen.findByText('history.noPans')).toBeInTheDocument();
    expect(fake.last('GET', '/pans')?.query).toMatchObject({ session_key: current.key, user_id: [ben.id], offset: 0 });
    expect(fake.last('GET', '/pans/filters')?.query).toEqual({ session_key: current.key });
    expect(screen.getByText('history.users')).toBeInTheDocument();
});

it('keeps the sort and filters in the URL', async () => {
    const [, ben] = panFilterOptions.users;
    fake.on('GET', '/pans', { ...panPage, has_more: false });
    const { router } = renderHistory();
    await screen.findByText(newest.name as string);

    choose('history.time', 'history.rating');
    fireEvent.click(screen.getByText('history.users'));
    fireEvent.click(await screen.findByText(ben.name));

    await waitFor(() => expect(router.state.location.search).toBe(`?sort=rating&user=${ben.id}`));
    fireEvent.click(screen.getByText('history.clearFilters'));
    await waitFor(() => expect(router.state.location.search).toBe('?sort=rating'));
});

it('opens with the sort and filters a link names, ignoring what it does not know', async () => {
    const [ada] = panFilterOptions.users;
    fake.on('GET', '/pans', { ...panPage, has_more: false });
    const current = renderHistory(`?sort=counts&direction=sideways&user=${ada.id}&ingredients=4-6&ingredients=2-5`);

    await screen.findByText(newest.name as string);
    expect(fake.last('GET', '/pans')?.query).toEqual({
        session_key: current.key,
        user_id: [ada.id],
        ingredient_count: ['4-6'],
        sort: 'counts',
        direction: 'desc',
        limit: 12,
        offset: 0,
    });
    expect(screen.getByText('history.ingredientCounts')).toBeInTheDocument();
});

it("shows a pan's photo on its card, and the camera only on one's own", async () => {
    const items = [
        pan(2, { user_id: me.id, photo: '/api/pictures/mine' }),
        pan(1, { user_id: me.id + 1, may_remove_photo: false, photo: null }),
    ];
    useAuthStore.setState({ user: { ...me, is_admin: false } });
    fake.on('GET', '/pans', { ...panPage, items, has_more: false });
    renderHistory();

    const own = within(await screen.findByText('Pan 2').then(() => cardOf('Pan 2')));
    expect(own.getByRole('img', { name: 'panPhoto.alt' })).toHaveAttribute('src', '/api/pictures/mine');
    expect(own.getByRole('button', { name: 'panPhoto.title' })).toBeInTheDocument();
    const other = within(cardOf('Pan 1'));
    expect(other.queryByRole('img', { name: 'panPhoto.alt' })).not.toBeInTheDocument();
    expect(other.queryByRole('button', { name: 'panPhoto.title' })).not.toBeInTheDocument();
});
