import { useShellStore } from '@mandor/shell';

import { useViewedOrigin } from '../../hooks/useViewedOrigin.js';
import { originDisplayOf } from '../../lib/origin-display.js';

/** Whose history the page shows: it may be of another origin than the one the window works in. */
export function ChangeOrigin() {
    const { id } = useViewedOrigin();
    const origin = useShellStore((state) => state.origins.find((each) => each.id === id));

    if (origin === undefined) {
        return null;
    }

    const { component: Glyph, host } = originDisplayOf(origin);

    return (
        <p
            className="flex h-header min-w-0 shrink-0 items-center gap-gap-icon-text border-b border-border-subtle px-pad-panel text-sm font-semibold text-text-primary"
            data-part="change-origin"
        >
            <span aria-hidden="true" className="flex shrink-0 items-center" data-host={host}>
                <Glyph />
            </span>
            <span className="min-w-0 truncate">{origin.name}</span>
        </p>
    );
}
