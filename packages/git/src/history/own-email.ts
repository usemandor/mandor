import { run } from '../git/run.js';
import { IDENTITY } from '../repo/ensure-identity.js';

/** The email git signs with here: the person's, or the one Mandor signs with when none is set. */
export async function ownEmail(root: string): Promise<string> {
    const set = await run(['config', 'user.email'], root);

    return set === '' ? IDENTITY['user.email'] : set;
}
