/** The code a close is told with when the server refused the credentials of the CONNECT. */
export const STOMP_CREDENTIALS_CLOSE = 4401;

export function isFatalStompClose(code: number): boolean {
    return code === STOMP_CREDENTIALS_CLOSE;
}
