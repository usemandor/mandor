import type {
    AuthConfig,
    RequestLine,
    RequestSettingsOverrides,
    ResponseExample,
} from '@mandor/schema';

/**
 * The text of a JSON value as a body or an example holds it once it has been written as the value
 * it is: a document keeps the value, not the way somebody laid its text out.
 */
export function jsonText(value: unknown): string {
    return JSON.stringify(value, null, 2);
}

/** A row of a table with only what it must say; the rest of a row is what `fullLine` shows. */
export function line(key: string, value: string, over: Partial<RequestLine> = {}): RequestLine {
    return { key, value, enabled: true, ...over };
}

/** A row that says everything a row can say: the document it came from described it. */
export function fullLine(
    key: string,
    type: 'boolean' | 'integer' | 'number' | 'string',
    over: Partial<RequestLine> = {},
): RequestLine {
    return {
        key,
        value: '{{valor}}',
        enabled: false,
        schema: `{"type":"${type}"}`,
        required: true,
        description: `Lo que dice ${key}, con ñ y acentos: ¿qué más?`,
        meta: {
            default: '1',
            deprecated: true,
            enumValues: '1,2,3',
            max: '9',
            min: '0',
            required: false,
            type,
        },
        ...over,
    };
}

/** Rows in every state and of each type a pair can promise. */
export function sampleLines(prefix: string): RequestLine[] {
    return [
        line(`${prefix}-simple`, 'uno'),
        line(`${prefix}-apagada`, 'dos', { enabled: false }),
        fullLine(`${prefix}-texto`, 'string'),
        fullLine(`${prefix}-entero`, 'integer', { enabled: true }),
        fullLine(`${prefix}-numero`, 'number'),
        fullLine(`${prefix}-booleano`, 'boolean', { required: false }),
    ];
}

/** Every auth the domain knows, by what makes each one different. Secrets are what their variables hold. */
export const AUTHS = {
    inherit: { inherit: true },
    none: { type: 'none' },
    basic: { type: 'basic', username: 'ana', password: '{{clave}}' },
    bearer: { type: 'bearer', token: '{{token}}', prefix: 'Token' },
    apikeyHeader: { type: 'apikey', name: 'X-Api-Key', value: '{{apiKey}}', in: 'header' },
    apikeyQuery: { type: 'apikey', name: 'api_key', value: '{{apiKey}}', in: 'query' },
    apikeyCookie: { type: 'apikey', name: 'sesion', value: '{{apiKey}}', in: 'cookie' },
    apikeySubprotocol: { type: 'apikey', name: 'clave', value: '{{apiKey}}', in: 'subprotocol' },
    digest: { type: 'digest', username: 'ana', password: '{{clave}}' },
    awsv4: {
        type: 'awsv4',
        accessKeyId: '{{awsId}}',
        secretAccessKey: '{{awsSecreto}}',
        region: 'eu-west-1',
        service: 'execute-api',
        sessionToken: '{{awsSesion}}',
    },
    oauthClientBasic: {
        type: 'oauth2-client-credentials',
        tokenUrl: 'https://auth.test/token',
        clientId: 'cliente',
        clientSecret: '{{clienteSecreto}}',
        clientAuth: 'basic',
        scope: 'leer escribir',
        audience: 'https://api.test',
    },
    oauthClientBody: {
        type: 'oauth2-client-credentials',
        tokenUrl: 'https://auth.test/token',
        clientId: 'cliente',
        clientSecret: '{{clienteSecreto}}',
        clientAuth: 'body',
    },
    oauthPkce: {
        type: 'oauth2-code-pkce',
        authorizationUrl: 'https://auth.test/authorize',
        tokenUrl: 'https://auth.test/token',
        clientId: 'app',
        clientSecret: '{{appSecreto}}',
        scope: 'openid perfil',
        redirectPort: 8123,
    },
} as const satisfies Record<string, AuthConfig>;

/** Settings of a request, every one away from its default. */
export const SETTINGS: RequestSettingsOverrides = {
    timeoutMs: 12_000,
    followRedirects: false,
    maxRedirects: 3,
    keepMethodOnRedirect: true,
    validateTls: false,
    httpVersion: 'http2',
    useCookieJar: false,
    followAuthorizationOnRedirect: true,
    maxResponseSizeMiB: 10,
    tlsMinVersion: 'TLSv1.2',
    tlsMaxVersion: 'TLSv1.3',
    tlsCiphers: 'ECDHE-RSA-AES128-GCM-SHA256',
    encodeUrl: false,
};

/** The other values of the enums a request setting holds: the older HTTP and TLS, and the automatic ones. */
export const SETTINGS_OLD: RequestSettingsOverrides = {
    httpVersion: 'http1',
    tlsMinVersion: 'TLSv1',
    tlsMaxVersion: 'TLSv1.1',
};

export const SETTINGS_AUTO: RequestSettingsOverrides = {
    httpVersion: 'auto',
    tlsMinVersion: 'auto',
    tlsMaxVersion: 'auto',
};

/** A script with its text and, when asked, its switch off. */
export function script(source: string, enabled?: boolean): { source: string; enabled?: boolean } {
    return enabled === undefined ? { source } : { source, enabled };
}

/** A response a level writes once, saying all that one can say. */
export function levelResponse(status: string, name: string): ResponseExample {
    const schema = jsonText({ type: 'object', properties: { error: { type: 'string' } } });

    return {
        name,
        status,
        contentType: 'application/json',
        body: jsonText({ error: name }),
        description: 'Lo que dice el ejemplo.',
        responseDescription: `Respuesta común ${status}`,
        headers: [{ name: 'X-Request-Id', value: 'abc', description: 'La llamada.', schema }],
        schema,
    };
}
