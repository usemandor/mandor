import { vi } from 'vitest';

/** What the start of an app is brought up against: it records the order and keeps the undos. */
export function startHostDoubles() {
    const calls: string[] = [];
    const listeners = new Map<string, () => void>();
    const logger = { log: vi.fn() };
    const undo = { window: vi.fn(), handlers: vi.fn(), renderer: vi.fn(), scripts: vi.fn() };
    const created = { window: { id: 'window' }, dispose: undo.window };
    const zoom = {
        load: vi.fn(() => Promise.resolve()),
        factor: vi.fn(() => 1.2),
        step: vi.fn(),
        bind: vi.fn(() => vi.fn()),
    };
    const app = {
        commandLine: {},
        getLocale: vi.fn(() => 'es-PE'),
        getPath: vi.fn(() => '/data'),
        getPreferredSystemLanguages: vi.fn(() => ['es-PE']),
        on: vi.fn((name: string, listener: () => void) => {
            listeners.set(name, listener);
        }),
        quit: vi.fn(),
        requestSingleInstanceLock: vi.fn(() => true),
        whenReady: vi.fn(() => {
            calls.push('ready');

            return Promise.resolve();
        }),
    };

    return { calls, listeners, logger, undo, created, zoom, app };
}
