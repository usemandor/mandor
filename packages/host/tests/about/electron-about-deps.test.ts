import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

import { forgetSessionSecrets, rememberSessionSecrets } from '@mandor/runner';
import { REDACTED } from '@mandor/vars';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { electronAboutDeps } from '../../src/about/electron-about-deps.js';
import { storeSecret } from '../../src/origin/secret-store.js';

const openPath = vi.hoisted(() =>
    vi.fn<(path: string) => Promise<string>>(() => Promise.resolve('')),
);

/** What the image library makes of a path: a picture only where the install keeps the icon. */
const createFromPath = vi.hoisted(() =>
    vi.fn((path: string) => ({
        isEmpty: () => path !== 'resources/icon.png',
        resize: (size: { width: number }) => ({
            toDataURL: () => `data:image/png;base64,${String(size.width)}`,
        }),
    })),
);

vi.mock('electron', async () => ({
    app: { getAppPath: () => 'repo/apps/async', getVersion: () => '0.3.0', isPackaged: false },
    nativeImage: { createFromPath },
    safeStorage: (await import('../support/safe-storage-double.js')).safeStorageDouble(),
    shell: { openPath },
}));

let dir = '';
let logFile = '';

/** What the window and the log hand over: the language and the channel the person chose. */
function sources(overrides: Partial<Parameters<typeof electronAboutDeps>[2]> = {}) {
    return {
        holder: { language: () => 'es' },
        logFile,
        logger: { flush: () => Promise.resolve() },
        schedule: { chosen: () => ({ channel: 'beta' as const, mode: 'auto' as const }) },
        userDataDir: dir,
        ...overrides,
    };
}

// Electron puts the version of the system on the process; plain Node has nothing there.
beforeEach(async () => {
    Reflect.set(process, 'getSystemVersion', () => '10.0.26100');
    dir = await mkdtemp(join(tmpdir(), 'mandor-about-'));
    logFile = join(dir, 'mandor.log');
});

afterEach(async () => {
    Reflect.deleteProperty(process, 'getSystemVersion');
    forgetSessionSecrets();
    await rm(dir, { recursive: true, maxRetries: 10, force: true });
});

describe('the About dependencies over the real app', () => {
    it('name the app as the host was told to, with the version and the system under it', () => {
        const about = electronAboutDeps('Mandor Realtime', undefined, sources()).about();

        expect(about).toMatchObject({
            arch: process.arch,
            icon: '',
            name: 'Mandor Realtime',
            node: process.versions.node,
            platform: process.platform,
            system: '10.0.26100',
            version: '0.3.0',
        });
    });

    /** Drawn at 64 pixels, it is carried at 128 so a dense screen does not blur it. */
    it('carry the mark of the app as an image the window draws, when the install has one', () => {
        expect(
            electronAboutDeps('Mandor Realtime', 'resources/icon.png', sources()).about().icon,
        ).toBe('data:image/png;base64,128');
        expect(
            electronAboutDeps('Mandor Realtime', 'resources/missing.png', sources()).about().icon,
        ).toBe('');
    });

    it('show the licence of the repo while the app is developed, and hand back why it failed', async () => {
        openPath.mockResolvedValueOnce('no application');

        await expect(
            electronAboutDeps('Mandor Realtime', undefined, sources()).showLicenses(),
        ).resolves.toBe('no application');
        expect(openPath).toHaveBeenCalledWith(join('repo', 'LICENSE'));
    });
});

describe('the diagnostics over the real app', () => {
    it('put together who the app is, what the window said and the end of the log', async () => {
        await writeFile(logFile, '10:00 info opened\n10:01 warn slow\n', 'utf8');

        const text = await electronAboutDeps('Mandor Request', undefined, sources()).diagnostics();

        expect(text.split('\n')).toEqual([
            'Mandor Request 0.3.0',
            `Electron ${process.versions.electron} · Chromium ${process.versions.chrome} · Node ${process.versions.node}`,
            `Platform ${process.platform} 10.0.26100 ${process.arch}`,
            'Language es · Update channel beta',
            '',
            'Last log lines (2):',
            '10:00 info opened',
            '10:01 warn slow',
        ]);
    });

    /** Without it a report that follows a fault by a second would leave the fault out. */
    it('wait for what was logged a moment ago to reach the file before reading it', async () => {
        const flush = vi.fn(() => writeFile(logFile, '10:00 error the last thing that happened\n'));

        const text = await electronAboutDeps(
            'Mandor Request',
            undefined,
            sources({ logger: { flush } }),
        ).diagnostics();

        expect(flush).toHaveBeenCalledOnce();
        expect(text).toContain('10:00 error the last thing that happened');
    });

    it('say there is no log, and that no channel was chosen yet, when that is all there is', async () => {
        const text = await electronAboutDeps(
            'Mandor Request',
            undefined,
            sources({ schedule: { chosen: () => undefined } }),
        ).diagnostics();

        expect(text).toContain('Update channel not chosen yet');
        expect(text.endsWith('\n\nNo log lines.')).toBe(true);
    });

    it('carry only the last two hundred lines of a log that has more', async () => {
        const lines = Array.from({ length: 250 }, (_, index) => `10:00 info line ${String(index)}`);

        await writeFile(logFile, `${lines.join('\n')}\n`, 'utf8');

        const text = await electronAboutDeps('Mandor Request', undefined, sources()).diagnostics();

        expect(text).toContain('Last log lines (200):');
        expect(text).not.toContain('10:00 info line 49\n');
        expect(text).toContain('10:00 info line 50\n');
        expect(text.endsWith('10:00 info line 249')).toBe(true);
    });

    /**
     * A report is pasted where the person decides: no secret goes with it, of this session or kept
     * by the machine, even one marked after its line was written or never sent in this run.
     */
    it('never carry a secret, of the session or kept by the machine', async () => {
        await writeFile(logFile, '10:00 info sent ?a=late-marked-secret&b=kept-never-sent\n');
        rememberSessionSecrets(['late-marked-secret']);
        await storeSecret(dir, 'environment', 'kept-never-sent');

        const text = await electronAboutDeps('Mandor Request', undefined, sources()).diagnostics();

        expect(text).not.toContain('late-marked-secret');
        expect(text).not.toContain('kept-never-sent');
        expect(text).toContain(`10:00 info sent ?a=${REDACTED}&b=${REDACTED}`);
    });

    /** The name of the person is in every path of their machine, and a report is not theirs alone. */
    it('never carry the folder of the person', async () => {
        await writeFile(logFile, `10:00 info opened ${join(homedir(), 'Documents', 'Mandor')}\n`);

        const text = await electronAboutDeps('Mandor Request', undefined, sources()).diagnostics();

        expect(text).not.toContain(homedir());
        expect(text).toContain('10:00 info opened ~');
    });

    it('never read the mark of the app, which a report does not carry', async () => {
        createFromPath.mockClear();

        await electronAboutDeps('Mandor Request', 'resources/icon.png', sources()).diagnostics();

        expect(createFromPath).not.toHaveBeenCalled();
    });
});
