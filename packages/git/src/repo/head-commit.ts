import { run } from '../git/run.js';

/** The commit the current branch is on, or null while it has none. */
export async function headCommit(root: string): Promise<string | null> {
    try {
        return await run(['rev-parse', '--verify', 'HEAD'], root);
    } catch {
        return null;
    }
}
