import { useMessages } from '@mandor/i18n';
import type { ErrorCode } from '@mandor/ipc';
import { StatusText } from '@mandor/ui';

type ImportRefusedProps = {
    code: ErrorCode | null;
};

/** Why the last documents did not enter the list, said on the sheet they were let go on. */
export function ImportRefused({ code }: ImportRefusedProps) {
    const errors = useMessages('errors');

    if (code === null) {
        return null;
    }

    return <StatusText className="text-xs text-text-error">{errors(code)}</StatusText>;
}
