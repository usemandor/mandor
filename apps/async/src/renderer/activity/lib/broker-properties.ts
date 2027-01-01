import type { RecordedMessageProperties } from '@mandor/ipc';

/** The name in the messages of each property of a publish that is shown. */
export type PropertyName =
    'contentType' | 'correlationData' | 'messageExpiry' | 'responseTopic' | 'userProperties';

export type ShownProperty = { name: PropertyName; value: string };

/** Bytes as the text they spell; the base64 they travelled in when they spell none. */
function textOf(base64: string): string {
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));

    try {
        return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
        return base64;
    }
}

/** The properties a message arrived or left with, one line each, in a fixed order. */
export function shownPropertiesOf(properties: RecordedMessageProperties = {}): ShownProperty[] {
    const { contentType, correlationData, messageExpirySeconds, responseTopic } = properties;
    const singles: [PropertyName, string | undefined][] = [
        ['contentType', contentType],
        ['responseTopic', responseTopic],
        ['correlationData', correlationData === undefined ? undefined : textOf(correlationData)],
        [
            'messageExpiry',
            messageExpirySeconds === undefined ? undefined : `${String(messageExpirySeconds)} s`,
        ],
    ];

    return [
        ...singles.flatMap(([name, value]) => (value === undefined ? [] : [{ name, value }])),
        ...(properties.userProperties ?? []).map(([key, value]) => ({
            name: 'userProperties' as const,
            value: `${key}: ${value}`,
        })),
    ];
}
