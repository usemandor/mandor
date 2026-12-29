import { FolderIcon, ModelIcon } from '@mandor/icons';
import type { ModelNode } from '@mandor/schema';
import { use } from 'react';

import { ComponentsContext } from '../../lib/components-context.js';
import type { ResponseLeaf } from '../../lib/model-nodes.js';

const GLYPHS = { model: ModelIcon, folder: FolderIcon } as const;

type RowGlyphProps = { node: ModelNode };

/**
 * What tells a line apart: a shared response by the code it answers, the rest by its icon. Where
 * both are listed the two share one slot, so the names stay in one column.
 */
export function RowGlyph({ node }: RowGlyphProps) {
    const components = use(ComponentsContext);

    if (node.kind === 'response') {
        return <ResponseCode response={node} />;
    }

    const Glyph = GLYPHS[node.kind];

    if (components === null) {
        return <Glyph size="md" />;
    }

    return (
        <span className="flex w-5 shrink-0 items-center justify-center" data-part="row-glyph">
            <Glyph size="md" />
        </span>
    );
}

function ResponseCode({ response }: { response: ResponseLeaf }) {
    const tone = use(ComponentsContext)?.statusTone(response.status);

    return (
        <span
            className={`w-5 shrink-0 text-center text-2xs font-semibold tabular-nums ${tone ?? ''}`}
            data-part="response-code"
        >
            {response.status}
        </span>
    );
}
