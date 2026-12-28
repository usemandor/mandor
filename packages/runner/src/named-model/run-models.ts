import type { SendableItem } from '@mandor/schema';
import type { NamedSchemas } from '@mandor/validate';

import { calledModels, callsAModel } from './called-models.js';

type Run = { place: { root: string }; workspaceId: string };

const READ = new WeakMap<Run, Promise<NamedSchemas>>();

/** The schemas an answer and the body that left are judged by. */
function schemasOf(item: SendableItem): (string | undefined)[] {
    const sent = 'bodySchema' in item ? item.bodySchema : undefined;

    return [sent, ...item.examples.map((example) => example.schema)];
}

/**
 * The models a request of a run is judged by, when it calls one. They are read once for the whole
 * run: every request of it is judged by the same.
 */
export async function modelsOfRun(run: Run, item: SendableItem): Promise<NamedSchemas | undefined> {
    const texts = schemasOf(item);

    if (!callsAModel(texts)) {
        return undefined;
    }

    const read = READ.get(run) ?? calledModels(run.place.root, run.workspaceId, texts);

    READ.set(run, read);

    return read;
}
