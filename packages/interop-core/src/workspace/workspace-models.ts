import { namedRefsIn } from '@mandor/validate';

import type { InteropDocument, InteropModel } from '../ir/interop-document.js';
import { schemaTextsIn, writtenRefsIn } from './schema-texts.js';
import type { WorkspaceData, WorkspaceModel } from './workspace-data.js';

/** What of the workspace writes schemas down that call models. */
function holders({ collections, connections }: WorkspaceData) {
    return { collections, connections };
}

/** The models those texts call, straight or through other models, in the order they are kept. */
function reachedBy(models: readonly WorkspaceModel[], texts: string[]): WorkspaceModel[] {
    const byName = new Map(models.map((model) => [model.name, model]));
    const reached = new Set<WorkspaceModel>();

    // A list walked while it grows: what a model calls is followed after it.
    for (const text of texts) {
        const called = namedRefsIn(text).flatMap((name) => byName.get(name) ?? []);

        for (const model of called.filter((each) => !reached.has(each))) {
            reached.add(model);
            texts.push(model.schema);
        }
    }

    return models.filter((model) => reached.has(model));
}

/** The models the schemas of what is held call, by name: the texts, and what is kept as objects. */
export function modelsCalledBy(held: unknown): string[] {
    return [...schemaTextsIn(held).flatMap(namedRefsIn), ...writtenRefsIn(held)];
}

/** Every schema of the workspace that may call a model: the texts, and what is kept as objects. */
function calls(data: WorkspaceData): string[] {
    const held = holders(data);
    const written = writtenRefsIn(held).map((reference) => JSON.stringify({ $ref: reference }));

    return [...schemaTextsIn(held), ...written];
}

/** A delivery of part of the workspace takes the models that part calls, and no other. */
export function withReachedModels(data: WorkspaceData): WorkspaceData {
    const { models } = data;

    return models === undefined ? data : { ...data, models: reachedBy(models, calls(data)) };
}

function asDocumented({ name, schema, description }: WorkspaceModel): InteropModel {
    return { name, schema, ...(description === undefined ? {} : { description }) };
}

/** The models a format with a place for them writes under their names; their folders stay here. */
export function documentModelsOf({ models = [] }: WorkspaceData): Pick<InteropDocument, 'models'> {
    return models.length === 0 ? {} : { models: models.map(asDocumented) };
}
