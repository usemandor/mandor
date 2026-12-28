import { failure, type Err, type ErrorCode } from '@mandor/ipc';
import type { ScriptError } from '@mandor/schema';

/** The code a chain fails with for each way it can end; any other end is a script that failed. */
type CodesOfEnd = Readonly<Partial<Record<string, ErrorCode>>>;

/**
 * The script that ended a chain, named in the failure as far as it is known. An end that names
 * no script, such as a cancel that came between two scripts, is the message alone. Each caller
 * hands the codes of its own ends: a cancel of a send and of an open are not the same failure.
 */
export function chainFailure(error: ScriptError, codes: CodesOfEnd): Err {
    const holder = `${error.level ?? ''} ${error.name ?? ''}`.trim();
    const line = error.line === undefined ? '' : `line ${String(error.line)}`;
    const where = [holder, line].filter((part) => part !== '').join(', ');
    const message = where === '' ? error.message : `${where}: ${error.message}`;

    return failure(codes[error.errorName] ?? 'script-failed', message);
}
