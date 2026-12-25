import { afterEach, describe, expect, it, vi } from 'vitest';

import { openStandIn } from '../../src/import/open-stand-in.js';

const electron = vi.hoisted(() => ({ app: { isPackaged: false } }));

vi.mock('electron', () => electron);

afterEach(() => {
    vi.unstubAllEnvs();
    electron.app.isPackaged = false;
});

describe('the folder the open dialog answers with when nobody is there to pick one', () => {
    it('is the one the run that stands in for the user names', () => {
        vi.stubEnv('MANDOR_OPEN_DIR', '/tmp/run/documents');

        expect(openStandIn()).toBe('/tmp/run/documents');
    });

    /** A shell that exports the name with no value has not named a folder. */
    it('is none while the run names nothing', () => {
        vi.stubEnv('MANDOR_OPEN_DIR', '');

        expect(openStandIn()).toBeNull();
    });

    /** Whoever sets it outside the app would choose what gets read. */
    it('is none in an installed app, whatever the environment says', () => {
        vi.stubEnv('MANDOR_OPEN_DIR', '/tmp/run/documents');
        electron.app.isPackaged = true;

        expect(openStandIn()).toBeNull();
    });
});
