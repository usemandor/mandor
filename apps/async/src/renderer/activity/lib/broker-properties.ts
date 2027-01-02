import type { RecordedMessageProperties } from '@mandor/ipc';

/** The name in the messages of each property of a publish that is shown. */
type PropertyName =
    | 'contentType'
    | 'correlationData'
    | 'messageExpiry'
    | 'responseTopic'
    | 'sectionHeaders'
    | 'userProperties';

export type ShownProperty = { name: PropertyName; values: readonly string[] };

type Pairs = readonly (readonly [string, string])[];

/** Bytes as the text they spell; the base64 they travelled in when they spell none. */
function textOf(base64: string): string {
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));

    try {
        return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
        return base64;
    }
}

function linesOf(name: 'sectionHeaders' | 'userProperties', pairs: Pairs = []): ShownProperty[] {
    return pairs.length === 0
        ? []
        : [{ name, values: pairs.map(([key, value]) => `${key}: ${value}`) }];
}

/** What a message arrived or left with beside its payload, each name once, in a fixed order. */
export function shownPropertiesOf(properties: RecordedMessageProperties = {}): ShownProperty[] {
    const { contentType, correlationData, messageExpirySeconds, responseTopic } = properties;
    const { headers, userProperties } = properties;
    // A received STOMP frame says its content type among its headers.
    const typed = headers?.some(([key]) => key.toLowerCase() === 'content-type') === true;
    const singles: [PropertyName, string | undefined][] = [
        ['contentType', typed ? undefined : contentType],
        ['responseTopic', responseTopic],
        ['correlationData', correlationData === undefined ? undefined : textOf(correlationData)],
        [
            'messageExpiry',
            messageExpirySeconds === undefined ? undefined : `${String(messageExpirySeconds)} s`,
        ],
    ];

    return [
        ...singles.flatMap(([name, value]) =>
            value === undefined ? [] : [{ name, values: [value] }],
        ),
        ...linesOf('userProperties', userProperties),
        ...linesOf('sectionHeaders', headers),
    ];
}
