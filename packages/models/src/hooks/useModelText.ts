import { useFailureToast, useTab } from '@mandor/shell';
import { useStore } from 'zustand';

import { scheduleModelWrite } from '../lib/pending-model-write.js';
import { modelsStore } from '../models-store.js';
import type { ModelText } from '../models.slice.js';

type Typing = {
    text: ModelText | undefined;
    /** Writes what changed, behind the typing; the tab stops being a look. */
    write: (changed: Partial<ModelText>) => void;
};

/** The text of the model of a resource, and how it is typed in. */
export function useModelText(resource: string): Typing {
    const { keep } = useTab();
    const notifyFailure = useFailureToast();
    const text = useStore(modelsStore, (state) => state.texts[resource]);

    return {
        text,
        write: (changed) => {
            if (text === undefined) {
                return;
            }

            keep();
            scheduleModelWrite(resource, { ...text, ...changed }, (code) => {
                notifyFailure(code);
            });
        },
    };
}
