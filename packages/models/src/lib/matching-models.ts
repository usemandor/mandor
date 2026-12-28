import type { ModelPlace } from './model-index.js';

/** The models whose name or folder has what is written, in the order they are listed. */
export function matchingModels(
    models: ReadonlyMap<string, ModelPlace>,
    query: string,
): ModelPlace[] {
    const wanted = query.trim().toLowerCase();

    return [...models.values()].filter(({ name, folder }) =>
        `${name} ${folder ?? ''}`.toLowerCase().includes(wanted),
    );
}
