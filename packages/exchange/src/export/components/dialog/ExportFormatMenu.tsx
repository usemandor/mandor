import { useMessages } from '@mandor/i18n';
import { ChevronDownIcon } from '@mandor/icons';
import { Button, Menu, MenuContent, MenuItem, MenuTrigger } from '@mandor/ui';
import type { ReactNode } from 'react';

/** One format the app writes, with the name it shows for it. */
type ExportChoice = {
    /** The id of the format: main registered it, main answers for it. */
    id: string;
    /** What the list calls it. */
    label: string;
};

/** At least one: an app that writes nothing has no export to open. */
export type ExportChoices = readonly [ExportChoice, ...ExportChoice[]];

type ExportFormatMenuProps = {
    formats: ExportChoices;
    onChange: (format: string) => void;
    value: string;
};

/** A select of the app in the shape of a button: bordered, over the ground of what holds it. */
const SELECT_BOX = [
    'h-control w-37 shrink-0 justify-between',
    'border-border-strong bg-transparent aria-expanded:border-border-hover',
    'enabled:hover:border-border-hover enabled:hover:bg-transparent enabled:active:bg-transparent',
].join(' ');

/**
 * The format the document leaves in: a box of one width that says the chosen one and opens the
 * list with it in bold, at the left of the band above the tree. Whoever draws it leaves it out
 * when there is one format only: nothing to ask, and the filter then takes the whole line.
 */
export function ExportFormatMenu({ formats, onChange, value }: ExportFormatMenuProps): ReactNode {
    const messages = useMessages('export');
    const chosen = formats.find(({ id }) => id === value) ?? formats[0];

    return (
        <Menu checkable>
            <MenuTrigger>
                <Button
                    aria-label={messages('formatChosen', { format: chosen.label })}
                    className={SELECT_BOX}
                    data-part="export-format"
                    size="sm"
                    variant="secondary"
                >
                    <span className="truncate">{chosen.label}</span>
                    <ChevronDownIcon size="xs" />
                </Button>
            </MenuTrigger>
            <MenuContent fitTrigger="start">
                {formats.map(({ id, label }) => (
                    <MenuItem
                        checked={id === value}
                        key={id}
                        onSelect={() => {
                            onChange(id);
                        }}
                    >
                        {label}
                    </MenuItem>
                ))}
            </MenuContent>
        </Menu>
    );
}
