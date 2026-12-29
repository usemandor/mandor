import { writtenSchemaWarnings } from '@mandor/runner';
import { childPath, isModelName, modelFileName } from '@mandor/schema';
import {
    componentFile,
    componentRenamePlaces,
    deleteComponent,
    folderOfComponent,
    modelLevelFile,
    modelPlaces,
    readModelSchemas,
    renameComponent,
    repoRelative,
    unchangedText,
    writeModel,
} from '@mandor/store-fs';

import { modelNames } from '../named-model/model-names.js';
import { asRead } from './as-read.js';
import { brokenByModel } from './broken-by-model.js';
import type { McpContext } from './mcp-context.js';
import { assertModelThere, modelAnswer } from './model-lookup.js';
import { listedUses, toldUses, usedBy } from './model-uses-told.js';
import { laidOut } from './schema-layout.js';
import { findWorkspace } from './served-workspace.js';
import { withSimilarNames } from './similar-names.js';
import { committedWrite, inRepoTurns } from './written-in-repo.js';

type Target = {
    workspace: string;
    name: string;
    expectedHash: string;
    allUses?: boolean | undefined;
};

export type ModelUpdateAsk = Target & {
    newName?: string | undefined;
    schema?: string | undefined;
    description?: string | undefined;
};

function modelNamed(name: string) {
    return { kind: 'model' as const, name };
}

/** The pathspecs of the file of a model and of the order of its level. */
function pathsOf(root: string, workspaceId: string, name: string): string[] {
    const folder = folderOfComponent(root, workspaceId, modelNamed(name));

    return [
        ...modelPlaces(root, workspaceId, childPath(folder, modelFileName(name))),
        repoRelative(root, modelLevelFile(root, workspaceId, folder)),
    ];
}

/** Refuses a new name before anything is written: one no model can take, or another's. */
async function assertFreeName(root: string, workspaceId: string, from: string, to: string) {
    if (!isModelName(to)) {
        throw new Error(
            `"${to}" is no name of a model: letters, digits, ".", "_" and "-", never a dot first.`,
        );
    }

    const others = (await modelNames(root, workspaceId)).filter((name) => name !== from);

    if (others.some((name) => name.toLowerCase() === to.toLowerCase())) {
        throw new Error(`A model is already named "${to}".`);
    }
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
        ...(await modelAnswer(root, workspaceId, newName)),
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
        await assertModelThere(found, name);
        await assertFreeName(root, workspaceId, name, newName);

        const paths = renames
            ? await componentRenamePlaces(root, workspaceId, modelNamed(name), newName)
            : pathsOf(root, workspaceId, name);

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

/** Deletes a model, used or not, and says where it was called from. */
export async function deletedModel(context: McpContext, ask: Target): Promise<object> {
    const found = await findWorkspace(context, ask.workspace);
    const { root } = found.repo;
    const workspaceId = found.workspace.id;
    const { name, expectedHash } = ask;

    return inRepoTurns(context.ended, [root], async () => {
        await assertModelThere(found, name);

        const folder = folderOfComponent(root, workspaceId, modelNamed(name));

        return committedWrite({
            repo: found.repo,
            paths: pathsOf(root, workspaceId, name),
            change: () => ({ kind: 'delete-model', name }),
            work: async () => {
                await asRead(name, () =>
                    unchangedText(componentFile(root, workspaceId, modelNamed(name)), expectedHash),
                );

                const uses = await usedBy(root, workspaceId, name);

                await deleteComponent(root, workspaceId, modelNamed(name), folder);

                return { deleted: name, ...listedUses('usedBy', uses, ask.allUses) };
            },
        });
    });
}
