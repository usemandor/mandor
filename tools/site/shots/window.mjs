import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';

import { launchElectron } from '../../workspace/launch-electron.mjs';
import { STEADY_VALUES, steadyText } from './steady.mjs';
import { holdStill } from './still.mjs';

const { _electron: electron } = createRequire(import.meta.url)('@playwright/test');

/** Chromium drawing the same pixels twice, and secrets that need no keyring of the system. */
const FLAGS = [
    '--disable-gpu',
    '--force-color-profile=srgb',
    '--force-device-scale-factor=1',
    '--font-render-hinting=none',
    '--disable-lcd-text',
    '--password-store=basic',
];

/** The budget of one step of a scene, wide for a container with two processors. */
const STEP_MS = 30_000;

/** Keeps what the window wrote to its console, told at the end instead of failing a test. */
function collector(warnings) {
    return { soft: (written) => ({ toEqual: () => warnings.push(...written) }) };
}

/**
 * The window of the size of a picture, whatever the screen holds: the emulation also gives the
 * sharpness, so one window draws every width of a picture of the site.
 */
export async function resizeTo(session, [width, height], deviceScaleFactor = 1) {
    await session.send('Emulation.setDeviceMetricsOverride', {
        deviceScaleFactor,
        height,
        mobile: false,
        width,
    });
}

/**
 * The script that holds the window still, as text: the rule that rewrites volatile texts travels
 * inside it, since a function cannot be handed to the page as a value.
 */
function stillScript({ language, values }) {
    const options = {
        preferences: { 'appearance.language': language, 'appearance.themeMode': 'system' },
        values: { ...STEADY_VALUES, ...values },
    };

    return `(${String(holdStill)})(${JSON.stringify(options)}, ${String(steadyText)});`;
}

/** Opens the built app of a scene over its sandbox, still and in the language of the picture. */
export async function openWindow({ appName, language, sandbox, size, values }) {
    const warnings = [];
    const extra = process.env.SHOTS_PRELOAD;
    const keyring = ['-r', resolve('tools', 'site', 'shots', 'keyring.cjs')];
    const preload = extra === undefined ? keyring : [...keyring, '-r', extra];
    const app = await launchElectron(
        { electron, expect: collector(warnings) },
        {
            args: [
                ...preload,
                resolve('apps', appName),
                `--user-data-dir=${join(sandbox.userDataDir)}`,
                ...FLAGS,
            ],
            env: { ...process.env, MANDOR_DEFAULT_REPO_ROOT: sandbox.originsRoot },
        },
    );

    try {
        const page = await app.firstWindow();
        const session = await page.context().newCDPSession(page);

        page.setDefaultTimeout(STEP_MS);
        await resizeTo(session, size);
        await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
        await page.addInitScript({
            content: stillScript({ language, values }),
        });
        await page.reload();

        return { app, page, session, warnings };
    } catch (error) {
        await app.close();
        throw error;
    }
}
