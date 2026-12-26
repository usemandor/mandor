import { variableSchema, type Variable } from '@mandor/schema';

const variablesSchema = variableSchema.array();

/** The variables of an environment as its fields carry them; none when they are not a list of them. */
export function variablesIn(fields: Readonly<Record<string, unknown>>): Variable[] {
    const read = variablesSchema.safeParse(fields['variables']);

    return read.success ? read.data : [];
}
