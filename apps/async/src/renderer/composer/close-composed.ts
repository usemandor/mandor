import { askBeforeLosing, fireAndForget } from '@mandor/shell';

import type { ComposedKind } from './composed-kind.js';
import { COMPOSERS } from './composers.js';

/**
 * Takes off a connection what it has mounted. With something to lose it asks first; with nothing
 * it goes in the same turn as the press.
 */
export function closeComposed(kind: ComposedKind, connectionId: string): void {
    const composer = COMPOSERS[kind];
    const ask = composer.ask(connectionId);

    if (ask === null) {
        composer.clear(connectionId);

        return;
    }

    fireAndForget(
        askBeforeLosing(ask).then((goes) => {
            if (goes) {
                composer.clear(connectionId);
            }
        }),
    );
}
