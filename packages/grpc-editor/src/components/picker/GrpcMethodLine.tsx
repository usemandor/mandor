import { useMessages } from '@mandor/i18n';
import type { GrpcMethodView } from '@mandor/ipc';
import { MenuItem } from '@mandor/ui';
import { use } from 'react';

import { GrpcElsewhere } from '../../lib/grpc-pick.js';

type GrpcMethodLineProps = {
    chosen: boolean;
    method: GrpcMethodView;
    onPick: (method: GrpcMethodView) => void;
};

const KIND_WORDS = {
    bidi: 'kindBidi',
    client: 'kindClient',
    server: 'kindServer',
    unary: 'kindUnary',
} as const satisfies Record<GrpcMethodView['kind'], string>;

/** One method with its kind; one this app does not send says where it is sent. */
export function GrpcMethodLine({ chosen, method, onPick }: GrpcMethodLineProps) {
    const labels = useMessages('grpc');
    const elsewhere = use(GrpcElsewhere);
    const kind = labels(KIND_WORDS[method.kind]);
    const words = elsewhere.has(method.kind) ? [kind, labels('opensInRealtime')] : [kind];

    return (
        <MenuItem
            checked={chosen}
            onSelect={() => {
                onPick(method);
            }}
        >
            <span className="min-w-0 flex-1 truncate">{method.name}</span>
            <span className="shrink-0 ps-2 text-xs font-normal text-text-secondary">
                {words.join(' · ')}
            </span>
        </MenuItem>
    );
}
