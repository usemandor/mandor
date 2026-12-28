import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { useSaidPlaces } from '../src/hooks/useSaidPlaces.js';
import type { UseLine } from '../src/lib/model-use-groups.js';
import { whereOfUse } from '../src/lib/where-of-use.js';
import { AppProviders } from './support/app-providers.js';

afterEach(cleanup);

describe('the places of a line of uses', () => {
    it('says each way of reading them once, keeping the first', () => {
        const line: UseLine = {
            key: 'pedido',
            mark: undefined,
            name: 'pedido',
            places: ['/bodySchema', '/body', '/headers/X-Order/schema'].map(whereOfUse),
            target: { kind: 'model', name: 'Order' },
        };
        const { result } = renderHook(() => useSaidPlaces(line), { wrapper: AppProviders });

        expect(result.current.map((place) => place.spot?.part)).toEqual(['schema', 'headers']);
    });
});
