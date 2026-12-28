import type { useMessages } from '@mandor/i18n';
import type { DocNode } from '@mandor/schema';

import { docsWithin } from './doc-nodes.js';

type Messages = ReturnType<typeof useMessages<'docs'>>;

type Question = { title: string; body: string };

function ofOne(node: DocNode, messages: Messages): Question {
    const name = node.title;

    if (node.kind === 'doc') {
        return { title: messages('deleteTitle'), body: messages('deleteBody', { name }) };
    }

    const count = docsWithin(node).length;

    return {
        title: messages('deleteFolderTitle'),
        body:
            count === 0
                ? messages('deleteEmptyFolderBody', { name })
                : messages('deleteFolderBody', { name, count }),
    };
}

/** What is asked before lines leave the workspace: one is named and says what it holds. */
export function deleteDocQuestion(doomed: readonly DocNode[], messages: Messages): Question {
    const [first] = doomed;

    if (doomed.length === 1 && first !== undefined) {
        return ofOne(first, messages);
    }

    return {
        title: messages('deleteManyTitle'),
        body: messages('deleteManyBody', { count: doomed.length }),
    };
}
