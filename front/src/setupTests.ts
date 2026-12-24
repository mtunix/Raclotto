import type { MockInstance } from 'vitest';

// Tests see translation keys, and reach the network only through a transport they set or a mock of their own.
vi.mock('react-i18next', () => {
    // One `t` for every render, as the real hook keeps while the language stays; effects depend on it.
    const translation = { t: (key: string) => key };
    return {
        useTranslation: () => translation,
        initReactI18next: { type: '3rdParty', init: () => {} },
    };
});

// A request no test answered rejects instead of reaching the network. Imported late, so a test file's own
// `vi.mock('axios')` still reaches the transport.
beforeEach(async () => {
    const [{ setTransport }, { FakeTransport }] = await Promise.all([
        import('./lib/api/transport'),
        import('./lib/api/fakeTransport'),
    ]);
    setTransport(new FakeTransport());
});

// A console error fails the test; one that expects errors silences them with its own `mockImplementation`.
let consoleErrors: unknown[][] = [];
let consoleError: MockInstance<typeof console.error> | undefined;
beforeEach(() => {
    consoleErrors = [];
    consoleError = vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
        consoleErrors.push(args);
    });
});
afterEach(() => {
    consoleError?.mockRestore();
    if (consoleErrors.length > 0) {
        throw new Error(`Unexpected console.error:\n${consoleErrors.map((args) => args.map(String).join(' ')).join('\n')}`);
    }
});
