import { GitError } from '@mandor/git';
import { describe, expect, it } from 'vitest';

import { refusalOf } from '../../../src/repos/refusal-of.js';

describe('why git did not save, in words', () => {
    it('says what each refusal means, without the output of git', () => {
        expect(refusalOf(new GitError('git-missing', 'spawn git ENOENT'))).toBe(
            'git is not on this machine',
        );
        expect(refusalOf(new GitError('git-not-a-repo', 'fatal: C:/work'))).toBe(
            'the origin keeps no history',
        );
    });

    it('keeps the first line of what git said when it failed', () => {
        const error = new GitError('git-failed', "fatal: Unable to create 'index.lock'\nhint: x");

        expect(refusalOf(error)).toBe("fatal: Unable to create 'index.lock'");
    });

    it('takes whatever else was thrown as it says itself', () => {
        expect(refusalOf(new Error('disk full'))).toBe('disk full');
        expect(refusalOf('no')).toBe('no');
    });
});
