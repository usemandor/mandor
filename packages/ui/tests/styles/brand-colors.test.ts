import { describe, expect, it } from 'vitest';

import { cssOf, declarationsOf, themeOf, type ThemeMode } from './theme-values.js';

/** The colour each mark of the outside world wears, as its owner publishes it. */
const HOSTS = {
    github: { light: 'text-primary', dark: 'text-primary' },
    gitlab: { light: '#fc6d26', dark: '#fc6d26' },
    bitbucket: { light: '#0052cc', dark: '#2684ff' },
    'azure-devops': { light: '#0078d7', dark: '#0078d7' },
};

const TRANSPORTS = {
    graphql: { light: '#e10098', dark: '#e10098' },
    socketio: { light: '#010101', dark: '#ffffff' },
    websocket: { light: 'text-iris', dark: 'text-iris' },
    grpc: { light: '#244b5a', dark: '#00b0ad' },
    mqtt: { light: '#660066', dark: '#d383d3' },
    stomp: { light: '#010101', dark: '#ffffff' },
    sse: { light: 'primitive-orange-light-9', dark: 'primitive-orange-dark-11' },
};

/** The token the runtime sheet paints one mark with. */
function tokenOf(sheet: string, selector: string): string {
    const rule = new RegExp(String.raw`\[${selector}\]\s*\{\s*color:\s*var\(--([\w-]+)\);`);
    const token = rule.exec(sheet)?.[1];

    if (token === undefined) {
        throw new Error(`no colour for [${selector}]`);
    }

    return token;
}

async function expectColours(
    attribute: string,
    brands: Record<string, { light: string; dark: string }>,
): Promise<void> {
    const sheet = await cssOf('runtime.css');
    const primitives = declarationsOf(await cssOf('primitives.css'));

    for (const mode of ['light', 'dark'] satisfies ThemeMode[]) {
        const values = { ...primitives, ...(await themeOf(mode)) };

        for (const [brand, colours] of Object.entries(brands)) {
            const colour = colours[mode];
            const expected = colour.startsWith('#') ? colour : values[colour];

            expect(values[tokenOf(sheet, `${attribute}='${brand}'`)], `${brand} ${mode}`).toBe(
                expected,
            );
        }
    }
}

describe('the colours of the marks of the outside world', () => {
    it('paints every known host with its own', async () => {
        await expectColours('data-host', HOSTS);
    });

    it('paints every transport with its own', async () => {
        await expectColours('data-transport', TRANSPORTS);
    });
});
