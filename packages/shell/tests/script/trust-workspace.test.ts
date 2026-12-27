import { failure, success } from '@mandor/ipc';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { bridge } from '../../src/bridge.js';
import { forgetScripts } from '../../src/script/forget-scripts.js';
import { onApprovalsChange, trustWorkspace } from '../../src/script/trust-workspace.js';

const REQUEST = { trusted: true, workspaceId: 'events' };

afterEach(() => {
    vi.restoreAllMocks();
});

describe('trusting a workspace on this machine', () => {
    it('tells whoever listens once main wrote it, and nobody who stopped', async () => {
        const write = vi.spyOn(bridge.scripts, 'writeTrust').mockResolvedValue(success({}));
        const heard = vi.fn();
        const gone = vi.fn();
        const stop = onApprovalsChange(heard);

        onApprovalsChange(gone)();

        await expect(trustWorkspace(REQUEST)).resolves.toMatchObject({ ok: true });
        stop();

        expect(write).toHaveBeenCalledWith(REQUEST);
        expect(heard).toHaveBeenCalledOnce();
        expect(gone).not.toHaveBeenCalled();
    });

    it('tells of the approvals forgotten too, which take the trust with them', async () => {
        const heard = vi.fn();
        const stop = onApprovalsChange(heard);

        await forgetScripts();
        stop();
        await forgetScripts();

        expect(heard).toHaveBeenCalledOnce();
    });

    it('tells nobody when main could not, and hands the refusal back', async () => {
        const heard = vi.fn();
        const stop = onApprovalsChange(heard);

        vi.spyOn(bridge.scripts, 'writeTrust').mockResolvedValue(failure('fs-write', 'disk full'));

        await expect(trustWorkspace(REQUEST)).resolves.toMatchObject({ ok: false });
        stop();

        expect(heard).not.toHaveBeenCalled();
    });
});
