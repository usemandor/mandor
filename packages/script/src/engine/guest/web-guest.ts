/** The way to `web-host`: one request out, one answer back. Needs `I` and `WEB_NAME`. */
export const WEB_GUEST = String.raw`
const HOST_WEB = globalThis[WEB_NAME];

delete globalThis[WEB_NAME];

function webAsk(fields) {
    return I.parse(HOST_WEB(I.stringify(I.setPrototypeOf(fields, null))));
}
`;
