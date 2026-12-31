import { act, screen } from '@testing-library/react';
import { renderRoutes } from '../../testUtils';
import { FakeTransport } from '../../lib/api/fakeTransport';
import { learnBuild } from '../../lib/api/appBuild';
import { setTransport } from '../../lib/api/transport';
import { page } from '../update/update';
import { lazyPage } from './lazyPage';

async function open(load: Parameters<typeof lazyPage>[0]) {
    const { router } = renderRoutes([{ path: '/', element: <p>home</p> }, { path: '/pans', lazy: lazyPage(load) }], '/');
    await act(() => router.navigate('/pans?page=2'));
}

it('shows a page once its code has loaded', async () => {
    await open(() => Promise.resolve(() => <p>pans</p>));

    expect(screen.getByText('pans')).toBeInTheDocument();
});

describe('after an update', () => {
    let script: HTMLScriptElement;
    let answers: boolean;
    const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
    const gone = () => Promise.reject(new TypeError('Failed to fetch dynamically imported module'));

    beforeEach(() => {
        vi.useFakeTimers();
        vi.spyOn(console, 'error').mockImplementation(() => {});
        window.sessionStorage.clear();
        script = document.createElement('script');
        script.type = 'module';
        script.setAttribute('src', '/assets/index-own.js');
        document.head.append(script);
        learnBuild('/assets/index-own.js');
        answers = true;
        // The transport learns the build from the answer's headers.
        setTransport(new FakeTransport().on('GET', '/health', () => {
            if (!answers) throw new Error('Network Error');
            learnBuild('/assets/index-new.js');
            return { status: 'ok', version: '2026.03' };
        }));
    });
    afterEach(() => {
        script.remove();
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('loads the app anew at the new address, and shows no failure meanwhile', async () => {
        const reload = vi.spyOn(page, 'reload').mockImplementation(() => {});
        await open(gone);
        await pass(100);

        expect(reload).toHaveBeenCalledTimes(1);
        expect(screen.queryByText('error.page_not_loaded.title')).not.toBeInTheDocument();
    });

    it('asks a server that restarts until it answers', async () => {
        const reload = vi.spyOn(page, 'reload').mockImplementation(() => {});
        answers = false;
        await open(gone);
        expect(screen.getByText('error.page_not_loaded.title')).toBeInTheDocument();
        await pass(15_000);
        expect(reload).not.toHaveBeenCalled();

        answers = true;
        await pass(15_000);
        expect(reload).toHaveBeenCalledTimes(1);
    });

    it('does not load for ever if something keeps the update from being loaded', async () => {
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
            throw new Error('QuotaExceededError');
        });
        await open(gone);
        await pass(5_100);

        expect(screen.getByText('error.page_not_loaded.title')).toBeInTheDocument();
    });
});

it('says that a page did not load, and offers to load the app anew', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const gone = new TypeError('Failed to fetch dynamically imported module');
    await open(() => Promise.reject(gone));

    expect(screen.getByText('error.page_not_loaded.title')).toBeInTheDocument();
    expect(screen.getByText('error.page_not_loaded.message')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'error.page_not_loaded.reload' })).toHaveAttribute('href', '/pans?page=2');
    expect(screen.getByRole('link', { name: 'error.to_start' })).toHaveAttribute('href', '/');
    expect(logged).toHaveBeenCalledWith('Failed to load a page:', gone);
});
