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

it('loads the app anew at the new address when an update has replaced the files, and shows no failure meanwhile', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const reload = vi.spyOn(page, 'reload').mockImplementation(() => {});
    const script = document.createElement('script');
    script.type = 'module';
    script.setAttribute('src', '/assets/index-own.js');
    document.head.append(script);
    // The transport learns the build from the answer's headers.
    setTransport(new FakeTransport().on('GET', '/health', () => {
        learnBuild('/assets/index-new.js');
        return { status: 'ok', version: '2026.03' };
    }));

    await open(() => Promise.reject(new TypeError('Failed to fetch dynamically imported module')));

    expect(reload).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('error.page_not_loaded.title')).not.toBeInTheDocument();
    script.remove();
    vi.restoreAllMocks();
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
