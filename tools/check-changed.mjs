import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const CHECKABLE = /\.(?:ts|tsx|css|mjs)$/;

/** A rename or a copy is followed by one more entry: the name the file had. */
const WITH_OLD_NAME = /^.?[RC]/;

/**
 * The paths git reports as changed. `-z` writes each one whole, spaces and all, and every file of
 * a new folder is asked for: git would otherwise answer the folder alone.
 */
function reportedPaths(root) {
    const entries = execFileSync(
        'git',
        ['status', '--porcelain=v1', '-z', '--untracked-files=all'],
        { cwd: root, encoding: 'utf8' },
    ).split('\0');
    const paths = [];

    for (let at = 0; at < entries.length - 1; at += 1) {
        paths.push(entries[at].slice(3));
        at += WITH_OLD_NAME.test(entries[at]) ? 1 : 0;
    }

    return paths;
}

/** What the working tree of `root` has changed, for a check nobody named files to. */
export function changedFiles(root) {
    return reportedPaths(root).filter(
        (path) => CHECKABLE.test(path) && existsSync(join(root, path)),
    );
}
