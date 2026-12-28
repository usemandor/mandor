import { modelNamed } from './lib/model-nodes.js';
import { modelNameOf } from './lib/model-resource.js';
import { takeReadTurn } from './lib/take-read-turn.js';
import { modelsStore } from './models-store.js';

/**
 * The title of a model tab is its name, which the resource already says; nothing until the list
 * lands, so a tab of a model that left is told by its mark and not by a name it lost.
 */
export function modelTabTitle(resource: string): string | null {
    return modelsStore.getState().listed ? modelNameOf(resource) : null;
}

/** Whether the list holds the model of the resource, so a tab on it has something to read. */
export function isModelListed(resource: string): boolean {
    return modelNamed(modelsStore.getState().nodes, modelNameOf(resource)) !== undefined;
}

/** The titles of the model tabs follow the list, landing and renames alike. */
export function subscribeModelTitles(onChange: () => void): () => void {
    return modelsStore.subscribe(onChange);
}

/** The text goes with the last tab on the model, and the next tab reads it again. */
export function releaseModelText(_tabId: string, resource: string): void {
    // A read still on its way would bring the text back for nobody.
    takeReadTurn(resource);
    modelsStore.getState().forgetText(resource);
}
