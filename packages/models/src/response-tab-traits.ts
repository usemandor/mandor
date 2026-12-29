import { MODELS_SECTION_ID } from './components/sidebar/ModelsSection.js';
import { responseNamed } from './lib/model-nodes.js';
import { responseNameOf } from './lib/response-resource.js';
import { releaseModelText, subscribeModelTitles } from './model-tab-kinds.js';
import { modelsStore } from './models-store.js';

/** The title of a response tab is its name; nothing until the list lands. */
function title(resource: string): string | null {
    return modelsStore.getState().listed ? responseNameOf(resource) : null;
}

/** Whether the list holds the response of the resource. */
function present(resource: string): boolean {
    return responseNamed(modelsStore.getState().nodes, responseNameOf(resource)) !== undefined;
}

/** Everything a tab kind of shared responses declares of them; its drawing is of the app. */
export const responseTabTraits = {
    present,
    release: releaseModelText,
    section: MODELS_SECTION_ID,
    subscribeTitles: subscribeModelTitles,
    title,
};
