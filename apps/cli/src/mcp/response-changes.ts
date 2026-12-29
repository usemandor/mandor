import { writtenWarnings } from '@mandor/runner';
import { answerOf, REQUEST_ITEM_KIND, type ResponseContent } from '@mandor/schema';
import {
    componentFile,
    componentRenamePlaces,
    createResponses,
    readResponseContents,
    renameComponent,
    type ResponseChanges,
    unchangedText,
    writeResponse,
} from '@mandor/store-fs';

import { componentNames } from '../named-model/model-names.js';
import { asRead } from './as-read.js';
import { assertFreeName, componentAnswer, componentPaths } from './component-lookup.js';
import { savedExample } from './example-change.js';
import { ANSWER_FIELDS, type ExampleSent } from './example-inputs.js';
import { lineFolderOf } from './line-folder-of.js';
import type { McpContext } from './mcp-context.js';
import { listedUses, toldUses } from './model-uses-told.js';
import { addedTo, type Calling, placeToCall, underPaths } from './response-callers.js';
import { withSchemasLaidOut } from './schema-layout.js';
import { findWorkspace } from './served-workspace.js';
import { withSimilarNames } from './similar-names.js';
import { MODEL_LINES } from './tree-lines.js';
import { assertApp } from './workspace-app.js';
import { committedWrite, inRepoTurns } from './written-in-repo.js';

/** What a shared response answers, as an agent sends it: the fields of an example's response. */
export type AnswerSent = Omit<ExampleSent, 'name' | 'newName' | 'request' | 'shared'>;

export type ResponseSaveAsk = AnswerSent & {
    workspace: string;
    name: string;
    folder?: string | undefined;
    expectedHash?: string | undefined;
    newName?: string | undefined;
    addTo?: string | undefined;
    allUses?: boolean | undefined;
};

/** A write on its way: the workspace, the request or folder that will call the response. */
type Writing = Calling & {
    context: McpContext;
    ask: ResponseSaveAsk;
    sent: AnswerSent;
};

/** What was sent of the response itself, apart from where it goes and how. */
function answerFieldsOf(ask: ResponseSaveAsk): AnswerSent {
    const fields = Object.keys(ANSWER_FIELDS) as (keyof AnswerSent)[];

    return Object.fromEntries(
        fields.flatMap((field) => (ask[field] === undefined ? [] : [[field, ask[field]]])),
    );
}

function responseNamed(name: string) {
    return { kind: 'response' as const, name };
}

/** What the response says once what was sent is written over what it holds, as an example is. */
function contentOf(
    name: string,
    held: ResponseContent | undefined,
    sent: AnswerSent,
): ResponseContent {
    const examples = held === undefined ? [] : [{ name, ...answerOf(held) }];
    const saved = savedExample(examples, { name, ...withSchemasLaidOut(sent) });
    const example = saved.examples[0] as ResponseContent & { name?: string };
    const content = { ...example };

    delete content.name;

    return content;
}

/** Only the fields that were sent; one taken away leaves the file. */
function changesOf(content: ResponseContent, sent: AnswerSent): ResponseChanges {
    const named = Object.entries(sent).filter(([, value]) => value !== undefined);

    return Object.fromEntries(named.map(([key]) => [key, content[key as keyof ResponseContent]]));
}

async function newResponse(writing: Writing): Promise<object> {
    const { context, found, ask, sent } = writing;
    const { root } = found.repo;
    const workspaceId = found.workspace.id;
    const { name, folder: written } = ask;

    if (ask.expectedHash !== undefined || ask.newName !== undefined) {
        throw new Error(
            `There is no shared response named "${name}": expectedHash and newName change one that is there.`,
        );
    }

    await assertFreeName(root, workspaceId, responseNamed(''), name);

    const folder =
        written === undefined ? '' : await lineFolderOf(context, MODEL_LINES, found, written);
    const component = responseNamed(name);

    return committedWrite({
        repo: found.repo,
        paths: [...componentPaths(root, workspaceId, component, folder), ...underPaths(writing)],
        change: () => ({ kind: 'create-response', name }),
        work: async () => {
            await createResponses(root, workspaceId, [
                { ...contentOf(name, undefined, sent), name, folder },
            ]);

            const added = await addedTo(writing, name);

            return {
                ...(await componentAnswer(root, workspaceId, component, folder)),
                ...added,
            };
        },
    });
}

/** Refuses a change of one that is there without the read it was made from. */
function assertReadFirst({ ask, sent }: Writing): void {
    if (ask.folder !== undefined) {
        throw new Error(`"${ask.name}" is there already: move_node moves it.`);
    }

    const renames = ask.newName !== undefined && ask.newName !== ask.name;
    const changes = renames || Object.values(sent).some((value) => value !== undefined);

    if (changes && ask.expectedHash === undefined) {
        throw new Error('Send expectedHash, the hash get_response answers, to change it.');
    }
}

/** Renames first, so what is sent is written over the file under its new name. */
async function rewritten(writing: Writing): Promise<object> {
    const { found, ask, sent } = writing;
    const { root } = found.repo;
    const workspaceId = found.workspace.id;
    const { name, newName = name, expectedHash } = ask;

    if (expectedHash !== undefined) {
        await asRead(name, () =>
            unchangedText(componentFile(root, workspaceId, responseNamed(name)), expectedHash),
        );
    }

    const renamed =
        newName === name
            ? undefined
            : await renameComponent(root, workspaceId, responseNamed(name), newName);

    if (Object.values(sent).some((value) => value !== undefined)) {
        const held = (await readResponseContents(root, workspaceId)).get(newName);

        await writeResponse(
            root,
            workspaceId,
            newName,
            changesOf(contentOf(newName, held, sent), sent),
        );
    }

    return {
        ...(await componentAnswer(root, workspaceId, responseNamed(newName))),
        ...(renamed === undefined ? {} : { renamed: renamed.renamed }),
        ...listedUses('review', toldUses(workspaceId, renamed?.review ?? []), ask.allUses),
    };
}

async function changedResponse(writing: Writing): Promise<object> {
    const { found, ask } = writing;
    const { root } = found.repo;
    const workspaceId = found.workspace.id;
    const { name, newName = name } = ask;
    const component = responseNamed(name);
    const renames = newName !== name;

    assertReadFirst(writing);
    await assertFreeName(root, workspaceId, component, newName);

    const paths = renames
        ? await componentRenamePlaces(root, workspaceId, component, newName)
        : componentPaths(root, workspaceId, component);

    return committedWrite({
        repo: found.repo,
        paths: [...paths, ...underPaths(writing)],
        change: () => ({ kind: renames ? 'rename-response' : 'update-response', name: newName }),
        work: async () => {
            const answer = await rewritten(writing);

            return { ...answer, ...(await addedTo(writing, newName)) };
        },
    });
}

/** What is wrong with a response that was written; a write that says nothing of it, nothing. */
async function warningsOf(
    { found, ask, sent }: Writing,
    name = ask.newName ?? ask.name,
): Promise<object> {
    if (sent.schema === undefined && sent.body === undefined) {
        return {};
    }

    const place = { root: found.repo.root, workspaceId: found.workspace.id };
    const held = (await readResponseContents(place.root, place.workspaceId)).get(name);
    const item = { kind: REQUEST_ITEM_KIND, body: { examples: [{ ...held, name }] } };

    return withSimilarNames(await writtenWarnings(item, place), place);
}

/**
 * Makes or changes a shared response and, when a place is named, has every request there call it,
 * all in one commit. A workspace of Realtime keeps none.
 */
export async function savedResponse(context: McpContext, ask: ResponseSaveAsk): Promise<object> {
    const { workspace, name, addTo } = ask;
    const sent = answerFieldsOf(ask);
    const found = await findWorkspace(context, workspace);

    assertApp(found, 'request');

    const under = addTo === undefined ? undefined : await placeToCall(context, found, addTo);
    const writing: Writing = { context, found, under, ask, sent };

    return inRepoTurns(context.ended, [found.repo.root], async () => {
        const names = await componentNames(found.repo.root, found.workspace.id, 'response');
        const written = names.includes(name)
            ? await changedResponse(writing)
            : await newResponse(writing);

        return { ...written, ...(await warningsOf(writing)) };
    });
}
