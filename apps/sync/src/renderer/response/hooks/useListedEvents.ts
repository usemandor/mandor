import { use, useLayoutEffect } from 'react';

import { EventChoiceContext } from '../lib/event-choice.js';
import { EventSourceContext } from '../lib/event-source.js';

/**
 * Says whose events are on screen for as long as they are: the open one is drawn only along with
 * them. A search that leaves none of them is still a look at the same events.
 */
export function useListedEvents(): void {
    const { setListed } = use(EventChoiceContext);
    const source = use(EventSourceContext);

    useLayoutEffect(() => {
        setListed(source);

        return () => {
            setListed(null);
        };
    }, [setListed, source]);
}
