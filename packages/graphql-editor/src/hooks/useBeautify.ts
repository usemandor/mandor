import { prettyQuery } from '@mandor/graphql';
import type { GraphqlBlock } from '@mandor/schema';
import { fireAndForget } from '@mandor/shell';
import { useLayoutEffect, useRef } from 'react';

import { withGraphqlQuery } from '../lib/with-graphql-query.js';

type Held = { block: GraphqlBlock; onChange: (block: GraphqlBlock) => void };

/**
 * Lays out the query of the operation. The formatter takes a moment to load, so what it answers
 * is written over the query it was asked for and over no other: typed past it, nothing happens.
 */
export function useBeautify(block: Held['block'], onChange: Held['onChange']): () => void {
    const held = useRef<Held>({ block, onChange });

    useLayoutEffect(() => {
        held.current = { block, onChange };
    });

    return () => {
        fireAndForget(layOut(block.query, () => held.current));
    };
}

async function layOut(asked: string, held: () => Held): Promise<void> {
    const pretty = await prettyQuery(asked);
    const { block, onChange } = held();

    if (pretty !== null && pretty !== asked && block.query === asked) {
        onChange(withGraphqlQuery(block, pretty));
    }
}
