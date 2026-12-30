import { maskedTemplates } from '@mandor/validate';
import { parse, type ParseError } from 'jsonc-parser';

/** A schema as it reads, or nothing when its text cannot be read. A blank one declares nothing. */
export function schemaValue(text: string): { value: unknown } | null {
    if (text.trim() === '') {
        return { value: {} };
    }

    const errors: ParseError[] = [];
    const value: unknown = parse(maskedTemplates(text), errors, { allowTrailingComma: true });

    return errors.length > 0 ? null : { value };
}
