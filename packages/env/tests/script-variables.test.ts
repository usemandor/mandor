import { describe, expect, it } from 'vitest';

import { initialEnvSlice, type EnvSlice } from '../src/env.slice.js';
import { droppedScriptVariables, shownScriptVariables } from '../src/lib/script-variables.js';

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
});
