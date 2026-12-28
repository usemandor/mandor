import { run } from '../git/run.js';
import { FALLBACK_NAME } from './ensure-identity.js';

/** Who last changed a path on one side of an open merge, and when. */
export type SideChange = { author?: string; at: string };

export type MergeSide = 'HEAD' | 'MERGE_HEAD';

const ACROSS: Record<MergeSide, MergeSide> = { HEAD: 'MERGE_HEAD', MERGE_HEAD: 'HEAD' };

/**
 * The last commit of one side alone that touched `path`. The author is left out when it is the
 * name written for a machine that has none, which names nobody. Null when no commit of that side
 * did or the history cannot answer: who and when are shown, nothing depends on them.
 */
export async function sideChange(
    root: string,
    path: string,
    side: MergeSide,
): Promise<SideChange | null> {
    const range = [side, '--not', ACROSS[side]];
    const output = await run(
        ['log', '-1', '--format=%an%x00%aI', ...range, '--', path],
        root,
    ).catch(() => '');
    const [author = '', at = ''] = output.split('\0');

    if (at === '') {
        return null;
    }

    return author === FALLBACK_NAME ? { at } : { author, at };
}
