import { useTranslator } from '@mandor/i18n';
import type { PreferenceDefinition, PreferenceKey } from '@mandor/schema';
import { PickerButton, Popover, PopoverPanel, PopoverTrigger } from '@mandor/ui';
import { useId, useState } from 'react';

import { useSystemFonts, type SystemFonts } from '../../hooks/useSystemFonts.js';
import { FontList } from './FontList.js';

type FontPickerProps = {
    definition: PreferenceDefinition & { key: PreferenceKey };
    label: string;
    value: string;
    onValueChange: (key: PreferenceKey, value: string) => void;
};

/** The font held, and the list of the installed ones to change it from, applied as it is taken. */
export function FontPicker({ definition, label, onValueChange, value }: FontPickerProps) {
    const translate = useTranslator();
    const labelId = useId();
    const valueId = useId();
    const [open, setOpen] = useState(false);
    const fixedFirst = definition.type === 'font' && definition.fixedFirst;

    return (
        <Popover onOpenChange={setOpen} open={open}>
            <span className="sr-only" id={labelId}>
                {label}
            </span>
            <PopoverTrigger>
                <PickerButton aria-labelledby={`${labelId} ${valueId}`} className="w-full">
                    <span className="truncate" id={valueId}>
                        {value === '' ? translate('preferences:fontOwn') : value}
                    </span>
                </PickerButton>
            </PopoverTrigger>
            <PopoverPanel label={label} shape="choice">
                <FontChoices
                    chosen={value}
                    fixedFirst={fixedFirst}
                    label={label}
                    onPick={(family) => {
                        onValueChange(definition.key, family);
                        setOpen(false);
                    }}
                />
            </PopoverPanel>
        </Popover>
    );
}

type FontChoicesProps = {
    chosen: string;
    fixedFirst: boolean;
    label: string;
    onPick: (family: string) => void;
};

/** Asks the machine for its fonts while the list is open, and draws it once they are known. */
function FontChoices({ chosen, fixedFirst, label, onPick }: FontChoicesProps) {
    const fonts = useSystemFonts(fixedFirst);

    return (
        <div className="flex min-h-0 flex-col" data-part="font-choices">
            <ReadyFonts chosen={chosen} fonts={fonts} label={label} onPick={onPick} />
        </div>
    );
}

type ReadyFontsProps = {
    chosen: string;
    fonts: SystemFonts | undefined;
    label: string;
    onPick: (family: string) => void;
};

function ReadyFonts({ chosen, fonts, label, onPick }: ReadyFontsProps) {
    if (fonts === undefined) {
        return null;
    }

    return <FontList chosen={chosen} fonts={fonts} label={label} onPick={onPick} />;
}
