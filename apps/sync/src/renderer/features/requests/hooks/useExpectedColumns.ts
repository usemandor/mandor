import type { KeyValueColumns, KeyValueLine } from '@mandor/env';
import { useRemembered } from '@mandor/ui';

/** What the reader turned on or off by hand; the rest follows what the rows say. */
const NOTHING_PICKED: Partial<KeyValueColumns> = {};

function said(lines: readonly KeyValueLine[], field: 'description' | 'schema'): boolean {
    return lines.some((line) => (line[field] ?? '') !== '');
}

/**
 * The columns of a table of headers an example declares: the description and the schema show
 * once a row says one, and whatever the reader picks by hand rules from then on.
 */
export function useExpectedColumns(lines: readonly KeyValueLine[], table: string) {
    const [picked, setPicked] = useRemembered(`shown-columns:expected:${table}`, NOTHING_PICKED);
    const columns: KeyValueColumns = {
        description: picked.description ?? said(lines, 'description'),
        schema: picked.schema ?? said(lines, 'schema'),
        value: picked.value ?? true,
    };

    /** A column shown for what a row says stays while that text is being written over. */
    function hold(): void {
        setPicked({
            ...picked,
            ...(columns.description && { description: true }),
            ...(columns.schema === true && { schema: true }),
        });
    }

    return { columns, hold, onColumnsChange: setPicked };
}
