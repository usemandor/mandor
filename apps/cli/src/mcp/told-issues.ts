import type { z } from 'zod';

type Issue = z.core.$ZodIssue;

/** Whether an issue says the value is not the kind of thing a branch takes at all. */
function isOfOtherKind({ code, path }: Issue): boolean {
    return path.length === 0 && (code === 'invalid_type' || code === 'invalid_value');
}

/** What the branches of a union take, when what was sent is like none of them. */
function kindsOf(branches: readonly Issue[][]): string {
    const kinds = branches
        .flat()
        .filter(isOfOtherKind)
        .flatMap((issue) => [
            ...('expected' in issue ? [String(issue.expected)] : []),
            ...('values' in issue ? issue.values.map(String) : []),
        ]);

    return [...new Set(kinds)].join(' or ');
}

function told(issue: Issue): Issue[] {
    // A union with words of its own, or one told apart by a key, already says what is wrong.
    if (issue.code !== 'invalid_union' || issue.message !== 'Invalid input') {
        return [issue];
    }

    const [closest] = issue.errors
        .filter((branch) => !branch.some(isOfOtherKind))
        .toSorted((one, other) => one.length - other.length);

    if (closest !== undefined) {
        return issuesTold(closest).map((each) => ({
            ...each,
            path: [...issue.path, ...each.path],
        }));
    }

    const kinds = kindsOf(issue.errors);

    return [kinds === '' ? issue : { ...issue, message: `Invalid input: expected ${kinds}` }];
}

/**
 * The issues of a refusal, those of a union replaced by those of the shape what was sent is most
 * like: an object is answered about its fields, a list about its items.
 */
export function issuesTold(issues: readonly Issue[]): Issue[] {
    return issues.flatMap(told);
}
