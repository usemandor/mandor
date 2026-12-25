import { useMessages } from '@mandor/i18n';

import { SheetCode } from './SheetCode.js';
import { SheetDescription } from './SheetDescription.js';

type DescriptionPartProps = {
    modelKey: string;
    onChange: (description: string) => void;
    /** What the head of the sheet did not say already, which is what is read here. */
    rest: string;
    /** The whole description, which is what is written. */
    value: string;
    writing: boolean;
};

/** The description of the item: its page while read, its markdown while written. */
export function DescriptionPart({
    modelKey,
    onChange,
    rest,
    value,
    writing,
}: DescriptionPartProps) {
    const messages = useMessages('messages');

    if (!writing) {
        return <SheetDescription text={rest} />;
    }

    return (
        <SheetCode
            label={messages('descriptionEditor')}
            language="markdown"
            modelKey={modelKey}
            onChange={onChange}
            value={value}
        />
    );
}
