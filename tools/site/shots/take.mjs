/* global document, requestAnimationFrame */
import { rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { keep } from './keep.mjs';
import { outputsOf } from './outputs.mjs';
import { makeSandbox } from './sandbox.mjs';
import { openWindow, resizeTo } from './window.mjs';
import { wordsIn } from './words.mjs';

/** Where the pointer waits while a picture is taken: over nothing that answers to it. */
const RESTING_POINTER = [2, 2];

/** Lets the window draw what a change of theme or size asked for. */
function drawn(page) {
    return page.evaluate(async () => {
        await document.fonts.ready;
        await new Promise((done) => {
            requestAnimationFrame(() => requestAnimationFrame(done));
        });
    });
}

/**
 * The picture as Chromium draws it, at the sharpness asked: the screenshot of the test runner
 * does not know of an emulated one. `frame` cuts a piece of the window, in its own pixels.
 */
async function capture(session, frame) {
    const clip = frame === undefined ? {} : { clip: { ...frame, scale: 1 } };
    const { data } = await session.send('Page.captureScreenshot', { format: 'png', ...clip });

    return Buffer.from(data, 'base64');
}

/** The pointer of a picture: resting, or on what the scene shows under it. */
async function point(page, scene) {
    await page.mouse.move(...RESTING_POINTER);
    await scene.pointer?.({ page });
}

async function shoot(window, { scene, say, out, output }) {
    const { page, session } = window;

    await page.emulateMedia({ colorScheme: output.theme, reducedMotion: 'reduce' });
    await resizeTo(session, scene.size, output.scale);
    await point(page, scene);
    await drawn(page);
    // timing-policy: the editor repaints its theme after the media query answers, with no sign.
    await page.waitForTimeout(400);
    const frame = await scene.frame?.({ page, say });
    const shot = await capture(session, frame);

    return keep(page, { file: output.file, out, shot });
}

/** Runs the steps of a scene and draws its files; a step that fails leaves the window seen. */
async function drawFiles(window, { scene, say, sandbox, out, outputs }) {
    const { app, page, session } = window;

    try {
        await scene.steps({ app, page, sandbox, say });
        const results = [];

        for (const output of outputs) {
            results.push(await shoot(window, { output, out, say, scene }));
        }

        return results;
    } catch (error) {
        const seen = await capture(session);

        await writeFile(join(out, 'failed', `${scene.name}-${outputs[0].language}.png`), seen);
        throw error;
    }
}

/** Draws every file of a scene in one language, from a window of its own. */
async function takeLanguage(scene, { language, outputs, out }) {
    const sandbox = await makeSandbox(scene);
    const say = wordsIn(language);
    const asked = { appName: scene.app, language, sandbox, size: scene.size, values: scene.values };

    try {
        const window = await openWindow(asked);

        try {
            const results = await drawFiles(window, { out, outputs, sandbox, say, scene });

            return { results, warnings: window.warnings };
        } finally {
            await window.app.close();
        }
    } finally {
        await sandbox.remove().catch(() => rm(sandbox.root, { force: true, recursive: true }));
    }
}

/** Draws a scene: one window per language, each drawing both themes and every width. */
export async function take(scene, { out }) {
    const outputs = outputsOf(scene);
    const languages = [...new Set(outputs.map((output) => output.language))];
    const results = [];
    const warnings = [];

    for (const language of languages) {
        const taken = await takeLanguage(scene, {
            language,
            out,
            outputs: outputs.filter((output) => output.language === language),
        });

        results.push(...taken.results);
        warnings.push(...taken.warnings);
    }

    return { results, warnings };
}
