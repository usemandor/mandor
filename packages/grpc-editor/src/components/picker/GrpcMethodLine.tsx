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

/** One method with its kind, or where it is sent when this app does not send its kind. */
export function GrpcMethodLine({ chosen, method, onPick }: GrpcMethodLineProps) {
    const labels = useMessages('grpc');
    const elsewhere = use(GrpcElsewhere);
    const word = elsewhere.has(method.kind) ? 'opensInRealtime' : KIND_WORDS[method.kind];

    return (
        <MenuItem
            checked={chosen}
            onSelect={() => {
                onPick(method);
            }}
        >
            <span className="min-w-0 flex-1 truncate">{method.name}</span>
            <span className="shrink-0 ps-2 text-xs font-normal text-text-secondary">
                {labels(word)}
            </span>
        </MenuItem>
    );
}
