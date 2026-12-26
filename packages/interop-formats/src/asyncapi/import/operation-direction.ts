import type { OperationInterface } from '@asyncapi/parser';
import type { InteropDirection } from '@mandor/interop-core';

/**
 * The document speaks from the application it describes; the collection speaks from Mandor. What the
 * described application sends is what Mandor receives, and the other way round. Each version has its
 * own words for it — an application sends what 2.x calls `subscribe`, the word for whoever listens to
 * it, and 3.x calls `send` — so the parser is asked what the operation does and never how it is called.
 */
export function operationDirection(
    operation: Pick<OperationInterface, 'isSend'>,
): InteropDirection {
    return operation.isSend() ? 'incoming' : 'outgoing';
}
