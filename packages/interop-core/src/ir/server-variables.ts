import { degradation, type Degradation } from '../resource/degradation.js';
import type { InteropServer, InteropServerVariable } from './interop-document.js';
import { isRecord } from './is-record.js';

/** The variables of a server as a document writes them: OpenAPI and AsyncAPI share the shape. */
export function readServerVariables(written: unknown): InteropServer['variables'] {
    return Object.fromEntries(
        Object.entries(isRecord(written) ? written : {}).map(([name, value]) => [
            name,
            variableOf(isRecord(value) ? value : {}),
        ]),
    );
}

/** The key that carries the variables of a server, and no key when there are none. */
export function writtenServerVariables(variables: InteropServer['variables']): {
    variables?: Record<string, InteropServerVariable>;
} {
    return Object.keys(variables).length === 0 ? {} : { variables };
}

/**
 * What to say of an address written with the values its document gives: which they were. Where no
 * environment enters with it, the address is the only place a person finds them again.
 */
export function filledInNotes({ name, url, variables }: InteropServer): Degradation[] {
    const filled = Object.entries(variables)
        .filter(([key, { default: value }]) => value !== '' && url.includes(`{${key}}`))
        .map(([key, { default: value }]) => `${key} = ${value}`);

    return filled.length === 0
        ? []
        : [degradation('serverVariablesFilled', { server: name, values: filled.join(', ') })];
}

function variableOf(written: Record<string, unknown>): InteropServerVariable {
    const { default: value = '', enum: values, description } = written;

    return {
        default: String(value),
        ...(Array.isArray(values) ? { enum: values.map(String) } : {}),
        ...(typeof description === 'string' ? { description } : {}),
    };
}
