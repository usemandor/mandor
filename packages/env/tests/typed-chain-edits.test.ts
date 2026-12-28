import type { FolderChainLevel, FolderChainSettings } from '@mandor/schema';
import { beforeEach, describe, expect, it } from 'vitest';

import { envStore } from '../src/env-store.js';
import { chainKey } from '../src/lib/chain-key.js';
import { forgetTyped, showTyped, withTyped } from '../src/lib/typed-chain-edits.js';

const KEY = chainKey('events', 'pedidos');
const OTHER = chainKey('events', 'pagos');
const BEARER = { type: 'bearer', token: 'uno' } as const;
const TENANT = { enabled: true, key: 'X-Tenant', value: 'acme' };

function chainOf(settings: FolderChainSettings): FolderChainLevel[] {
    return [
        { level: 'folder', place: { kind: 'folder', path: 'pedidos' }, name: 'Pedidos', settings },
        { level: 'workspace', place: { kind: 'workspace' }, name: 'Events', settings: {} },
    ];
}

beforeEach(() => {
    envStore.getState().reset();
    envStore.setState({ folderChains: { [KEY]: chainOf({ description: 'Altas' }) } });
});

describe('what is typed in a group and is not on file yet', () => {
    it('shows on the level of the group and leaves the ones above alone', () => {
        showTyped(KEY, { headers: [TENANT] });

        expect(envStore.getState().folderChains[KEY]).toEqual(
            chainOf({ description: 'Altas', headers: [TENANT] }),
        );
    });

    it('gathers the fields typed one after the other', () => {
        showTyped(KEY, { headers: [TENANT] });
        showTyped(KEY, { auth: BEARER });

        expect(envStore.getState().typedChains[KEY]).toEqual({ auth: BEARER, headers: [TENANT] });
    });

    it('waits for a chain nobody read yet', () => {
        showTyped(OTHER, { auth: BEARER });

        const { folderChains, typedChains } = envStore.getState();

        expect(folderChains[OTHER]).toBeUndefined();
        expect(withTyped(chainOf({}), 'events', { [KEY]: typedChains[OTHER] ?? {} })).toEqual(
            chainOf({ auth: BEARER }),
        );
    });

    it('takes a field typed as nothing off the level', () => {
        expect(
            withTyped(chainOf({ auth: BEARER, scripts: {} }), 'events', {
                [KEY]: { auth: null, scripts: null },
            }),
        ).toEqual(chainOf({}));
    });

    it('says nothing over a chain with no levels, or with nothing typed', () => {
        const chain = chainOf({ auth: BEARER });

        expect(withTyped([], 'events', { [KEY]: { auth: BEARER } })).toEqual([]);
        expect(withTyped(chain, 'events', {})).toBe(chain);
        // The same folder path in another workspace is another folder.
        expect(withTyped(chain, 'other', { [KEY]: { auth: BEARER } })).toBe(chain);
    });

    /** A request under the folder reads it from further up: it sees the edit at once too. */
    it('shows on that level in the chain of every folder under it', () => {
        const under = chainKey('events', 'pedidos/altas');
        const [group, workspace] = chainOf({});
        const altas: FolderChainLevel = {
            level: 'folder',
            place: { kind: 'folder', path: 'pedidos/altas' },
            name: 'Altas',
            settings: {},
        };

        envStore.setState({ folderChains: { [under]: [altas, ...chainOf({})] } });
        showTyped(KEY, { auth: BEARER });

        expect(envStore.getState().folderChains[under]).toEqual([
            altas,
            { ...group, settings: { auth: BEARER } },
            workspace,
        ]);
    });

    it('lets go of a field that landed, and holds one typed over since', () => {
        const first = [TENANT];
        const second = [{ ...TENANT, value: 'otra' }];

        showTyped(KEY, { auth: BEARER, headers: first });
        showTyped(KEY, { headers: second });
        forgetTyped(KEY, { auth: BEARER, headers: first });

        expect(envStore.getState().typedChains).toEqual({ [KEY]: { headers: second } });

        forgetTyped(KEY, { headers: second });

        expect(envStore.getState().typedChains).toEqual({});
    });
});
