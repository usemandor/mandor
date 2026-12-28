import { parse, type ParseError } from 'jsonc-parser';

/** The value a schema text says, or nothing when it is not JSON: whoever compiles it says so. */
export function schemaValueOf(text: string): unknown {
    const errors: ParseError[] = [];
    const value: unknown = parse(text, errors, { allowTrailingComma: true });

    return errors.length === 0 ? value : undefined;
}
