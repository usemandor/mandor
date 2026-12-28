import { writtenSchemaWarnings } from '@mandor/runner';
import { childPath, isModelName, modelFileName } from '@mandor/schema';
import {
    createModel,
    deleteModel,
    modelLevelFile,
    modelPlaces,
    repoRelative,
} from '@mandor/store-fs';
import { z } from 'zod';

import { modelNames } from '../named-model/model-names.js';
import { lineFolderOf } from './line-folder-of.js';
import type { McpContext } from './mcp-context.js';
import { modelAnswer } from './model-lookup.js';
import { laidOut } from './schema-layout.js';
import { findWorkspace } from './served-workspace.js';
import { withSimilarModels } from './similar-models.js';
import { MODEL_LINES } from './tree-lines.js';
import { writtenInRepo } from './written-in-repo.js';

export const FOLDER_OF_MODELS = z
    .string()
    .optional()
    .describe('The folder of models, by the id list_models or create_folder gives. Absent: top.');

export type CreateModelsAsk = {
    workspace: string;
    folder?: string | undefined;
    models: {
        name: string;
        schema: string;
        description?: string | undefined;
        folder?: string | undefined;
    }[];
};

type Planned = { name: string; schema: string; description?: string | undefined; folder: string };

/** Why a name of a new model is refused; nothing for one that can be taken. */
function refusedName(name: string, taken: ReadonlySet<string>): string | undefined {
    if (!isModelName(name)) {
        return `"${name}" is no name of a model: letters, digits, ".", "_" and "-", never a dot first.`;
    }

    return taken.has(name.toLowerCase()) ? `A model is already named "${name}".` : undefined;
}

/** Every name is checked before the first model is written: a batch is made whole or not at all. */
function assertFreeNames(names: readonly string[], there: readonly string[]): void {
    const taken = new Set(there.map((name) => name.toLowerCase()));
    const refused = names.flatMap((name) => {
        const why = refusedName(name, taken);

        taken.add(name.toLowerCase());

        return why === undefined ? [] : [why];
    });

    if (refused.length > 0) {
        throw new Error(`Nothing was created. ${refused.join(' ')}`);
    }
}

/** Each model with the path of its folder, every folder asked for found once. */
async function plannedModels(
    context: McpContext,
    found: Awaited<ReturnType<typeof findWorkspace>>,
    { folder: shared, models }: CreateModelsAsk,
): Promise<Planned[]> {
    const top = found.workspace.id;
    const asked = models.map(({ folder }) => folder ?? shared ?? top);
    const paths = new Map<string, string>();

    for (const id of new Set(asked)) {
        paths.set(id, await lineFolderOf(context, MODEL_LINES, found, id));
    }

    return models.map((model, index) => ({
        ...model,
        schema: laidOut(model.schema),
        folder: paths.get(asked[index] ?? top) ?? '',
    }));
}

/** Writes them in the order sent; one that fails takes away those written before it. */
async function writeAll(root: string, workspaceId: string, planned: readonly Planned[]) {
    const made: Planned[] = [];

    try {
        for (const model of planned) {
            await createModel(root, workspaceId, model);
            made.push(model);
        }
    } catch (error) {
        for (const { name, folder } of made) {
            await deleteModel(root, workspaceId, name, folder);
        }

        throw error;
    }
}

function pathsOf(root: string, workspaceId: string, planned: readonly Planned[]): string[] {
    const files = planned.map(({ folder, name }) => childPath(folder, modelFileName(name)));
    const folders = [...new Set(planned.map(({ folder }) => folder))];

    return [
        ...modelPlaces(root, workspaceId, ...files),
        ...folders.map((folder) => repoRelative(root, modelLevelFile(root, workspaceId, folder))),
    ];
}

/** How the history tells a batch: by its first name and how many came with it. */
function toldAs([first, ...rest]: readonly Planned[]): string {
    const name = first?.name ?? '';

    return rest.length === 0 ? name : `${name} and ${String(rest.length)} more`;
}

/** Makes several models in one commit, and says what is wrong with their schemas. */
export async function createdModels(context: McpContext, ask: CreateModelsAsk): Promise<object> {
    const found = await findWorkspace(context, ask.workspace);
    const { root } = found.repo;
    const workspaceId = found.workspace.id;
    const planned = await plannedModels(context, found, ask);

    const written = await writtenInRepo({
        repo: found.repo,
        ended: context.ended,
        paths: pathsOf(root, workspaceId, planned),
        change: () => ({ kind: 'create-model', name: toldAs(planned) }),
        work: async () => {
            assertFreeNames(
                planned.map(({ name }) => name),
                await modelNames(root, workspaceId),
            );
            await writeAll(root, workspaceId, planned);

            const created = [];

            for (const { name } of planned) {
                created.push(await modelAnswer(root, workspaceId, name));
            }

            return { created };
        },
    });

    const schemas = planned.map(({ name, schema }) => ({ at: `/${name}/schema`, text: schema }));
    const place = { root, workspaceId };
    const warnings = await writtenSchemaWarnings(place, schemas);

    return { ...written, ...(await withSimilarModels(warnings, place)) };
}
