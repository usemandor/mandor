import type { CurlFile } from '@mandor/codegen';
import type { CollectionRunStep } from '@mandor/runner';
import type { ChainLog, CurlNotice } from '@mandor/schema';

import { consoleText } from '../report/console-text.js';
import { noticeText, unsavedText } from './curl-notes.js';
import type { Saved } from './save-sent.js';

const LOUD: ReadonlySet<ChainLog['level']> = new Set(['warn', 'error']);

/** What of a step it reads. */
type Warned = Pick<CollectionRunStep, 'logs' | 'secretsWithheld' | 'undefinedVariables'>;

function namesOf(names: readonly string[]): string {
    return names.map((name) => `{{${name}}}`).join(', ');
}

/**
 * What a send has to say beside its answer: what of the curl is not followed, what the send
 * itself warned of, and the names that went as they were written.
 */
export function sendWarnings(step: Warned, notices: readonly CurlNotice[]): string[] {
    const { logs, undefinedVariables = [], secretsWithheld = [] } = step;
    const undefinedOnes =
        undefinedVariables.length === 0
            ? []
            : [`Nothing defines ${namesOf(undefinedVariables)}: left as written.`];
    const withheld =
        secretsWithheld.length === 0
            ? []
            : [`The secrets ${namesOf(secretsWithheld)} have no value here: left as written.`];

    return [
        ...notices.map(noticeText),
        ...logs.filter((log) => LOUD.has(log.level)).map(consoleText),
        ...undefinedOnes,
        ...withheld,
    ];
}

/** What the command asked for beside the send, and how it ended. */
type Asked = {
    out: string | null;
    /** The file of `-o`. */
    output: string | null;
    /** The files the command names. */
    named: readonly CurlFile[];
    saved: Saved | null;
};

/** What did not happen: an `-o` that lost to `--out`, and the files a saved request lacks. */
export function unmetWarnings({ out, output, named, saved }: Asked): string[] {
    const clash =
        out === null || output === null
            ? []
            : ['--out and -o name two files: the answer is written to --out.'];
    const unsaved = saved === null || 'error' in saved ? [] : named.map(unsavedText);

    return [...clash, ...unsaved];
}
