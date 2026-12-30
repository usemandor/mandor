import { useMessages } from '@mandor/i18n';
import type { SchemaIssue } from '@mandor/validate';

/** Why nothing of an answer was set against the schema: a body not whole, not read, or failed on. */
type Unchecked = {
    incomplete?: boolean | undefined;
    unread?: boolean | undefined;
    unapplied?: boolean | undefined;
};

type Labels = ReturnType<typeof useMessages<'requests'>>;

function noteOf({ incomplete, unapplied, unread }: Unchecked, labels: Labels): string | undefined {
    if (incomplete) {
        return labels('responseIncompleteUnchecked');
    }

    if (unread) {
        return labels('exampleBodyUnchecked');
    }

    return unapplied ? labels('exampleSchemaUnapplied') : undefined;
}

/**
 * A body no rule was set against, as the one problem of the whole body the dock lists: no rule
 * found broken means nothing then. Nothing when all was checked.
 */
export function useUncheckedBody(unchecked: Unchecked): SchemaIssue[] {
    const message = noteOf(unchecked, useMessages('requests'));

    return message === undefined
        ? []
        : [{ keyword: 'body', message, params: {}, path: '', schemaPath: '' }];
}
