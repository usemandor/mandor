import { useResponseStatus } from '@mandor/models';
import { useTab } from '@mandor/shell';
import { cn } from '@mandor/ui';

import { exampleTone } from '../../lib/example-tone.js';

/** The code of a shared response, where its tab would wear a glyph. */
export function ResponseStatusCode() {
    const { resource } = useTab();
    const status = useResponseStatus(resource);

    return (
        <span
            className={cn('text-2xs font-semibold tabular-nums', exampleTone(status))}
            data-part="response-status-code"
        >
            {status ?? ''}
        </span>
    );
}
