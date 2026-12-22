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

function variableOf(written: Record<string, unknown>): InteropServerVariable {
    const { default: value = '', enum: values, description } = written;

    return {
        default: String(value),
        ...(Array.isArray(values) ? { enum: values.map(String) } : {}),
        ...(typeof description === 'string' ? { description } : {}),
    };
}
