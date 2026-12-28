import { GitError } from '@mandor/git';

/** What each refusal of git means to the person who ran the import. */
const REFUSALS: Record<GitError['code'], (detail: string) => string> = {
    'git-missing': () => 'git is not on this machine',
    'git-not-a-repo': () => 'the origin keeps no history',
    'git-failed': (detail) => detail.split('\n')[0] ?? detail,
};

/** Why git did not save, in the words the person reads. */
export function refusalOf(error: unknown): string {
    if (error instanceof GitError) {
        return REFUSALS[error.code](error.detail);
    }

    return error instanceof Error ? error.message : String(error);
}
