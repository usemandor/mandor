import type { useMessages } from '@mandor/i18n';
import type { ModelNode } from '@mandor/schema';

import { modelsWithin, responsesWithin, type ComponentKind } from './model-nodes.js';
import { responsesListed } from './response-listing.js';

type Messages = ReturnType<typeof useMessages<'models'>>;

type Question = { title: string; body: string };

/** What a folder holds, by the kinds of it. */
type Held = { name: string; models: number; responses: number };

const LEAF_TITLES: Record<ComponentKind, 'deleteTitle' | 'deleteResponseTitle'> = {
    model: 'deleteTitle',
    response: 'deleteResponseTitle',
};

function emptyFolderBody(name: string, messages: Messages): string {
    const key = responsesListed() ? 'deleteEmptyComponentsBody' : 'deleteEmptyFolderBody';

    return messages(key, { name });
}

function folderBody({ models, name, responses }: Held, messages: Messages): string {
    if (responses === 0) {
        return models === 0
            ? emptyFolderBody(name, messages)
            : messages('deleteFolderBody', { name, count: models });
    }

    if (models === 0) {
        return messages('deleteFolderResponsesBody', { name, count: responses });
    }

    return messages('deleteFolderBothBody', {
        name,
        models: messages('countModels', { count: models }),
        responses: messages('countResponses', { count: responses }),
    });
}

function ofOne(node: ModelNode, messages: Messages): Question {
    const name = node.title;

    if (node.kind !== 'folder') {
        return { title: messages(LEAF_TITLES[node.kind]), body: messages('deleteBody', { name }) };
    }

    const held = {
        name,
        models: modelsWithin(node).length,
        responses: responsesWithin(node).length,
    };

    return { title: messages('deleteFolderTitle'), body: folderBody(held, messages) };
}

function ofMany(count: number, messages: Messages): Question {
    const title = responsesListed() ? 'deleteComponentsTitle' : 'deleteManyTitle';

    return { title: messages(title), body: messages('deleteManyBody', { count }) };
}

/** Only requests call a shared response; a model is also called by other models and docs. */
function usedKey(doomed: readonly ModelNode[]): 'deleteUsed' | 'deleteUsedRequests' {
    const models = doomed.flatMap(modelsWithin).length;
    const responses = doomed.flatMap(responsesWithin).length;

    return models === 0 && responses > 0 ? 'deleteUsedRequests' : 'deleteUsed';
}

/**
 * What is asked before lines leave the workspace, saying in how many places outside them their
 * components are used; those places are not touched.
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

    const said = messages(usedKey(doomed), { count: used });

    return { ...question, body: `${question.body} ${said}` };
}
