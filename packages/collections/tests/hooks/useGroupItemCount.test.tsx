import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { collectionStore } from '../../src/collection-store.js';
import { useGroupItemCount } from '../../src/hooks/useGroupItemCount.js';

afterEach(() => {
    cleanup();
    collectionStore.getState().reset();
});

describe('how many items hang from a group (useGroupItemCount)', () => {
    it('counts them at any depth, and none for a path that is not there', () => {
        collectionStore.setState({
            nodes: [
                {
                    kind: 'collection',
                    name: 'Pedidos',
                    path: 'pedidos',
                    children: [
                        {
                            kind: 'folder',
                            name: 'Altas',
                            path: 'pedidos/altas',
                            children: [
                                {
                                    kind: 'item',
                                    itemKind: 'request',
                                    name: 'Crear',
                                    path: 'pedidos/altas/crear',
                                    tags: [],
                                },
                            ],
                        },
                        {
                            kind: 'item',
                            itemKind: 'request',
                            name: 'Ver',
                            path: 'pedidos/ver',
                            tags: [],
                        },
                    ],
                },
            ],
        });

        expect(renderHook(() => useGroupItemCount('pedidos')).result.current).toBe(2);
        expect(renderHook(() => useGroupItemCount('pedidos/altas')).result.current).toBe(1);
        expect(renderHook(() => useGroupItemCount('otra')).result.current).toBe(0);
    });
});
