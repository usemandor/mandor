import { useTranslator } from '@mandor/i18n';
import type { EDITOR_THEME_PREFERENCES } from '@mandor/schema';
import {
    ColorDots,
    editorThemeOf,
    PickerButton,
    Popover,
    PopoverPanel,
    PopoverTrigger,
    type EditorThemeTone,
} from '@mandor/ui';
import { useId, useState } from 'react';

import { themeDots } from '../../lib/editor-theme-look.js';
import { preferenceOptionLabel } from '../../lib/preference-option-key.js';
import { EditorThemeList } from './EditorThemeList.js';

type EditorThemePickerProps = {
    chosen: string;
    definition: (typeof EDITOR_THEME_PREFERENCES)[number];
    /** The id of the words that name the choice, read before the theme it holds. */
    labelId: string;
    tone: EditorThemeTone;
    /** Told as the list is about to open, to make room for it. */
    onOpen: () => void;
    onPick: (id: string) => void;
    /** Told the theme being walked over, and `null` once the list closes. */
    onPreview: (id: string | null) => void;
};

/** The editor theme held, and the list to change it from, which closes without changing it. */
export function EditorThemePicker({
    chosen,
    definition,
    labelId,
    onOpen,
    onPick,
    onPreview,
    tone,
}: EditorThemePickerProps) {
    const translate = useTranslator();
    const nameId = useId();
    const [open, setOpen] = useState(false);

    function show(next: boolean): void {
        if (next) {
            onOpen();
        }

        setOpen(next);
        onPreview(null);
    }

    return (
        <Popover onOpenChange={show} open={open}>
            <PopoverTrigger>
                <PickerButton aria-labelledby={`${labelId} ${nameId}`} className="w-full">
                    <ColorDots colors={themeDots(editorThemeOf(tone, chosen))} />
                    <span className="truncate" id={nameId}>
                        {preferenceOptionLabel(definition, chosen, translate)}
                    </span>
                </PickerButton>
            </PopoverTrigger>
            <PopoverPanel label={translate(definition.labelKey)} shape="choice">
                <EditorThemeList
                    chosen={chosen}
                    definition={definition}
                    onPick={(id) => {
                        onPick(id);
                        show(false);
                    }}
                    onPreview={onPreview}
                    tone={tone}
                />
            </PopoverPanel>
        </Popover>
    );
}
