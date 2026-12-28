import { BUILT_IN_NAMES, computeDynamicValues } from '@mandor/vars';
import type { QuickJSContext } from 'quickjs-emscripten-core';

/** The name the guest finds the built-in variables under, before the script runs; the guest then hides it. */
export const HOST_DYNAMIC = 'mandorDynamicValues';

/** The values of the built-in variables a text names, all of one resolution. */
function namedIn(source: string): Record<string, string | undefined> {
    const values: Record<string, string> = computeDynamicValues();
    const named = BUILT_IN_NAMES.filter((name) => source.includes(`{{${name}}}`));

    return Object.fromEntries(named.map((name) => [name, values[name]]));
}

/**
 * Gives the guest `mandorDynamicValues(text)`: the built-in variables that text names, as JSON.
 * They are those a send computes, so `replaceIn` and a request write them the same way.
 */
export function addDynamicValues(context: QuickJSContext): void {
    const values = context.newFunction(HOST_DYNAMIC, (text) =>
        context.newString(JSON.stringify(namedIn(context.getString(text)))),
    );

    context.setProp(context.global, HOST_DYNAMIC, values);
    values.dispose();
}
