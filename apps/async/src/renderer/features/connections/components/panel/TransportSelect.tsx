import { useMessages } from '@mandor/i18n';
import { CONNECTION_TRANSPORTS, type ConnectionTransport } from '@mandor/schema';
import { Button, Menu, MenuContent, MenuItem, MenuTrigger } from '@mandor/ui';

import { TRANSPORT_LABELS } from '../../lib/transport-labels.js';
import { TransportLogo } from '../transport/TransportLogo.js';

type TransportSelectProps = {
    onChange: (transport: ConnectionTransport) => void;
    value: ConnectionTransport;
};

/**
 * The transport a connection speaks, as the first part of its address bar: only its mark, so the
 * address has the room. The name is on hover, to a reader of the screen and in the list that
 * offers the others. Choosing another moves the url to the scheme the new transport dials, so the
 * bar never keeps an address the transport could not mean.
 *
 * It draws no edge: it lives inside an `AddressBar`, which owns the edge and the focus.
 */
export function TransportSelect({ onChange, value }: TransportSelectProps) {
    const messages = useMessages('connections');
    const label = messages('transportNamed', { name: messages(TRANSPORT_LABELS[value]) });

    return (
        <Menu checkable>
            <MenuTrigger tooltip={label}>
                <Button
                    aria-label={label}
                    className="h-field w-field shrink-0 rounded-e-none border-0 px-0"
                    data-part="transport-select"
                    variant="ghost"
                >
                    <TransportLogo transport={value} />
                </Button>
            </MenuTrigger>
            <MenuContent fitTrigger="start">
                {CONNECTION_TRANSPORTS.map((transport) => (
                    <MenuItem
                        checked={transport === value}
                        key={transport}
                        onSelect={() => {
                            onChange(transport);
                        }}
                    >
                        <TransportLogo transport={transport} />
                        {messages(TRANSPORT_LABELS[transport])}
                    </MenuItem>
                ))}
            </MenuContent>
        </Menu>
    );
}
