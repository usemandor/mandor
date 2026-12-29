#!/usr/bin/env node
/**
 * Which node tests Windows has to repeat, printed as the file filters of vitest.
 *
 * A package that opens no file, joins no path, starts no process and asks nothing of its platform
 * behaves the same everywhere: Linux answers for it. What does is read off the sources, not off a
 * list, so a package that starts touching the disk runs on Windows the day it does. A package
 * built on one that does is included with it. The apps and the tools of the repository always run.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { workspacePackages } from '../workspace/workspace-packages.mjs';

/** The modules whose answer depends on the system underneath. */
const SYSTEM_MODULES = [
    'child_process',
    'dns',
    'fs',
    'fs/promises',
    'net',
    'os',
    'path',
    'process',
    'url',
    'worker_threads',
    'electron',
    'electron-updater',
    'simple-git',
];

/** An import of one of them, static or not, or a question to the running process. */
const SYSTEM_USE = new RegExp(
    String.raw`(?:\bfrom\s+|\bimport\(\s*)'(?:node:)?(?:${SYSTEM_MODULES.join('|')})'` +
        String.raw`|\bprocess\.(?:arch|cwd|env|execPath|kill|pid|platform)\b`,
    'u',
);

function touchesSystem(sources) {
    return readdirSync(sources, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile() && /\.tsx?$/u.test(entry.name))
        .some((entry) => SYSTEM_USE.test(readFileSync(join(entry.parentPath, entry.name), 'utf8')));
}

/** Adds to `found` every package built on one already in it, until no more join. */
function withDependents(packages, found) {
    const joining = packages.filter(
        (each) => !found.has(each.name) && each.internal.some((name) => found.has(name)),
    );

    if (joining.length === 0) {
        return found;
    }

    return withDependents(packages, new Set([...found, ...joining.map((each) => each.name)]));
}

/**
 * The folders whose node tests run on Windows.
 *
 * @param {string} root the root of the repository
 * @returns {string[]} with a trailing slash, so that one name never catches a longer one
 */
export function windowsTestFolders(root) {
    const packages = workspacePackages(root);
    const direct = packages.filter((each) =>
        touchesSystem(join(root, 'packages', each.dir, 'src')),
    );
    const found = withDependents(packages, new Set(direct.map((each) => each.name)));

    return [
        'apps/',
        'tools/',
        ...packages
            .filter((each) => each.layer !== 'dom' && found.has(each.name))
            .map((each) => `packages/${each.dir}/`),
    ];
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
    process.stdout.write(
        `${windowsTestFolders(join(import.meta.dirname, '..', '..')).join(' ')}\n`,
    );
}
