import { writtenSchemaWarnings } from '@mandor/runner';
import {
    componentFile,
    componentRenamePlaces,
    readModelSchemas,
    renameComponent,
    unchangedText,
    writeModel,
} from '@mandor/store-fs';

import { asRead } from './as-read.js';
import { brokenByModel } from './broken-by-model.js';
import type { McpContext } from './mcp-context.js';
import {
    assertFreeName,
    assertThere,
    componentAnswer,
    componentPaths,
} from './component-lookup.js';
import type { ComponentTarget } from './component-delete.js';
import { listedUses, toldUses } from './model-uses-told.js';
import { laidOut } from './schema-layout.js';
import { findWorkspace } from './served-workspace.js';
import { withSimilarNames } from './similar-names.js';
import { committedWrite, inRepoTurns } from './written-in-repo.js';

export type ModelUpdateAsk = ComponentTarget & {
    newName?: string | undefined;
    schema?: string | undefined;
    description?: string | undefined;
};

function modelNamed(name: string) {
    return { kind: 'model' as const, name };
}

/** Renames first, so what is sent is written over the file under its new name. */
async function changed(root: string, workspaceId: string, ask: ModelUpdateAsk): Promise<object> {
    const { name, newName = name, schema, description } = ask;
    const renamed =
        newName === name
            ? undefined
            : await renameComponent(root, workspaceId, modelNamed(name), newName);
    const changes = {
        ...(schema === undefined ? {} : { schema: laidOut(schema) }),
        ...(description === undefined ? {} : { description }),
    };

    if (Object.keys(changes).length > 0) {
        await writeModel(root, workspaceId, newName, changes);
    }

    const review = toldUses(workspaceId, renamed?.review ?? []);

    return {
        ...(await componentAnswer(root, workspaceId, modelNamed(newName))),
        ...(renamed === undefined ? {} : { renamed: renamed.renamed }),
        ...listedUses('review', review, ask.allUses),
    };
}

/** What is wrong with a schema that was sent; a write that sends none says nothing. */
async function warningsOf(
    root: string,
    workspaceId: string,
    { name, newName, schema }: ModelUpdateAsk,
) {
    const place = { root, workspaceId };
    const written =
        schema === undefined ? [] : [{ name: newName ?? name, schema: laidOut(schema) }];

    return withSimilarNames(await writtenSchemaWarnings(place, written), place);
}

/** The change, and with a new schema the examples it breaks. */
async function changedAndJudged(root: string, workspaceId: string, ask: ModelUpdateAsk) {
    const { name, newName = name, schema, allUses } = ask;

    if (schema === undefined) {
        return changed(root, workspaceId, ask);
    }

    const before = await readModelSchemas(root, workspaceId);
    const answer = await changed(root, workspaceId, ask);
    const broken = await brokenByModel({ root, workspaceId, from: name, to: newName }, before);

    return { ...answer, ...listedUses('brokenExamples', broken, allUses) };
}

/**
 * Changes what is sent of a model; a new name is written in every schema that calls it, in the
 * same commit. The files it takes are asked for in the turn of the repo, before the rename.
 */
export async function updatedModel(context: McpContext, ask: ModelUpdateAsk): Promise<object> {
    const found = await findWorkspace(context, ask.workspace);
    const { root } = found.repo;
    const workspaceId = found.workspace.id;
    const { name, newName = name, expectedHash } = ask;
    const renames = newName !== name;

    const written = await inRepoTurns(context.ended, [root], async () => {
        await assertThere(found, modelNamed(name));
        await assertFreeName(root, workspaceId, modelNamed(name), newName);

        const paths = renames
            ? await componentRenamePlaces(root, workspaceId, modelNamed(name), newName)
            : componentPaths(root, workspaceId, modelNamed(name));

        return committedWrite({
            repo: found.repo,
            paths,
            change: () => ({ kind: renames ? 'rename-model' : 'update-model', name: newName }),
            work: async () => {
                await asRead(name, () =>
                    unchangedText(componentFile(root, workspaceId, modelNamed(name)), expectedHash),
                );

                return changedAndJudged(root, workspaceId, ask);
            },
        });
    });

    return { ...written, ...(await warningsOf(root, workspaceId, ask)) };
}
