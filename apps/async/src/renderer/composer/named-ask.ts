import { itemNameOf } from '@mandor/collections';
import type { TabSaveOutcome, UnsavedAsk } from '@mandor/shell';

/** The question about an edit of an item of the collection: it is named by the item. */
export function namedAsk(
    item: { name: string; resource: string },
    save: () => Promise<TabSaveOutcome>,
): UnsavedAsk {
    return {
        save,
        words: (translate) => ({
            body: translate('shell:unsavedBody'),
            title: translate('shell:unsavedTitle', {
                title: itemNameOf(item.resource, item.name),
            }),
        }),
    };
}
