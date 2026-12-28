import { beforeAll, describe, expect, it } from 'vitest';

import { addDynamicValues, HOST_DYNAMIC } from '../../src/engine/dynamic-bridge.js';
import { newWasmModule, type WasmModule } from '../../src/engine/wasm-module.js';

let wasm: WasmModule;

beforeAll(async () => {
    wasm = await newWasmModule();
});

describe('dynamic values for the guest', () => {
    it('gives the built-in variables a text names and no other, new on each call', () => {
        const runtime = wasm.newRuntime();
        const context = runtime.newContext();
        const text = JSON.stringify('{{$uuid}} {{$randomIPV6}} {{$nope}} $randomEmail');

        addDynamicValues(context);

        const answer = context.unwrapResult(
            context.evalCode(`[${HOST_DYNAMIC}(${text}), ${HOST_DYNAMIC}(${text})]`),
        );
        const [first, second] = (context.dump(answer) as string[]).map(
            (json) => JSON.parse(json) as Record<string, string>,
        );

        answer.dispose();
        context.dispose();
        runtime.dispose();

        expect(Object.keys(first ?? {})).toEqual(['$uuid', '$randomIPV6']);
        expect(second?.['$uuid']).not.toBe(first?.['$uuid']);
    });
});
