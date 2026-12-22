import { failure } from '@mandor/ipc';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { bridge } from '../../src/bridge.js';
import { forgetScripts, onScriptsForgotten } from '../../src/script/forget-scripts.js';

afterEach(() => {
    vi.restoreAllMocks();
});

describe('forgetting the scripts of this machine', () => {
    it('tells whoever listens once main forgot, and nobody who stopped', async () => {
        const heard = vi.fn();
        const gone = vi.fn();
        const stop = onScriptsForgotten(heard);

        onScriptsForgotten(gone)();
        const asked = forgetScripts();

        expect(heard).not.toHaveBeenCalled();
        await expect(asked).resolves.toMatchObject({ ok: true });
        stop();

        expect(heard).toHaveBeenCalledTimes(1);
        expect(gone).not.toHaveBeenCalled();
    });

    it('tells nobody when main could not, and hands the refusal back', async () => {
        const heard = vi.fn();
        const stop = onScriptsForgotten(heard);

        vi.spyOn(bridge.scripts, 'forget').mockResolvedValue(failure('fs-write', 'disk full'));

        await expect(forgetScripts()).resolves.toMatchObject({ ok: false });
        stop();

        expect(heard).not.toHaveBeenCalled();
    });
});
