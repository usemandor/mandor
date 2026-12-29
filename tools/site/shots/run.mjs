// Draws the pictures of the site from the built apps and writes only the ones that changed.
//
//   node tools/site/shots/run.mjs [scene...] [--out <folder>]
//
// Needs `npm run build` first, and a screen: `npm run shots` does both inside the CI image.
import { writeFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';

import { SCENES } from './catalog.mjs';
import { startServers } from './servers/start.mjs';
import { take } from './take.mjs';

const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { out: { type: 'string', default: '.local-ci/shots' } },
});
const unknown = positionals.filter((name) => !SCENES.some((scene) => scene.name === name));

if (unknown.length > 0) {
    throw new Error(
        `No such scene: ${unknown.join(', ')}. There are: ${SCENES.map((scene) => scene.name).join(', ')}`,
    );
}

const scenes = SCENES.filter(
    (scene) => positionals.length === 0 || positionals.includes(scene.name),
);
const out = resolve(values.out);
const report = [];
const failed = [];

/** Draws one scene and tells what it did; a scene that fails does not stop the others. */
async function draw(scene) {
    const started = Date.now();

    try {
        const { results, warnings } = await take(scene, { out });
        const changed = results.filter((result) => result.changed).length;
        const seconds = Math.round((Date.now() - started) / 1000);

        report.push(...results);
        console.log(
            `${scene.name}: ${String(changed)}/${String(results.length)} changed (${String(seconds)} s)`,
        );
        tell(warnings);
    } catch (error) {
        failed.push(scene.name);
        console.log(`${scene.name}: FAILED ${error.message.split('\n').slice(0, 8).join('\n')}`);
    }
}

function tell(warnings) {
    for (const warning of new Set(warnings)) {
        console.log(`  console: ${warning.slice(0, 300)}`);
    }
}

await mkdir(`${out}/failed`, { recursive: true });
const servers = await startServers();

try {
    for (const scene of scenes) {
        await draw(scene);
    }
} finally {
    await servers.close();
}

await writeFile(`${out}/report.json`, `${JSON.stringify({ failed, pictures: report }, null, 2)}\n`);
console.log(
    `${String(report.filter((result) => result.changed).length)} of ${String(report.length)} pictures changed, ${String(failed.length)} scenes failed`,
);
process.exit(failed.length === 0 ? 0 : 1);
