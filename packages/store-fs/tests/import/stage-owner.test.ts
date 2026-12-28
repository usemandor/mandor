import { spawnSync } from 'node:child_process';

import { describe, expect, it } from 'vitest';

import { isBeingPut, stageName } from '../../src/import/stage-owner.js';

describe('the name of a stage', () => {
    it('is its own each time and says which process puts it together', () => {
        const name = stageName();

        expect(name).not.toBe(stageName());
        expect(name.startsWith(`${String(process.pid)}-`)).toBe(true);
    });

    it('is being put only while another process than this one is at it and runs', () => {
        const gone = spawnSync(process.execPath, ['-e', '']).pid;

        expect(isBeingPut(`${String(process.ppid)}-a`)).toBe(true);
        expect(isBeingPut(stageName())).toBe(false);
        expect(isBeingPut(`${String(gone)}-a`)).toBe(false);
        expect(isBeingPut('not-a-pid')).toBe(false);
    });
});
