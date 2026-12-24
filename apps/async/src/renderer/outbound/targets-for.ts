import { type ComposedKind, composedKindOf } from '../composer/composed-kind.js';
import type { OutboundTarget } from './outbound-port.js';
import { outboundPort } from './outbound-registry.js';

/** The connections of the workspace that can send this, the live ones first. */
export function targetsFor(kind: ComposedKind): OutboundTarget[] {
    return (outboundPort()?.targets() ?? []).filter(
        (target) => composedKindOf(target.transport) === kind,
    );
}
