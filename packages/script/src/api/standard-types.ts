const SEARCH_PARAMS_MEMBERS = `    append(name: string, value: unknown): void;
    delete(name: string, value?: unknown): void;
    get(name: string): string | null;
    getAll(name: string): string[];
    has(name: string, value?: unknown): boolean;
    set(name: string, value: unknown): void;
    toString(): string;
    entries(): IterableIterator<[string, string]>;
    keys(): IterableIterator<string>;
    values(): IterableIterator<string>;
    [Symbol.iterator](): IterableIterator<[string, string]>;`;

const URL_MEMBERS = `    static canParse(url: string | URL, base?: string | URL): boolean;
    static parse(url: string | URL, base?: string | URL): URL | null;
    href: string;
    readonly origin: string;
    protocol: string;
    username: string;
    password: string;
    host: string;
    hostname: string;
    port: string;
    pathname: string;
    search: string;
    readonly searchParams: URLSearchParams;
    hash: string;
    toString(): string;
    toJSON(): string;`;

const ENCODER_MEMBERS = `    readonly encoding: string;
    encode(input?: string): Uint8Array;
    encodeInto(source: string, destination: Uint8Array): { read: number; written: number };`;

const DECODER_MEMBERS = `    readonly encoding: string;
    readonly fatal: boolean;
    readonly ignoreBOM: boolean;
    decode(input?: ArrayBuffer | ArrayBufferView, options?: { stream?: boolean }): string;`;

/** The classes of JavaScript the guest gives. */
export type StandardClass = 'URLSearchParams' | 'URL' | 'TextEncoder' | 'TextDecoder';

/** What each of those classes holds, beside its constructor. */
export const CLASS_MEMBERS: Readonly<Record<StandardClass, string>> = {
    URLSearchParams: SEARCH_PARAMS_MEMBERS,
    URL: URL_MEMBERS,
    TextEncoder: ENCODER_MEMBERS,
    TextDecoder: DECODER_MEMBERS,
};

/** The types the signatures of the API name that JavaScript alone does not have. */
export const VALUE_TYPES: readonly string[] = [
    "type MandorHashAlgorithm = 'md5' | 'sha1' | 'sha256' | 'sha384' | 'sha512' | (string & {});",
    'type MandorBytes = string | ArrayBuffer | ArrayBufferView | MandorDigest;',
    'interface MandorDigest {\n    readonly hex: string;\n    readonly base64: string;\n    readonly base64url: string;\n    readonly bytes: Uint8Array;\n    toString(): string;\n}',
    'interface MandorCryptoKey {\n    readonly type: string;\n    readonly extractable: boolean;\n    readonly algorithm: { name: string; hash: { name: string }; length: number };\n    readonly usages: string[];\n}',
    'interface MandorDecoderOptions {\n    fatal?: boolean;\n    ignoreBOM?: boolean;\n}',
];
