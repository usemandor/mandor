import { useMessages } from '@mandor/i18n';

/** Why nothing of an answer was set against the schema: a body not whole, not read, or failed on. */
type Unchecked = {
    incomplete?: boolean | undefined;
    unread?: boolean | undefined;
    unapplied?: boolean | undefined;
    /** What is said of the models of the schema that could not be judged by. */
    model?: string | undefined;
};

/** What a Schema view says when no rule found broken means nothing; nothing when all was checked. */
export function useUncheckedNote({
    incomplete,
    model,
    unread,
    unapplied,
}: Unchecked): string | undefined {
    const labels = useMessages('requests');

    if (incomplete) {
        return labels('responseIncompleteUnchecked');
    }

    if (unread) {
        return labels('exampleBodyUnchecked');
    }

    return model ?? (unapplied ? labels('exampleSchemaUnapplied') : undefined);
}
