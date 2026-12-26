import { ChevronDownIcon, SlidersIcon } from '@mandor/icons';
import { useMessages } from '@mandor/i18n';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@mandor/ui';
import type { ReactNode } from 'react';

import { useKeyValueTable } from './key-value-context.js';
import { KeyValueCommand } from './KeyValueCommand.js';

/**
 * The book of named groups the table may take in whole: one entry per preset, and the way
 * into the dialog that keeps the book. A table given no book offers nothing here.
 */
export function KeyValuePresets(): ReactNode {
    const messages = useMessages('environment');
    const table = useKeyValueTable();

    if (table.presets === undefined) {
        return null;
    }

    return (
        <Menu>
            <MenuTrigger>
                <KeyValueCommand
                    className="@max-md:w-control-sm @max-md:px-0"
                    label={messages('keyValuePresets')}
                >
                    <SlidersIcon className="hidden @max-md:block" />
                    <span className="@max-md:sr-only" data-part="key-value-word">
                        {messages('keyValuePresets')}
                    </span>
                    <ChevronDownIcon className="@max-md:hidden" size="sm" />
                </KeyValueCommand>
            </MenuTrigger>
            <MenuContent>
                <MenuItem onSelect={table.openPresets}>
                    {messages('keyValuePresetsManage')}
                </MenuItem>
                {table.presets.map((preset) => (
                    <MenuItem
                        key={preset.id}
                        onSelect={() => {
                            table.applyPreset(preset.id);
                        }}
                    >
                        {preset.name}
                    </MenuItem>
                ))}
            </MenuContent>
        </Menu>
    );
}
