import { createHash, createHmac } from 'node:crypto';

import { beforeAll, describe, expect, it } from 'vitest';

import { translateScript } from '../../../src/dialects/translate-script.js';
import { runScript } from '../../../src/engine/run-script.js';
import { newWasmModule, type WasmModule } from '../../../src/engine/wasm-module.js';
import { inputOf } from '../../engine/guest/support.js';

/**
 * Signing scripts as Postman collections carry them. What CryptoJS gives is what `node:crypto`
 * gives, which is what each converted script is held to.
 */
let wasm: WasmModule;

beforeAll(async () => {
    wasm = await newWasmModule();
});

const SECRETS = { apiSecret: 'sup3r-s3cret-ñ€', tokenSecret: 'other&secret' };

const PLAIN = {
    body: '{"qty":1,"note":"café"}',
    date: '20261227',
    region: 'us-east-1',
    stringToSign: 'AWS4-HMAC-SHA256\n20261227T000000Z',
    timestamp: '1766800000000',
    user: 'ana',
};

type Plain = typeof PLAIN;

/** Converts `source` whole, runs it, and gives the variables it left. */
async function left(source: string): Promise<Record<string, unknown>> {
    const secrets = new Set(Object.keys(SECRETS));
    const { text, untranslated } = translateScript(source, undefined, secrets);
    const variables = [
        ...Object.entries(PLAIN).map(([name, value]) => ({ name, value })),
        ...Object.keys(SECRETS).map((name) => ({ name, withheld: true as const })),
    ];
    const result = await runScript(wasm, {
        ...inputOf(text, { variables }),
        signing: [
            {
                name: 'environment',
                values: { ...PLAIN, ...SECRETS },
                secret: Object.keys(SECRETS),
            },
        ],
    });

    expect(untranslated).toEqual([]);
    expect(text).not.toMatch(/CryptoJS|require|createH|\bpm\b|postman\./u);

    if (!result.ok) {
        throw new Error(result.error.message);
    }

    expect(result.output.error).toBeUndefined();

    return Object.fromEntries(
        result.output.effects.flatMap((effect) =>
            effect.kind === 'var' ? [[effect.name, effect.value]] : [],
        ),
    );
}

function mac(algorithm: string, key: string | Buffer, data: string): Buffer {
    return createHmac(algorithm, key).update(data).digest();
}

function awsSignature({ date, region, stringToSign }: Plain): string {
    const dated = mac('sha256', `AWS4${SECRETS.apiSecret}`, date);
    const service = mac('sha256', mac('sha256', dated, region), 'execute-api');

    return mac('sha256', mac('sha256', service, 'aws4_request'), stringToSign).toString('hex');
}

describe('Postman signing scripts written in mandor', () => {
    it('signs a query as an exchange does', async () => {
        const variables = await left(`
const secret = pm.environment.get('apiSecret');
const query = 'symbol=BTCUSDT&timestamp=' + pm.environment.get('timestamp');
const signature = CryptoJS.HmacSHA256(query, secret).toString(CryptoJS.enc.Hex);
pm.environment.set('signature', signature);
`);
        const query = `symbol=BTCUSDT&timestamp=${PLAIN.timestamp}`;

        expect(variables).toHaveProperty(
            'signature',
            mac('sha256', SECRETS.apiSecret, query).toString('hex'),
        );
    });

    it('derives a key step by step as AWS does', async () => {
        const variables = await left(`
const date = pm.variables.get('date');
const kDate = CryptoJS.HmacSHA256(date, 'AWS4' + pm.environment.get('apiSecret'));
const kRegion = CryptoJS.HmacSHA256(pm.variables.get('region'), kDate);
const kService = CryptoJS.HmacSHA256('execute-api', kRegion);
const kSigning = CryptoJS.HmacSHA256('aws4_request', kService);
const signature = CryptoJS.HmacSHA256(pm.variables.get('stringToSign'), kSigning).toString();
pm.variables.set('signature', signature);
`);

        expect(variables).toHaveProperty('signature', awsSignature(PLAIN));
    });

    it('signs as OAuth 1 does, with two secrets in the key', async () => {
        const variables = await left(`
const base = 'POST&' + encodeURIComponent('https://api.test/x') + '&' + pm.variables.get('timestamp');
const key = pm.environment.get('apiSecret') + '&' + pm.environment.get('tokenSecret');
const hash = CryptoJS.HmacSHA1(base, key);
pm.environment.set('oauthSignature', CryptoJS.enc.Base64.stringify(hash));
`);
        const base = `POST&${encodeURIComponent('https://api.test/x')}&${PLAIN.timestamp}`;
        const key = `${SECRETS.apiSecret}&${SECRETS.tokenSecret}`;

        expect(variables).toHaveProperty(
            'oauthSignature',
            mac('sha1', key, base).toString('base64'),
        );
    });

    it('hashes the body and builds a Basic header', async () => {
        const variables = await left(`
const body = pm.environment.get('body');
pm.environment.set('contentMd5', CryptoJS.MD5(body).toString(CryptoJS.enc.Base64));
pm.environment.set('contentSha', CryptoJS.SHA256(body).toString());
const words = CryptoJS.enc.Utf8.parse(pm.environment.get('user') + ':' + body);
pm.environment.set('basic', 'Basic ' + CryptoJS.enc.Base64.stringify(words));
`);
        const basic = Buffer.from(`${PLAIN.user}:${PLAIN.body}`).toString('base64');

        expect(variables).toMatchObject({
            basic: `Basic ${basic}`,
            contentMd5: createHash('md5').update(PLAIN.body).digest('base64'),
            contentSha: createHash('sha256').update(PLAIN.body).digest('hex'),
        });
    });

    it('signs as the oldest scripts do, with the library required and the key as bytes', async () => {
        const variables = await left(`
var CryptoJS = require('crypto-js');
var message = environment.timestamp + environment.body;
var key = CryptoJS.enc.Utf8.parse(environment.apiSecret);
var hmac = CryptoJS.HmacSHA512(message, key);
postman.setEnvironmentVariable('sig', hmac.toString(CryptoJS.enc.Base64));
`);
        const message = `${PLAIN.timestamp}${PLAIN.body}`;

        expect(variables).toHaveProperty(
            'sig',
            mac('sha512', SECRETS.apiSecret, message).toString('base64'),
        );
    });

    it('signs with the crypto of Node', async () => {
        const variables = await left(`
const crypto = require('crypto');
const payload = [pm.environment.get('timestamp'), 'GET', '/v1/orders'].join('\\n');
const signature = crypto
    .createHmac('sha384', pm.environment.get('apiSecret'))
    .update(payload)
    .digest('base64');
pm.environment.set('signature', signature);
`);
        const payload = `${PLAIN.timestamp}\nGET\n/v1/orders`;

        expect(variables).toHaveProperty(
            'signature',

            mac('sha384', SECRETS.apiSecret, payload).toString('base64'),
        );
    });
});
