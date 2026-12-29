import { useMessages } from '@mandor/i18n';

import type { UseLine } from '../lib/model-use-groups.js';
import type { UsePlace } from '../lib/where-of-use.js';

/** A place that calls the model, as the list says it and takes to it. */
export type SaidPlace = { said: string; spot: UsePlace['spot'] };

/** What a place that calls the model is read as, each way of reading it once. */
export function useSaidPlaces({ places }: UseLine): SaidPlace[] {
    const messages = useMessages('models');
    const said = new Map<string, SaidPlace>();

    places.forEach(({ word, name, spot }) => {
        const label = word === undefined ? undefined : messages(word, { name });

        if (label !== undefined && !said.has(label)) {
            said.set(label, { said: label, spot });
        }
    });

    return [...said.values()];
}
