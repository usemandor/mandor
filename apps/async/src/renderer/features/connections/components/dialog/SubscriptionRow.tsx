import { useMessages } from '@mandor/i18n';
import {
    type ConnectionTransport,
    STOMP_ACK_MODES,
    SUBSCRIPTION_COLORS,
    type SubscriptionEntry,
} from '@mandor/schema';
import { Checkbox, IconButton, Select, TableLeadCell, TableRowActions } from '@mandor/ui';
import type { ComponentType, PropsWithChildren } from 'react';

import { qosChoiceOf, QOS_CHOICES } from '../../lib/qos-choices.js';
import { SUBSCRIPTION_COLOR_NAMES } from '../../lib/subscription-tones.js';
import { SubscriptionFilterField } from './SubscriptionFilterField.js';
import { SubscriptionHeaders } from './SubscriptionHeaders.js';
import { SubscriptionOptions } from './SubscriptionOptions.js';
import { SubscriptionSwatch } from './SubscriptionSwatch.js';

type DeliveryProps = {
    entry: SubscriptionEntry;
    onEdit: (part: Partial<SubscriptionEntry>) => void;
};

/** How each broker is asked to deliver what a line brings, and what else it takes. */
type Delivery = {
    Choice: ComponentType<DeliveryProps>;
    Options: ComponentType<DeliveryProps>;
    address: 'destination' | 'subscriptionFilter';
};

const MQTT: Delivery = { Choice: QosChoice, Options: MqttOptions, address: 'subscriptionFilter' };

const DELIVERIES: Partial<Record<ConnectionTransport, Delivery>> = {
    mqtt: MQTT,
    stomp: { Choice: AckChoice, Options: StompHeaders, address: 'destination' },
};

type SubscriptionRowProps = DeliveryProps & {
    /** No filter names it yet: there is nothing to switch, deliver or remove. */
    blank: boolean;
    onRemove: () => void;
    repeated: boolean;
    transport: ConnectionTransport;
};

const CELL_SELECT = 'w-full border-transparent';
const NO_COLOR = 'none';

/** One subscription: whether it is asked for, its address, how it is delivered and its color. */
export function SubscriptionRow({
    blank,
    entry,
    onEdit,
    onRemove,
    repeated,
    transport,
}: SubscriptionRowProps) {
    const messages = useMessages('connections');
    const { Options, address } = DELIVERIES[transport] ?? MQTT;

    return (
        <tr
            data-disabled={entry.enabled ? undefined : true}
            data-ghost={blank ? true : undefined}
            data-part="subscription-row"
        >
            <TableLeadCell />
            <TableLeadCell>
                <EnabledBox blank={blank} entry={entry} onEdit={onEdit} />
            </TableLeadCell>
            <td>
                <SubscriptionFilterField
                    filter={entry.destination}
                    label={messages(address)}
                    onCommit={(destination) => {
                        onEdit({ destination });
                    }}
                    repeated={repeated}
                />
            </td>
            <WrittenCells blank={blank} entry={entry} onEdit={onEdit} transport={transport}>
                <Options entry={entry} onEdit={onEdit} />
                <IconButton
                    icon="delete"
                    label={messages('removeSubscription')}
                    onClick={onRemove}
                    size="sm"
                />
            </WrittenCells>
        </tr>
    );
}

type BlankableProps = DeliveryProps & Pick<SubscriptionRowProps, 'blank'>;

function EnabledBox({ blank, entry, onEdit }: BlankableProps) {
    const messages = useMessages('connections');

    if (blank) {
        return null;
    }

    return (
        <Checkbox
            checked={entry.enabled}
            label={messages('subscriptionOn')}
            onCheckedChange={(enabled) => {
                onEdit({ enabled });
            }}
        />
    );
}

type WrittenCellsProps = PropsWithChildren<
    BlankableProps & Pick<SubscriptionRowProps, 'transport'>
>;

/** How a line is delivered and painted, and its ways out: empty until a filter names it. */
function WrittenCells({ blank, children, entry, onEdit, transport }: WrittenCellsProps) {
    const messages = useMessages('connections');
    const { Choice } = DELIVERIES[transport] ?? MQTT;

    if (blank) {
        return (
            <>
                <td />
                <td />
            </>
        );
    }

    return (
        <>
            <td>
                <Choice entry={entry} onEdit={onEdit} />
            </td>
            <td>
                <SubscriptionSwatch color={entry.color} />
                <Select
                    className={CELL_SELECT}
                    label={messages('subscriptionColor')}
                    onValueChange={(choice) => {
                        onEdit({ color: SUBSCRIPTION_COLORS.find((each) => each === choice) });
                    }}
                    options={[
                        { label: messages('colorNone'), value: NO_COLOR },
                        ...SUBSCRIPTION_COLORS.map((color) => ({
                            label: messages(SUBSCRIPTION_COLOR_NAMES[color]),
                            value: color,
                        })),
                    ]}
                    value={entry.color ?? NO_COLOR}
                />
            </td>
            <TableRowActions>{children}</TableRowActions>
        </>
    );
}

function QosChoice({ entry, onEdit }: DeliveryProps) {
    const messages = useMessages('connections');

    return (
        <Select
            className={CELL_SELECT}
            label={messages('qosLevel')}
            onValueChange={(choice) => {
                onEdit({ mqtt: { ...entry.mqtt, qos: qosChoiceOf(choice) } });
            }}
            options={QOS_CHOICES.map(({ label, value }) => ({ label: messages(label), value }))}
            value={String(entry.mqtt?.qos ?? 0)}
        />
    );
}

/** The modes are the words of the protocol, written as the broker reads them. */
function AckChoice({ entry, onEdit }: DeliveryProps) {
    const messages = useMessages('connections');

    return (
        <Select
            className={CELL_SELECT}
            label={messages('subscriptionAck')}
            onValueChange={(ack) => {
                onEdit({ stomp: { ...entry.stomp, ack } });
            }}
            options={STOMP_ACK_MODES.map((mode) => ({ label: mode, value: mode }))}
            value={entry.stomp?.ack ?? 'auto'}
        />
    );
}

function MqttOptions({ entry, onEdit }: DeliveryProps) {
    return (
        <SubscriptionOptions
            onChange={(part) => {
                onEdit({ mqtt: { ...entry.mqtt, ...part } });
            }}
            options={entry.mqtt}
        />
    );
}

function StompHeaders({ entry, onEdit }: DeliveryProps) {
    return (
        <SubscriptionHeaders
            headers={entry.stomp?.headers}
            onChange={(headers) => {
                onEdit({ stomp: { ...entry.stomp, headers } });
            }}
        />
    );
}
