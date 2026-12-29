import { useMessages } from '@mandor/i18n';
import type { TextCommand } from '@mandor/ipc';
import {
    ContextMenu,
    ContextMenuContent,
    ContextMenuItem,
    ContextMenuSeparator,
    ContextMenuTrigger,
    MenuShortcut,
} from '@mandor/ui';
import { Fragment, useRef, useState } from 'react';

import { useTextMenuRequest } from '../../hooks/useTextMenuRequest.js';
import { isApplePlatform } from '../../shortcut/apple-platform.js';
import { shortcutLabel } from '../../shortcut/shortcut-label.js';
import { holdFieldFocus } from '../../text-menu/hold-field-focus.js';
import { runTextCommand } from '../../text-menu/run-text-command.js';

const COMBINATIONS: Record<TextCommand, string> = {
    copy: '$mod+C',
    cut: '$mod+X',
    paste: '$mod+V',
    selectAll: '$mod+A',
};

/** What the menu that is open works on, and the command chosen in it. */
type Held = {
    giveBack: () => void;
    selectAll?: (() => void) | undefined;
    chosen?: TextCommand | undefined;
};

type TextMenuLineProps = { command: TextCommand; onChoose: (command: TextCommand) => void };

function TextMenuLine({ command, onChoose }: TextMenuLineProps) {
    const messages = useMessages('menu');

    return (
        <ContextMenuItem
            onSelect={() => {
                onChoose(command);
            }}
        >
            {messages(command)}
            <MenuShortcut>{shortcutLabel(COMBINATIONS[command], isApplePlatform())}</MenuShortcut>
        </ContextMenuItem>
    );
}

type TextMenuRuleProps = { commands: readonly TextCommand[]; before: TextCommand };

/** The rule above selecting everything, when the lines of the clipboard stand over it. */
function TextMenuRule({ before, commands }: TextMenuRuleProps) {
    if (before !== 'selectAll' || commands[0] === before) {
        return null;
    }

    return <ContextMenuSeparator />;
}

/**
 * The menu at the pointer of every text of the window: fields, editors and selected text. It is
 * opened by handing the request on to a trigger nobody sees, and the command runs as the menu
 * closes, once the focus is back on the text it was asked over.
 */
export function TextMenu() {
    const [commands, setCommands] = useState<readonly TextCommand[]>([]);
    const trigger = useRef<HTMLSpanElement>(null);
    const held = useRef<Held | null>(null);

    useTextMenuRequest(({ target, at, pointed }) => {
        target.take(pointed ? at : null);
        held.current = { giveBack: holdFieldFocus(), selectAll: target.selectAll };
        setCommands(target.commands);
        trigger.current?.dispatchEvent(
            new MouseEvent('contextmenu', {
                bubbles: true,
                cancelable: true,
                clientX: at.x,
                clientY: at.y,
            }),
        );
    });

    function choose(command: TextCommand): void {
        if (held.current !== null) {
            held.current.chosen = command;
        }
    }

    function close(event: Event): void {
        const open = held.current;

        held.current = null;
        event.preventDefault();
        open?.giveBack();

        if (open?.chosen !== undefined) {
            runTextCommand(open.chosen, open.selectAll);
        }
    }

    return (
        <ContextMenu>
            <ContextMenuTrigger>
                <span hidden ref={trigger} />
            </ContextMenuTrigger>
            <ContextMenuContent onCloseAutoFocus={close}>
                {commands.map((command) => (
                    <Fragment key={command}>
                        <TextMenuRule before={command} commands={commands} />
                        <TextMenuLine command={command} onChoose={choose} />
                    </Fragment>
                ))}
            </ContextMenuContent>
        </ContextMenu>
    );
}
