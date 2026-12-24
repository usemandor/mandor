import type { GraphqlBlock } from '@mandor/schema';

/** Whether neither the query nor the variables hold anything but blanks. */
export function writtenNothing({ query, variables }: GraphqlBlock): boolean {
    return query.trim() === '' && variables.trim() === '';
}
