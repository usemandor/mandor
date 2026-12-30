import type { useMessages } from '@mandor/i18n';
import type { DiagnosticsOf } from '@mandor/ui';
import { schemaFaults, type SchemaFault } from '@mandor/validate';

type Messages = ReturnType<typeof useMessages<'editor'>>;

const SAID = {
    endless: 'schemaRefEndless',
    pattern: 'schemaPatternInvalid',
    reference: 'schemaRefMissing',
} as const satisfies Record<SchemaFault['why'], string>;

/** What keeps a schema from being read, marked where it is written, beside what was checked. */
export function faultMarks(messages: Messages, added: DiagnosticsOf | undefined): DiagnosticsOf {
    return (text) => [
        ...(added?.(text) ?? []),
        ...schemaFaults(text).map(({ from, to, why, written }) => ({
            from,
            to,
            message: messages(SAID[why], { name: written }),
            severity: 'error' as const,
        })),
    ];
}
