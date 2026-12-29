import { screen } from '@testing-library/react';
import type * as ReactRouter from 'react-router';
import { renderRoute, renderRoutes } from '../../testUtils';
import ErrorPage, { RaclottoError, ApiNoResponseError } from './ErrorPage';

let mockRouteError: unknown = null;
vi.mock('react-router', async (importOriginal) => ({
    ...await importOriginal<typeof ReactRouter>(),
    useRouteError: () => mockRouteError,
}));

vi.mock('i18next', () => ({
    t: (key: string) => key,
}));

const links = () => Object.fromEntries(screen.getAllByRole('link').map((link) => [link.textContent, link.getAttribute('href')]));

describe('ErrorPage', () => {
    beforeEach(() => {
        mockRouteError = null;
    });

    it('says in plain words that an address does not exist, and leads to the start page', () => {
        mockRouteError = { status: 404, statusText: 'Not Found', internal: true, data: 'Error: No route matches URL "/2/nothing"' };
        renderRoutes([{ path: '/2/nothing', element: <ErrorPage /> }], '/2/nothing');
        expect(screen.getByRole('heading', { name: 'error.page_not_found.title' })).toBeInTheDocument();
        expect(screen.getByText('error.page_not_found.message')).toBeInTheDocument();
        expect(screen.queryByText(/not found|no route/i)).not.toBeInTheDocument();
        expect(links()).toEqual({ 'error.to_start': '/' });
    });

    it('offers after any other error to load the page anew, or the start page', () => {
        mockRouteError = new TypeError('x is not a function');
        renderRoutes([{ path: '/2/history', element: <ErrorPage /> }], '/2/history?page=2');
        expect(links()).toEqual({ 'error.page_not_loaded.reload': '/2/history?page=2', 'error.to_start': '/' });
    });

    it('does not lead from the start page to itself', () => {
        renderRoute(<ErrorPage />);
        expect(links()).toEqual({ 'error.page_not_loaded.reload': '/' });
    });

    it('renders route error when useRouteError returns error', () => {
        mockRouteError = { statusText: 'Bad Gateway', message: 'No answer' };
        renderRoute(<ErrorPage />);
        expect(screen.getByText('error.unexpected.title')).toBeInTheDocument();
        expect(screen.getByText('Bad Gateway')).toBeInTheDocument();
    });

    it('renders props error when provided', () => {
        const error = new RaclottoError('Test Title', 'Test Message');
        renderRoute(<ErrorPage error={error} title="Dummy" message="Dummy" />);
        expect(screen.getByText('Test Title')).toBeInTheDocument();
        expect(screen.getByText('Test Message')).toBeInTheDocument();
    });

    it('renders title and message when provided', () => {
        renderRoute(<ErrorPage title="Test Title" message="Test Message" />);
        expect(screen.getByText('Test Title')).toBeInTheDocument();
        expect(screen.getByText('Test Message')).toBeInTheDocument();
    });

    it('renders unknown error when no error information available', () => {
        renderRoute(<ErrorPage />);
        expect(screen.getByText('error.unknown.title')).toBeInTheDocument();
        expect(screen.getByText('error.unknown.message')).toBeInTheDocument();
    });

    it('prioritizes route error over props error', () => {
        mockRouteError = { statusText: 'Route Error' };
        const propsError = new RaclottoError('Props Title', 'Props Message');
        renderRoute(<ErrorPage error={propsError} />);
        expect(screen.getByText('error.unexpected.title')).toBeInTheDocument();
        expect(screen.queryByText('Props Title')).not.toBeInTheDocument();
    });
});

describe('RaclottoError', () => {
    it('creates error with title and message', () => {
        const error = new RaclottoError('Test Title', 'Test Message');
        expect(error.title).toBe('Test Title');
        expect(error.message).toBe('Test Message');
        expect(error.name).toBe('Raclotto.GenericError');
    });
});

describe('ApiNoResponseError', () => {
    it('creates API no response error', () => {
        const error = new ApiNoResponseError();
        expect(error.name).toBe('Raclotto.ApiNoResponseError');
        expect(error.title).toBe('error.no_response.title');
        expect(error.message).toBe('error.no_response.message');
    });
});
