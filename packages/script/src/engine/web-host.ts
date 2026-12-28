import { z } from 'zod';

/**
 * The parts of the web a script may name that QuickJS does not bring and that are exact only as
 * the runtime does them: `URL` and `TextDecoder`, answered with those of Node.
 */
const URL_PARTS = [
    'href',
    'protocol',
    'username',
    'password',
    'host',
    'hostname',
    'port',
    'pathname',
    'search',
    'hash',
] as const;

const requestSchema = z.discriminatedUnion('op', [
    z.object({ op: z.literal('url'), input: z.string(), base: z.string().optional() }),
    z.object({
        op: z.literal('set'),
        href: z.string(),
        part: z.enum(URL_PARTS),
        value: z.string(),
    }),
    z.object({
        op: z.literal('decoder'),
        label: z.string(),
        fatal: z.boolean(),
        ignoreBOM: z.boolean(),
    }),
    z.object({
        op: z.literal('decode'),
        id: z.number().int(),
        hex: z.string(),
        stream: z.boolean(),
    }),
]);

type Request = z.infer<typeof requestSchema>;

type Decoder = InstanceType<typeof TextDecoder>;

export type WebHost = {
    /** Answers one request of the guest, both as JSON. */
    ask(request: string): string;
};

function partsOf(url: URL): string {
    const parts = Object.fromEntries(URL_PARTS.map((part) => [part, url[part]]));

    return JSON.stringify({ ...parts, origin: url.origin });
}

/** What the guest is told when a request cannot be met. */
function failed(error: 'url' | 'label' | 'data'): string {
    return JSON.stringify({ error });
}

function urlFrom(input: string, base: string | undefined): string {
    return URL.canParse(input, base) ? partsOf(new URL(input, base)) : failed('url');
}

function withPart({ href, part, value }: Extract<Request, { op: 'set' }>): string {
    const url = new URL(href);

    try {
        url[part] = value;
    } catch {
        return failed('url');
    }

    return partsOf(url);
}

function newDecoder(
    decoders: Decoder[],
    { label, fatal, ignoreBOM }: Extract<Request, { op: 'decoder' }>,
): string {
    let decoder: Decoder;

    try {
        decoder = new TextDecoder(label, { fatal, ignoreBOM });
    } catch {
        return failed('label');
    }

    if (decoder.encoding !== 'utf-8') {
        return failed('label');
    }

    return JSON.stringify({ id: decoders.push(decoder) - 1 });
}

function decoded(
    decoders: Decoder[],
    { id, hex, stream }: Extract<Request, { op: 'decode' }>,
): string {
    try {
        const text = decoders[id]?.decode(Buffer.from(hex, 'hex'), { stream });

        return JSON.stringify({ text });
    } catch {
        return failed('data');
    }
}

/** The web host of one run: the decoders it made live and die with it. */
export function newWebHost(): WebHost {
    const decoders: Decoder[] = [];
    const answers: { [K in Request['op']]: (request: Extract<Request, { op: K }>) => string } = {
        url: ({ input, base }) => urlFrom(input, base),
        set: withPart,
        decoder: (request) => newDecoder(decoders, request),
        decode: (request) => decoded(decoders, request),
    };

    return {
        ask(text) {
            const request = requestSchema.parse(JSON.parse(text));

            return (answers[request.op] as (request: Request) => string)(request);
        },
    };
}
