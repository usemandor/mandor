// Prints the text of the pull request for what HEAD changes in the pictures against a commit.
//
//   node tools/site/shots/write-pr-body.mjs <before-sha> <owner/repository>
import { execFileSync } from 'node:child_process';

import { bodyOf } from './pr-body.mjs';
import { readPages } from './used-by.mjs';

const [before, repository] = process.argv.slice(2);

function git(args) {
    return execFileSync('git', args, { encoding: 'utf8' }).split('\n').filter(Boolean);
}

function pictures(filter) {
    const folders = ['--', 'site/shots', 'site/docs/shots'];

    return git(['diff', '--name-only', `--diff-filter=${filter}`, before, 'HEAD', ...folders]);
}

const [after] = git(['rev-parse', 'HEAD']);
const pages = await readPages('.');

process.stdout.write(
    bodyOf({ added: pictures('A'), after, before, changed: pictures('AM'), pages, repository }),
);
