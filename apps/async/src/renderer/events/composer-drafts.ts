import { fireAndForget, shellStore } from '@mandor/shell';
import { MESSAGE_PAYLOAD_TYPES, parseMessagePayloadType } from '@mandor/schema';
import { z } from 'zod';

import { followItem } from '../composer/follow-item.js';
import { operationDraftOf } from '../operation-composer/operation-composer-draft.js';
import {
    operationComposerStore,
    type ComposedOperation,
} from '../operation-composer/operation-composer-store.js';
import { composerEventsStore, type ComposerEvent } from './composer-events-store.js';

/**
 * What a draft on the session looks like. It is the composer's own event said plainly, and a
 * file someone edited by hand only loses the one key that fails: a payload type this build does
 * not know is read the way the domain reads it, as JSON until somebody says otherwise.
 */
const draftSchema = z.object({
    dirty: z.boolean(),
    eventName: z.string(),
    eventResource: z.string(),
    payload: z.string(),
    payloadType: z.enum(MESSAGE_PAYLOAD_TYPES).or(z.string().transform(parseMessagePayloadType)),
    schema: z.string(),
    expectAck: z.object({ enabled: z.boolean(), timeoutMs: z.number() }).optional(),
});

/**
 * The composer of a connection is not written down anywhere in the work: the event it holds is
 * a draft, and it dies with the tab. What dies with the app is another thing — a window that is
 * closed and opened again brings every connection tab back with the event it was composing, the
 * way the session brings the tabs themselves. Closing the tab is letting the draft go: the
 * connection reopens with its composer empty, ready for the next event.
 *
 * The drafts travel on the session's `tabState`, keyed by connection id, which is the id of the
 * tab that holds the connection. A connection holds an event, an operation or both, and its draft
 * is the event with the operation beside it. This module is the only writer and the only reader
 * of those keys: it lays the composers down on every change and picks them back up when a
 * session lands.
 */
export function registerComposerDrafts(): () => void {
    let carried: Record<string, unknown> | null = null;

    const lay = (): void => {
        shellStore
            .getState()
            .setTabState(
                draftsOf(
                    composerEventsStore.getState().byConnection,
                    operationComposerStore.getState().byConnection,
                ),
            );
    };

    const layDown = [composerEventsStore.subscribe(lay), operationComposerStore.subscribe(lay)];

    const pickUp = shellStore.subscribe((state) => {
        // A session load replaces the bag whole; the drafts this module laid down come back as
        // the same reference it handed over, and picking them up again would only start a loop.
        if (state.tabState === carried) {
            return;
        }

        carried = state.tabState;

        for (const [connectionId, value] of Object.entries(state.tabState)) {
            restoreEvent(connectionId, value);
            restoreOperation(connectionId, value);
        }
    });

    return () => {
        for (const stop of layDown) {
            stop();
        }

        pickUp();
    };
}

/** Puts back the event of a draft, unless the composer already holds one. */
function restoreEvent(connectionId: string, value: unknown): void {
    const draft = draftSchema.safeParse(value);

    if (draft.success && composerEventsStore.getState().byConnection[connectionId] === undefined) {
        composerEventsStore.getState().restore(connectionId, draft.data);

        // The file may have changed while the window was closed.
        if (!draft.data.dirty) {
            fireAndForget(followItem(draft.data.eventResource));
        }
    }
}

/** Puts back the operation of a draft, unless the composer already holds one. */
function restoreOperation(connectionId: string, value: unknown): void {
    const operation = operationDraftOf(value);

    if (
        operation !== null &&
        operationComposerStore.getState().byConnection[connectionId] === undefined
    ) {
        operationComposerStore.getState().restore(connectionId, operation);

        if (!operation.dirty) {
            fireAndForget(followItem(operation.resource));
        }
    }
}

/** The bag the session carries: one plain draft per connection that is holding something. */
function draftsOf(
    events: Record<string, ComposerEvent | undefined>,
    operations: Record<string, ComposedOperation | undefined>,
): Record<string, unknown> {
    const connectionIds = new Set([...Object.keys(events), ...Object.keys(operations)]);

    return Object.fromEntries(
        [...connectionIds].flatMap((connectionId) => {
            const event = events[connectionId];
            const operation = operations[connectionId];

            return event === undefined && operation === undefined
                ? []
                : [
                      [
                          connectionId,
                          {
                              ...event,
                              ...(operation === undefined ? {} : { operation: { ...operation } }),
                          },
                      ],
                  ];
        }),
    );
}
