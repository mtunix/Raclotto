import { act, screen } from '@testing-library/react';
import { renderRoutes } from '../../testUtils';
import { lazyPage } from './lazyPage';

async function open(load: Parameters<typeof lazyPage>[0]) {
    const { router } = renderRoutes([{ path: '/', element: <p>home</p> }, { path: '/pans', lazy: lazyPage(load) }], '/');
    await act(() => router.navigate('/pans?page=2'));
}

it('shows a page once its code has loaded', async () => {
    await open(() => Promise.resolve(() => <p>pans</p>));

    expect(screen.getByText('pans')).toBeInTheDocument();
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
