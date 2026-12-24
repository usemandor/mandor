import { composedKindOf } from '../../../composer/composed-kind.js';
import type { OutboundTarget } from '../../../outbound/outbound-port.js';
import { outboundPort } from '../../../outbound/outbound-registry.js';

/** The connections of the workspace an operation can leave through, the live ones first. */
export function graphqlTargets(): OutboundTarget[] {
    return (outboundPort()?.targets() ?? []).filter(
        (target) => composedKindOf(target.transport) === 'operation',
    );
}
