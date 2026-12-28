import { useMessages } from '@mandor/i18n';
import { Select } from '@mandor/ui';
import type { ReactNode } from 'react';

import { useKeyValueTable } from './key-value-context.js';
import type { KeyValuePart } from './key-value-line.js';

type KeyValuePartKindProps = {
    kind: KeyValuePart;
    onKindChange: (kind: KeyValuePart) => void;
};

/**
 * What a part of a multipart body is, at the end of its key cell and behind a line of its own: a
 * text or a file. Its width is that of the longest word, so it never takes the key's text.
 */
export function KeyValuePartKind({ kind, onKindChange }: KeyValuePartKindProps): ReactNode {
    const messages = useMessages('environment');
    const { multipart } = useKeyValueTable();

    if (!multipart) {
        return null;
    }

    return (
        <span className="flex shrink-0 items-stretch self-stretch" data-part="key-value-part-kind">
            <Select
                className="h-auto rounded-none border-0 border-s border-border-subtle text-text-secondary"
                label={messages('keyValuePartKind')}
                onValueChange={onKindChange}
                options={[
                    { label: messages('keyValueKindText'), value: 'text' },
                    { label: messages('keyValueKindFile'), value: 'file' },
                ]}
                value={kind}
            />
        </span>
    );
}
