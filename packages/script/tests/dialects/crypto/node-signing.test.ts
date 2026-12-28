import { describe, expect, it } from 'vitest';

import { writeNodeSigning } from '../../../src/dialects/crypto/node-signing.js';
import { translateScript } from '../../../src/dialects/translate-script.js';

function translated(source: string): string {
    return translateScript(source, undefined, new Set(['k'])).text;
}

describe('the signatures of Node', () => {
    it('writes a chain of createHash and createHmac, and takes its require out', () => {
        expect(translated("crypto.createHash('SHA256').update(a, 'utf8').digest('hex');")).toBe(
            "mandor.crypto.hash('sha256', a).hex;",
        );
        expect(
            translated(
                'const crypto = require("crypto");\n' +
                    'crypto.createHmac("sha1", pm.environment.get("k")).update(a).digest("base64");',
            ),
        ).toBe("mandor.crypto.hmac('sha1', '{{k}}', a).base64;");
        expect(typeof writeNodeSigning).toBe('function');
    });

    it('leaves what would not sign the same, with its require', () => {
        const sources = [
            "crypto.createHash('ripemd160').update(a).digest('hex');",
            "crypto.createHash('md5').update(a).digest();",
            "crypto.createHash('md5').update(a, 'latin1').digest('hex');",
            "crypto.createHash('md5').update(a).update(b).digest('hex');",
            "crypto.createHmac('md5', Buffer.from(k, 'hex')).update(a).digest('hex');",
            "const c = require('crypto'); c.randomBytes(8);",
            'const create = crypto.createHash;',
            "crypto.createHash('md5').update(...parts).digest('hex');",
            "crypto.createHmac('md5').update(a).digest('hex');",
        ];

        for (const source of sources) {
            expect(translated(source)).toBe(source);
            expect(translateScript(source).untranslated).not.toEqual([]);
        }
    });

    it('leaves the chain that signs a secret changed on the way', () => {
        const source =
            "crypto.createHash('md5').update(pm.environment.get('k').trim()).digest('hex');";

        expect(translated(source)).toContain("crypto.createHash('md5').update(");
        expect(translated(source)).not.toContain('mandor.crypto');
    });
});
