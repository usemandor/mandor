import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { dependencyRoots, noticesText, readCopied, readEntry } from './third-party.mjs';

/** Electron, which every installer of an app carries beside what its bundles hold. */
function electronOf(appDir) {
    return [dirname(createRequire(join(appDir, 'package.json')).resolve('electron/package.json'))];
}

/**
 * The builds that write notices, each with the parts that note what they bundle, what it carries
 * besides, the folder the notices go to and the files of the repo that go beside them. An app is
 * an installer, which puts the license of Mandor beside the notices itself; a node program ships
 * as a package, so the notices go where the package ships and the license with them.
 */
const BUILDS = {
    electron: {
        targets: ['main', 'preload', 'renderer'],
        carried: electronOf,
        dir: 'out/licenses',
        beside: [],
    },
    node: { targets: ['cli'], carried: () => [], dir: 'dist', beside: ['LICENSE'] },
};

function buildOf(kind) {
    const build = BUILDS[kind];

    if (build === undefined) {
        throw new Error(`"${kind}" is no build with notices: it is electron or node.`);
    }

    return build;
}

function record(dir, target) {
    const path = join(dir, `bundled-${target}.json`);

    if (!existsSync(path)) {
        throw new Error(
            `The ${target} build left no record of what it bundled: build the app first.`,
        );
    }

    return JSON.parse(readFileSync(path, 'utf8'));
}

/**
 * Writes `THIRD-PARTY-NOTICES.txt` for an app just built: the packages its bundles hold, the ones
 * those of the repo it bundles ask for, the ones it loads from `node_modules`, what its build
 * carries besides and what those of the repo copied from others. Returns how many packages it
 * lists.
 *
 * @param {string} appDir the folder of the app, two below the root of the repo
 * @param {string} kind `electron` or `node`
 */
export function writeNotices(appDir, kind) {
    const build = buildOf(kind);
    const records = build.targets.map((target) => record(join(appDir, 'out', 'licenses'), target));
    const workspaces = [...new Set(records.flatMap((each) => each.workspaces))];
    const roots = new Set(
        [
            ...records.flatMap((each) => each.packages),
            ...dependencyRoots([appDir, ...workspaces]),
            ...build.carried(appDir),
        ].map((root) => root.replaceAll('\\', '/')),
    );
    const dir = join(appDir, build.dir);
    const copied = workspaces.map(readCopied).filter((entry) => entry !== undefined);

    mkdirSync(dir, { recursive: true });
    writeFileSync(
        join(dir, 'THIRD-PARTY-NOTICES.txt'),
        noticesText([...[...roots].map(readEntry), ...copied], kind),
        'utf8',
    );

    for (const file of build.beside) {
        copyFileSync(join(appDir, '..', '..', file), join(dir, file));
    }

    return roots.size;
}

// An app builds with no argument, a node program names its build: `write-notices.mjs node`.
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
    const count = writeNotices(process.cwd(), process.argv[2] ?? 'electron');

    console.log(`Third-party notices: ${String(count)} packages.`);
}
