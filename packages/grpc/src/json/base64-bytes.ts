const BASE64 = /^[A-Za-z0-9+/_-]*={0,2}$/;

/** The decoder of the libraries stops at the first `=` and pads what is short. */
export function isBase64(text: string): boolean {
    return BASE64.test(text) && text.replace(/=+$/, '').length % 4 !== 1;
}

export function base64Bytes(text: string): Buffer | undefined {
    return isBase64(text) ? Buffer.from(text, 'base64') : undefined;
}
