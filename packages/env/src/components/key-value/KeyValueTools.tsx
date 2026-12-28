import { HeadersIcon } from '@mandor/icons';
import { useMessages } from '@mandor/i18n';
import {
    Button,
    IconButton,
    Menu,
    MenuCheckItem,
    MenuContent,
    MenuLabel,
    MenuTrigger,
} from '@mandor/ui';
import type { ReactNode } from 'react';

import { useKeyValueTable } from './key-value-context.js';
import { KeyValueCommand } from './KeyValueCommand.js';

/**
 * The ways to work the whole table: the bulk text and the columns. They lie over
 * the end of the head while the rows are on, and stand alone above the text while it is bulk,
 * where only the way back to the rows is left. Both belong to the table; a caller adds nothing.
 */
export function KeyValueTools(): ReactNode {
    return (
        <>
            <KeyValueBulkToggle />
            <KeyValueColumnsMenu />
        </>
    );
}

function KeyValueBulkToggle() {
    const table = useKeyValueTable();

    if (!table.bulkEdit) {
        return null;
    }

    if (table.bulk) {
        return <KeyValueBulkBack />;
    }

    return <KeyValueBulkOpen />;
}

/** The way back to the rows: alone above the text, with the whole line for its words. */
function KeyValueBulkBack() {
    const messages = useMessages('environment');
    const table = useKeyValueTable();

    return (
        <Button onClick={table.onToggleBulk} size="sm" variant="ghost">
            {messages('keyValueBulkBack')}
        </Button>
    );
}

function KeyValueBulkOpen() {
    const messages = useMessages('environment');
    const table = useKeyValueTable();

    return (
        <KeyValueCommand
            className="@max-sm:w-control-sm @max-sm:px-0"
            label={messages('keyValueBulk')}
            onClick={table.onToggleBulk}
        >
            <HeadersIcon className="hidden @max-sm:block" />
            <span className="@max-sm:sr-only" data-part="key-value-word">
                {messages('keyValueBulk')}
            </span>
        </KeyValueCommand>
    );
}

function KeyValueColumnsMenu() {
    const messages = useMessages('environment');
    const table = useKeyValueTable();

    if (table.bulk || !table.columnMenu) {
        return null;
    }

    return (
        <Menu>
            <MenuTrigger>
                <IconButton
                    icon="more-horizontal"
                    label={messages('keyValueMoreActions')}
                    size="sm"
                />
            </MenuTrigger>
            <MenuContent>
                <MenuLabel>{messages('keyValueShowColumns')}</MenuLabel>
                <MenuCheckItem
                    checked={table.columns.value}
                    onSelect={() => {
                        table.onColumnsChange({
                            ...table.columns,
                            value: !table.columns.value,
                        });
                    }}
                >
                    {messages('keyValueColumnValue')}
                </MenuCheckItem>
                <ContentTypeColumnItem />
                <MenuCheckItem
                    checked={table.columns.description}
                    onSelect={() => {
                        table.onColumnsChange({
                            ...table.columns,
                            description: !table.columns.description,
                        });
                    }}
                >
                    {messages('keyValueColumnDescription')}
                </MenuCheckItem>
                <SchemaColumnItem />
            </MenuContent>
        </Menu>
    );
}

function ContentTypeColumnItem() {
    const messages = useMessages('environment');
    const table = useKeyValueTable();
    const shown = table.columns.contentType === true;

    if (!table.multipart) {
        return null;
    }

    return (
        <MenuCheckItem
            checked={shown}
            onSelect={() => {
                table.onColumnsChange({ ...table.columns, contentType: !shown });
            }}
        >
            {messages('keyValueColumnContentType')}
        </MenuCheckItem>
    );
}

function SchemaColumnItem() {
    const messages = useMessages('environment');
    const table = useKeyValueTable();
    const shown = table.columns.schema;

    if (shown === undefined) {
        return null;
    }

    return (
        <MenuCheckItem
            checked={shown}
            onSelect={() => {
                table.onColumnsChange({ ...table.columns, schema: !shown });
            }}
        >
            {messages('keyValueColumnSchema')}
        </MenuCheckItem>
    );
}
