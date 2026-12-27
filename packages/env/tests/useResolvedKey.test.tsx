import type { Environment, Variable } from '@mandor/schema';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { envStore } from '../src/env-store.js';
import { useResolvedKey } from '../src/hooks/useResolvedKey.js';

function variable(name: string, value: string, secret = false): Variable {
    return { name, value, secret, enabled: true };
}

function environment(...variables: Variable[]): Environment {
    return { id: 'prod', name: 'Prod', variables };
}

function keyOf(held: Environment, template: string) {
    return renderHook(() => useResolvedKey(held, 'payments', null, template));
}

describe('useResolvedKey', () => {
    it('says what a template resolves to, a name nobody defined as written', () => {
        const held = environment(variable('host', 'one.test'));
        const { result } = keyOf(held, '{{host}}/{{gone}}');

        expect(result.current).toBe('one.test/{{gone}}');
    });

    it('keeps the name of a secret and changes when a secret is written', async () => {
        const held = environment(variable('token', '', true));
        const { result } = keyOf(held, '{{token}}');
        const before = result.current;

        await act(() => envStore.getState().setGlobals([variable('other', 'hunter2', true)]));

        expect(before).toBe('{{token}}#0');
        expect(result.current).toBe('{{token}}#1');
    });

    it('stays the same when a secret is written and the template names none', async () => {
        const { result } = keyOf(environment(), 'one.test');

        await act(() => envStore.getState().setGlobals([variable('token', 'hunter2', true)]));

        expect(result.current).toBe('one.test');
    });
});
