import { afterEach, describe, expect, it, vi } from 'vitest';

import { CHANNELS, type CoreBridge } from '@mandor/ipc';

import { exposeBridge } from '../../src/preload/expose-bridge.js';

const { contextBridge, ipcRenderer, webUtils } = vi.hoisted(() => ({
    contextBridge: { exposeInMainWorld: vi.fn() },
    ipcRenderer: { invoke: vi.fn(), on: vi.fn(), removeListener: vi.fn() },
    webUtils: { getPathForFile: vi.fn(() => '/picked/a.json') },
}));

vi.mock('electron', () => ({ contextBridge, ipcRenderer, webUtils }));

function exposed(): Record<string, unknown> {
    const [[name, bridge]] = contextBridge.exposeInMainWorld.mock.calls as [[string, never]];

    expect(name).toBe('mandor');

    return bridge;
}

describe('the bridge a preload exposes', () => {
    afterEach(() => {
        contextBridge.exposeInMainWorld.mockClear();
    });

    it('is the core as it is when the app adds nothing to it', () => {
        exposeBridge();

        expect(Object.keys(exposed()).sort()).toEqual(
            [
                'app',
                'auth',
                'changes',
                'collections',
                'conflict',
                'notice',
                'update',
                'log',
                'doc',
                'environment',
                'export',
                'globals',
                'grpc',
                'import',
                'limits',
                'menu',
                'model',
                'network',
                'origin',
                'pins',
            ]
                .concat(['repo', 'response', 'savedGraphqlSchemas', 'scripts', 'secret', 'session'])
                .concat(['window', 'workspace'])
                .sort(),
        );
    });

    it('asks electron where a dropped file is, and tells main alone', async () => {
        exposeBridge();

        const bridge = exposed() as { import: CoreBridge['import'] };
        const file = new File(['{}'], 'a.json');

        ipcRenderer.invoke.mockResolvedValue({ ok: true, value: { added: 1 } });
        await bridge.import.add({ door: { scope: 'workspace' }, from: [file] });

        expect(webUtils.getPathForFile).toHaveBeenCalledWith(file);
        expect(ipcRenderer.invoke).toHaveBeenCalledWith(CHANNELS.importAdd, {
            door: { scope: 'workspace' },
            from: [{ path: '/picked/a.json' }],
        });
    });

    it('is what the app makes of the core, with the kit its own areas are built with', () => {
        const extra = { ping: () => 'pong' };

        exposeBridge((core, kit) => ({ ...core, extra, kit }));

        const bridge = exposed();

        expect(bridge).toMatchObject({ extra });
        expect(bridge).toHaveProperty('kit.call');
        expect(bridge).toHaveProperty('kit.subscribe');
        expect(bridge).toHaveProperty('collections');
    });
});
