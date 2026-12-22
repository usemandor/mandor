import { describe, expect, it } from 'vitest';

import { initialEnvSlice, type EnvSlice } from '../src/env.slice.js';
import {
    droppedScriptVariables,
    readScriptVariables,
    scriptValueAt,
    shownScriptVariables,
    withoutScriptVariable,
} from '../src/lib/script-variables.js';

const A = { name: 'a', preview: '1' };
const B = { name: 'b', preview: '2' };

function stateOf(scriptVariables: EnvSlice['scriptVariables']): EnvSlice {
    return { ...initialEnvSlice(), scriptVariables };
}

describe('what scripts set, by workspace and environment', () => {
    it('replaces the list of one environment and leaves the others where they were', () => {
        const all = { pagos: { prod: [A], dev: [A] }, otro: { prod: [A] } };

        expect(
            shownScriptVariables(stateOf(all), { workspaceId: 'pagos', environmentId: 'prod' }, [
                B,
            ]),
        ).toEqual({
            pagos: { prod: [B], dev: [A] },
            otro: { prod: [A] },
        });
    });

    it('opens the workspace the first time a script sets something in it', () => {
        expect(
            shownScriptVariables(stateOf({}), { workspaceId: 'pagos', environmentId: null }, [B]),
        ).toEqual({ pagos: { '': [B] } });
    });

    it('forgets one workspace whole and nothing of the others', () => {
        const all = { pagos: { prod: [A] }, otro: { prod: [B] } };

        expect(droppedScriptVariables(all, 'pagos')).toEqual({ otro: { prod: [B] } });
        expect(droppedScriptVariables(all, 'nadie')).toEqual(all);
    });

    it('takes what main answered for the whole workspace, and nothing it no longer holds', () => {
        const all = { pagos: { prod: [A], dev: [A] }, otro: { prod: [A] } };

        expect(readScriptVariables(all, all, 'pagos', { prod: [B] })).toEqual({
            pagos: { prod: [B] },
            otro: { prod: [A] },
        });
        expect(readScriptVariables({}, {}, 'pagos', {})).toEqual({ pagos: {} });
    });

    it('keeps what a send told while the answer was on its way', () => {
        const asked = { pagos: { prod: [A], dev: [A] } };
        const now = { pagos: { ...asked.pagos, prod: [B] } };

        expect(readScriptVariables(now, asked, 'pagos', { prod: [A], dev: [A, B] })).toEqual({
            pagos: { prod: [B], dev: [A, B] },
        });
    });

    it('lets go of one name in one place, and reads the rest where it was', () => {
        const all = { pagos: { prod: [A, B], '': [A] } };
        const prod = { workspaceId: 'pagos', environmentId: 'prod' };
        const none = { workspaceId: 'pagos', environmentId: null };
        const left = withoutScriptVariable(all, prod, 'a');

        expect(left).toEqual({ pagos: { prod: [B], '': [A] } });
        expect(scriptValueAt(left, prod, 'a')).toBeUndefined();
        expect(scriptValueAt(left, prod, 'b')).toBe('2');
        expect(scriptValueAt(left, none, 'a')).toBe('1');
        expect(scriptValueAt({}, none, 'a')).toBeUndefined();
    });
});
