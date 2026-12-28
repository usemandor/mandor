import type { useMessages } from '@mandor/i18n';
import type { ModelNode } from '@mandor/schema';

import { modelsWithin } from './model-nodes.js';

type Messages = ReturnType<typeof useMessages<'models'>>;

type Question = { title: string; body: string };

function ofOne(node: ModelNode, messages: Messages): Question {
    const name = node.title;

    if (node.kind === 'model') {
        return { title: messages('deleteTitle'), body: messages('deleteBody', { name }) };
    }

    const count = modelsWithin(node).length;

    return {
        title: messages('deleteFolderTitle'),
        body:
            count === 0
                ? messages('deleteEmptyFolderBody', { name })
                : messages('deleteFolderBody', { name, count }),
    };
}

function ofMany(count: number, messages: Messages): Question {
    return { title: messages('deleteManyTitle'), body: messages('deleteManyBody', { count }) };
}

/**
 * What is asked before lines leave the workspace, saying in how many places outside them their
 * models are used; those places are not touched.
 */
export function deleteModelQuestion(
    doomed: readonly ModelNode[],
    used: number,
    messages: Messages,
): Question {
    const [first] = doomed;
    const one = doomed.length === 1 && first !== undefined;
    const question = one ? ofOne(first, messages) : ofMany(doomed.length, messages);

    if (used === 0) {
        return question;
    }

    return { ...question, body: `${question.body} ${messages('deleteUsed', { count: used })}` };
}
