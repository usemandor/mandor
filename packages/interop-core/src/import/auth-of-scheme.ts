import type { ConcreteAuth } from '@mandor/schema';

import type { InteropDocument, InteropSecurityScheme } from '../ir/interop-document.js';
import { isRecord } from '../ir/is-record.js';
import { degradation, type Degradation } from '../resource/degradation.js';
import { textOf } from './resource-parts.js';

/** The auth a scheme becomes with the variables it asks the person to fill, or why it cannot. */
export type AuthMapping = { auth: ConcreteAuth; variables: string[] } | { reason: Degradation };

/** What a scheme says beyond its type, or one flow of it, as the document wrote it. */
type Fields = Record<string, unknown>;

const API_KEY_PLACES = ['header', 'query', 'cookie'] as const;

/** The auth of the scheme a document calls by this name, or why it does not enter, told by it. */
export function authNamed(name: string, schemes: InteropDocument['security']): AuthMapping {
    const scheme = schemes[name];
    const mapping =
        scheme === undefined
            ? { reason: degradation('securityNotDeclared') }
            : authOfScheme(scheme);

    if ('auth' in mapping) {
        return mapping;
    }

    const { code, values } = mapping.reason;

    return { reason: degradation(code, { ...values, name }) };
}

/**
 * What Mandor keeps of a security scheme. The values are never the document's: each is a
 * `{{variable}}` the person fills in the environment, so a secret is never written into the repo.
 * `clientAuth` is what no document says, and `basic` is what servers expect by default.
 */
function authOfScheme({ type, extras }: InteropSecurityScheme): AuthMapping {
    const ofType = AUTH_OF_TYPE.get(type);

    return ofType === undefined
        ? { reason: degradation('securityTypeUnsupported', { type }) }
        : ofType(extras);
}

/** Each security type of a document that has an auth in Mandor, and how it is read. */
const AUTH_OF_TYPE = new Map<string, (extras: Fields) => AuthMapping>([
    ['http', httpAuth],
    ['apiKey', apiKeyAuth],
    // The one of AsyncAPI that travels in a handshake: its own `apiKey` is the user of a broker.
    ['httpApiKey', apiKeyAuth],
    ['oauth2', oauth2Auth],
]);

/** Each http scheme that has an auth in Mandor, by its lower case name. */
const HTTP_AUTHS = new Map<string, AuthMapping>([
    [
        'basic',
        {
            auth: { type: 'basic', username: '{{username}}', password: '{{password}}' },
            variables: ['username', 'password'],
        },
    ],
    ['bearer', { auth: { type: 'bearer', token: '{{token}}' }, variables: ['token'] }],
]);

function httpAuth(extras: Fields): AuthMapping {
    const scheme = textOf(extras['scheme']);

    return (
        HTTP_AUTHS.get(scheme.toLowerCase()) ?? {
            reason: degradation('securityHttpUnsupported', { scheme }),
        }
    );
}

function apiKeyAuth(extras: Fields): AuthMapping {
    const name = textOf(extras['name']);
    const where = textOf(extras['in']);
    const place = API_KEY_PLACES.find((each) => each === where);

    if (where !== '' && place === undefined) {
        return { reason: degradation('securityApiKeyPlace', { where }) };
    }

    if (name === '' || place === undefined) {
        return { reason: degradation('securityApiKeyUnplaced') };
    }

    return {
        auth: { type: 'apikey', name, value: '{{apiKey}}', in: place },
        variables: ['apiKey'],
    };
}

function oauth2Auth(extras: Fields): AuthMapping {
    const flows = fieldsOf(extras['flows']);

    if ('clientCredentials' in flows) {
        return flowAuth('clientCredentials', extras);
    }

    if ('authorizationCode' in flows) {
        return flowAuth('authorizationCode', extras);
    }

    return {
        reason: degradation('securityFlowsUnsupported', { flows: Object.keys(flows).join(', ') }),
    };
}

function flowAuth(name: 'clientCredentials' | 'authorizationCode', extras: Fields): AuthMapping {
    const flow = fieldsOf(fieldsOf(extras['flows'])[name]);
    const tokenUrl = textOf(flow['tokenUrl']);
    const authorizationUrl = textOf(flow['authorizationUrl']);
    const scope = scopesOf(extras['scopes'], flow).join(' ');
    const scoped = scope === '' ? {} : { scope };

    if (tokenUrl === '') {
        return { reason: degradation('securityFlowNoTokenUrl', { flow: name }) };
    }

    if (name === 'clientCredentials') {
        return {
            auth: {
                type: 'oauth2-client-credentials',
                tokenUrl,
                clientId: '{{clientId}}',
                clientSecret: '{{clientSecret}}',
                clientAuth: 'basic',
                ...scoped,
            },
            variables: ['clientId', 'clientSecret'],
        };
    }

    if (authorizationUrl === '') {
        return { reason: degradation('securityFlowNoAuthorizationUrl', { flow: name }) };
    }

    return {
        auth: {
            type: 'oauth2-code-pkce',
            authorizationUrl,
            tokenUrl,
            clientId: '{{clientId}}',
            ...scoped,
        },
        variables: ['clientId'],
    };
}

/** The scopes to ask for: the ones a scheme of AsyncAPI 3 says it needs, or all its flow offers. */
function scopesOf(needed: unknown, flow: Fields): string[] {
    return Array.isArray(needed)
        ? needed.map(textOf)
        : Object.keys(fieldsOf(flow['scopes'] ?? flow['availableScopes']));
}

function fieldsOf(value: unknown): Fields {
    return isRecord(value) ? value : {};
}
