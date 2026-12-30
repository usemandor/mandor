// Draws the pictures of the site from the built apps and writes only the ones that changed.
//
//   node tools/site/shots/run.mjs [scene...] [--languages en,es] [--jobs 4] [--out <folder>]
//
// Needs `npm run build` first, and a screen: `npm run shots` does both inside the CI image.
import { writeFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';

import { SCENES } from './catalog.mjs';
import { languagesOf } from './outputs.mjs';
import { startServers } from './servers/start.mjs';
import { take } from './take.mjs';

const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
        jobs: { type: 'string', default: '1' },
        languages: { type: 'string', default: '' },
        out: { type: 'string', default: '.local-ci/shots' },
    },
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
const wanted = values.languages.split(',').filter((language) => language !== '');
const waiting = scenes.flatMap((scene) =>
    languagesOf(scene)
        .filter((language) => wanted.length === 0 || wanted.includes(language))
        .map((language) => ({ language, scene })),
);
const out = resolve(values.out);
const report = [];
const failed = [];

/** Draws one scene in one language and tells what it did; one that fails does not stop the others. */
async function draw({ language, scene }) {
    const started = Date.now();
    const name = `${scene.name} (${language})`;

    try {
        const { results, warnings } = await take(scene, { language, out });
        const changed = results.filter((result) => result.changed).length;
        const seconds = Math.round((Date.now() - started) / 1000);

        report.push(...results);
        console.log(
            `${name}: ${String(changed)}/${String(results.length)} changed (${String(seconds)} s)`,
        );
        tell(warnings);
    } catch (error) {
        failed.push(name);
        console.log(`${name}: FAILED ${error.message.split('\n').slice(0, 8).join('\n')}`);
    }
}

function tell(warnings) {
    for (const warning of new Set(warnings)) {
        console.log(`  console: ${warning.slice(0, 300)}`);
    }
}

/** Takes the next picture waiting until there is none: as many of these run as `--jobs` says. */
async function work() {
    for (let next = waiting.shift(); next !== undefined; next = waiting.shift()) {
        await draw(next);
    }
}

await mkdir(`${out}/failed`, { recursive: true });
const servers = await startServers();

try {
    await Promise.all(Array.from({ length: Number(values.jobs) }, work));
} finally {
    await servers.close();
}

await writeFile(`${out}/report.json`, `${JSON.stringify({ failed, pictures: report }, null, 2)}\n`);
console.log(
    `${String(report.filter((result) => result.changed).length)} of ${String(report.length)} pictures changed, ${String(failed.length)} scenes failed`,
);
process.exit(failed.length === 0 ? 0 : 1);
