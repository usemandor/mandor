import variantModule from '@jitl/quickjs-singlefile-cjs-release-sync';
import {
    newQuickJSWASMModuleFromVariant,
    newVariant,
    type QuickJSWASMModule,
} from 'quickjs-emscripten-core';

import { SCRIPT_LIMITS } from '../limits/script-limits.js';

import { unwrapVariant } from './unwrap-variant.js';

/** What a run takes of the WASM instance: a runtime of its own, made fresh for each run. */
export type WasmModule = Pick<QuickJSWASMModule, 'newRuntime'>;

const PAGE_BYTES = 65_536;

/**
 * The memory the WASM instance of a script lives in. Its `maximum` is the one thing that stops a
 * script that allocates without end: `setMemoryLimit` alone does not (issues 271 and 255 of
 * quickjs-emscripten), and the memory the variant makes for itself has no maximum at all.
 *
 * It is that big from the start because it must not grow: the library reads what
 * `executePendingJobs` answers through a view taken before the call, a growth detaches the view,
 * and the context it then makes up is one nobody disposes, so the runtime aborts on close. The
 * pages a script does not touch take no memory.
 */
function newWasmMemory(memoryBytes: number): WebAssembly.Memory {
    const pages = memoryBytes / PAGE_BYTES;

    return new WebAssembly.Memory({ initial: pages, maximum: pages });
}

/** The WASM instance of QuickJS, in a memory of its own with a maximum. It lives as long as its worker. */
export function newWasmModule(
    memoryBytes: number = SCRIPT_LIMITS.memoryBytes,
): Promise<QuickJSWASMModule> {
    const variant = newVariant(unwrapVariant(variantModule), {
        wasmMemory: newWasmMemory(memoryBytes),
    });

    return newQuickJSWASMModuleFromVariant(variant);
}
