import { jsonText } from './sample-parts.js';

/**
 * A response kept as the app keeps one: every header as the server sent it, and the type and the
 * cookies read from them as the jar reads them, the host and the end of a `Max-Age` included. A
 * format that has the headers alone writes again each cookie a line does not read as, and gives
 * the same example back.
 */
export const EXAMPLE_SAVED = {
    name: '200 OK',
    status: '200',
    contentType: 'application/json',
    body: jsonText({ id: 42 }),
    headers: [
        { name: 'Content-Type', value: 'application/json; charset=utf-8' },
        { name: 'Set-Cookie', value: 'carrito=7; Domain=tienda.test; Path=/; HttpOnly' },
        { name: 'Set-Cookie', value: 'sesion=9; Path=/; Max-Age=3600; Secure' },
        { name: 'X-Request-Id', value: 'def' },
    ],
    cookies: [
        {
            name: 'carrito',
            value: '7',
            domain: 'tienda.test',
            path: '/',
            httpOnly: true,
            secure: false,
        },
        {
            name: 'sesion',
            value: '9',
            domain: 'tienda.test',
            path: '/',
            expires: '2031-01-01T01:00:00.000Z',
            httpOnly: false,
            secure: true,
        },
    ],
} as const;
