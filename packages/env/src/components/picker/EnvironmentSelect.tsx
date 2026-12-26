import { ChevronDownIcon, EnvironmentIcon } from '@mandor/icons';
import { useMessages } from '@mandor/i18n';
import type { Environment } from '@mandor/schema';
import { Button, Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from '@mandor/ui';

import { useCutText } from '../../hooks/useCutText.js';
import { useWindowEnvironment } from '../../hooks/useWindowEnvironment.js';
import { EnvironmentChoices } from './EnvironmentChoices.js';

type EnvironmentSelectProps = {
    /** The id chosen among the options, or null to follow the window again. */
    onChange: (environmentId: string | null) => void;
    options: readonly Environment[];
    value: string | null;
};

/**
 * The environment a connection resolves against, as a part of its address bar. Following the
 * window it is only its icon, and hover says which one that is; pinned to one of its own it
 * names it, because that is the case worth reading. Creating and managing them is chrome of the
 * window, not of every bar that picks one. An id the list no longer holds follows the window.
 *
 * It draws no edge: it lives inside an `AddressBar`, which owns the edge and the focus.
 */
export function EnvironmentSelect({ onChange, options, value }: EnvironmentSelectProps) {
    const own = options.find((environment) => environment.id === value);
    const windows = useWindowEnvironment(options);

    return (
        <Menu checkable>
            <SelectTrigger ownName={own?.name} windowName={windows?.name} />
            <MenuContent fitTrigger="start">
                <FollowWindowLine
                    checked={own === undefined}
                    onFollow={() => {
                        onChange(null);
                    }}
                    windowName={windows?.name}
                />
                <OwnChoices onChange={onChange} options={options} value={own?.id ?? null} />
            </MenuContent>
        </Menu>
    );
}

type SelectTriggerProps = {
    ownName: string | undefined;
    windowName: string | undefined;
};

function SelectTrigger({ ownName, windowName }: SelectTriggerProps) {
    if (ownName === undefined) {
        return <WindowTrigger windowName={windowName} />;
    }

    return <OwnTrigger name={ownName} />;
}

/** The icon alone: the environment is the one the title bar already names. */
function WindowTrigger({ windowName }: Pick<SelectTriggerProps, 'windowName'>) {
    const messages = useMessages('environment');
    const label =
        windowName === undefined
            ? messages('triggerNone')
            : messages('triggerWindow', { name: windowName });

    return (
        <MenuTrigger tooltip={label}>
            <Button
                aria-label={label}
                className="h-field w-field shrink-0 rounded-e-none border-0 px-0"
                data-part="environment-select"
                variant="ghost"
            >
                <EnvironmentIcon size="sm" />
            </Button>
        </MenuTrigger>
    );
}

/** Its own environment, by name. Only a name the box cuts is repeated on hover. */
function OwnTrigger({ name }: { name: string }) {
    const messages = useMessages('environment');
    const { cut, ref } = useCutText();

    return (
        <MenuTrigger tooltip={cut ? name : undefined}>
            <Button
                aria-label={messages('triggerOwn', { name })}
                className="h-field max-w-48 shrink-0 rounded-e-none border-0 px-pad-control"
                data-part="environment-select"
                variant="ghost"
            >
                <EnvironmentIcon size="sm" />
                <span className="min-w-0 truncate" key={name} ref={ref}>
                    {name}
                </span>
                <ChevronDownIcon size="sm" />
            </Button>
        </MenuTrigger>
    );
}

type FollowWindowLineProps = {
    checked: boolean;
    onFollow: () => void;
    windowName: string | undefined;
};

/** The line that drops the choice of its own, saying what that leaves in force. */
function FollowWindowLine({ checked, onFollow, windowName }: FollowWindowLineProps) {
    const messages = useMessages('environment');
    const label =
        windowName === undefined
            ? messages('windowChoiceNone')
            : messages('windowChoice', { name: windowName });

    return (
        <MenuItem checked={checked} onSelect={onFollow}>
            <EnvironmentIcon />
            {label}
        </MenuItem>
    );
}

type OwnChoicesProps = {
    onChange: (environmentId: string) => void;
    options: readonly Environment[];
    value: string | null;
};

/** The environments it may pin, under a line of their own; with none, the list ends above. */
function OwnChoices({ onChange, options, value }: OwnChoicesProps) {
    if (options.length === 0) {
        return null;
    }

    return (
        <>
            <MenuSeparator />
            <EnvironmentChoices onChange={onChange} options={options} value={value} />
        </>
    );
}
