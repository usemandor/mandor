import { useMessages } from '@mandor/i18n';
import type { GrpcMethodView } from '@mandor/ipc';
import { MenuItem } from '@mandor/ui';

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

/** The kinds a request of Request does not send: they stay open, which is Realtime's. */
const STAYS_OPEN: ReadonlySet<GrpcMethodView['kind']> = new Set(['bidi', 'client']);

/** One method with its kind; one that stays open says where it does. */
export function GrpcMethodLine({ chosen, method, onPick }: GrpcMethodLineProps) {
    const labels = useMessages('grpc');
    const kind = labels(KIND_WORDS[method.kind]);
    const words = STAYS_OPEN.has(method.kind) ? [kind, labels('opensInRealtime')] : [kind];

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
