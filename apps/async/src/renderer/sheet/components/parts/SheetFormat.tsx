import { useMessages } from '@mandor/i18n';
import { useMarkedCopy } from '@mandor/shell';
import { IconButton } from '@mandor/ui';

type SheetFormatProps = {
    label: string;
    text: string;
};

/** What the box under it is written in, and the way to take it. */
export function SheetFormat({ label, text }: SheetFormatProps) {
    const sheet = useMessages('sheet');
    const { copied, copy } = useMarkedCopy();

    return (
        <div
            className="flex shrink-0 items-center gap-gap-control text-xs text-text-secondary"
            data-part="sheet-format"
        >
            <span>{label}</span>
            <IconButton
                icon={copied ? 'check' : 'copy'}
                label={copied ? sheet('copied') : sheet('copy')}
                onClick={() => {
                    copy(text);
                }}
            />
        </div>
    );
}
