import { useMessages } from '@mandor/i18n';
import { SUBSCRIPTION_COLORS, type SubscriptionEntry } from '@mandor/schema';
import { Checkbox, IconButton, Select, TableLeadCell, TableRowActions } from '@mandor/ui';

import { qosChoiceOf, QOS_CHOICES } from '../../lib/qos-choices.js';
import { SUBSCRIPTION_COLOR_NAMES } from '../../lib/subscription-tones.js';
import { SubscriptionFilterField } from './SubscriptionFilterField.js';
import { SubscriptionOptions } from './SubscriptionOptions.js';
import { SubscriptionSwatch } from './SubscriptionSwatch.js';

type SubscriptionRowProps = {
    entry: SubscriptionEntry;
    onEdit: (part: Partial<SubscriptionEntry>) => void;
    onRemove: () => void;
    repeated: boolean;
};

const CELL_SELECT = 'w-full border-transparent';
const NO_COLOR = 'none';

/** One subscription: whether it is asked for, its filter, how it is delivered and its color. */
export function SubscriptionRow({ entry, onEdit, onRemove, repeated }: SubscriptionRowProps) {
    const messages = useMessages('connections');

    return (
        <tr data-disabled={entry.enabled ? undefined : true} data-part="subscription-row">
            <TableLeadCell>
                <Checkbox
                    checked={entry.enabled}
                    label={messages('subscriptionOn')}
                    onCheckedChange={(enabled) => {
                        onEdit({ enabled });
                    }}
                />
            </TableLeadCell>
            <td>
                <SubscriptionFilterField
                    filter={entry.destination}
                    onCommit={(destination) => {
                        onEdit({ destination });
                    }}
                    repeated={repeated}
                />
            </td>
            <td>
                <Select
                    className={CELL_SELECT}
                    label={messages('qosLevel')}
                    onValueChange={(choice) => {
                        onEdit({ mqtt: { ...entry.mqtt, qos: qosChoiceOf(choice) } });
                    }}
                    options={QOS_CHOICES.map(({ label, value }) => ({
                        label: messages(label),
                        value,
                    }))}
                    value={String(entry.mqtt?.qos ?? 0)}
                />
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
            <TableRowActions>
                <SubscriptionOptions
                    onChange={(part) => {
                        onEdit({ mqtt: { ...entry.mqtt, ...part } });
                    }}
                    options={entry.mqtt}
                />
                <IconButton
                    icon="delete"
                    label={messages('removeSubscription')}
                    onClick={onRemove}
                    size="sm"
                />
            </TableRowActions>
        </tr>
    );
}
