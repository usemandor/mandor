import { beforeEach, describe, expect, it, vi } from 'vitest';

import { followTheApp } from '../../src/runtime/follow-the-app.js';

const doubles = vi.hoisted(() => {
    const listeners = new Map<string, () => void>();

    return {
        listeners,
        app: {
            on: vi.fn((name: string, listener: () => void) => {
                listeners.set(name, listener);
            }),
            quit: vi.fn(),
        },
    };
});

vi.mock('electron', () => ({ app: doubles.app }));
// It holds the quit with listeners of its own, which have their test.
vi.mock('../../src/runtime/hold-quit-for-session.js', () => ({ holdQuitForSession: vi.fn() }));

const session = { current: () => null, open: () => Promise.resolve(), close: vi.fn() };

function follow() {
    const deps = {
        logger: { log: vi.fn(), flush: () => Promise.resolve() },
        disposeRenderer: vi.fn(),
        scripts: { close: vi.fn() },
        update: { installOnQuit: vi.fn() },
        imports: { close: vi.fn() },
    };

    followTheApp(session, deps);

    return deps;
}

beforeEach(() => {
    doubles.listeners.clear();
});

describe('what the app does as the system asks', () => {
    it('ends once, on the way out, what lasts the whole run', () => {
        const deps = follow();

        doubles.listeners.get('will-quit')?.();
        doubles.listeners.get('will-quit')?.();

        expect(deps.imports.close).toHaveBeenCalledOnce();
        expect(deps.scripts.close).toHaveBeenCalledOnce();
        expect(deps.disposeRenderer).toHaveBeenCalledOnce();
    });
});
