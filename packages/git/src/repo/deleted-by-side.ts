import { run, runText } from '../git/run.js';
import { pathsOf } from './paths-of.js';

/** The files `range` deleted among those `pathspecs` match; a rename is a deletion too. */
async function deletedIn(
    root: string,
    range: string,
    pathspecs: readonly string[],
): Promise<string[]> {
    const args = ['diff', '--no-renames', '--diff-filter=D', '--name-only', '-z', range];

    return pathsOf(await run([...args, '--', ...pathspecs], root));
}

/**
 * The files one side of the open merge deleted and the other still has, among those `pathspecs`
 * match, each with the text the side that has it holds.
 */
export async function deletedBySide(
    root: string,
    pathspecs: readonly string[],
): Promise<Map<string, string>> {
    // `a...b` is what `b` did since the two parted.
    const ours = await deletedIn(root, 'MERGE_HEAD...HEAD', pathspecs);
    const theirs = await deletedIn(root, 'HEAD...MERGE_HEAD', pathspecs);
    const held = [
        ...ours.filter((path) => !theirs.includes(path)).map((path) => ['MERGE_HEAD', path]),
        ...theirs.filter((path) => !ours.includes(path)).map((path) => ['HEAD', path]),
    ];
    const texts = new Map<string, string>();

    for (const [side = '', path = ''] of held) {
        texts.set(path, await runText(['show', `${side}:${path}`], root));
    }

    return texts;
}
