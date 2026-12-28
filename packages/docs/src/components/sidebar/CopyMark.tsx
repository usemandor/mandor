import { useMessages } from '@mandor/i18n';
import type { DocNode } from '@mandor/schema';
import { StatusDot } from '@mandor/ui';

import { isCopy } from '../../lib/doc-nodes.js';

type CopyMarkProps = { node: DocNode };

/** Says on the row of a file that repeats the name of another why it does not open. */
export function CopyMark({ node }: CopyMarkProps) {
    const messages = useMessages('docs');

    if (!isCopy(node)) {
        return null;
    }

    return <StatusDot label={messages('copyMark')} state="warning" />;
}
