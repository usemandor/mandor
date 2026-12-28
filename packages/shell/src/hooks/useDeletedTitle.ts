import { useMessages } from '@mandor/i18n';
import { useCallback } from 'react';

/** What a notice calls a deletion: the one thing by its name, several by how many. */
export function useDeletedTitle(): (names: readonly string[]) => string {
    const messages = useMessages('shell');

    return useCallback(
        (names: readonly string[]): string => {
            const [name] = names;

            if (names.length === 1 && name !== undefined) {
                return messages('deletedOne', { name });
            }

            return messages('deletedMany', { count: names.length });
        },
        [messages],
    );
}
