const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)';
const LINUX = 'Mozilla/5.0 (X11; Linux x86_64)';
const PHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X)';
const BLINK = 'AppleWebKit/537.36 (KHTML, like Gecko)';
const CHROME = `${BLINK} Chrome/141.0.0.0 Safari/537.36`;
const WEBKIT = 'AppleWebKit/605.1.15 (KHTML, like Gecko)';

/** Browsers of today, as they announce themselves. */
export const USER_AGENTS: readonly string[] = [
    `${WINDOWS} ${CHROME}`,
    `${MAC} ${CHROME}`,
    `${LINUX} ${CHROME}`,
    `${WINDOWS} ${CHROME} Edg/141.0.0.0`,
    `${MAC} ${WEBKIT} Version/26.0 Safari/605.1.15`,
    `${PHONE} ${WEBKIT} Version/26.0 Mobile/15E148 Safari/604.1`,
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:143.0) Gecko/20100101 Firefox/143.0',
    'Mozilla/5.0 (X11; Linux x86_64; rv:143.0) Gecko/20100101 Firefox/143.0',
    'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36',
];
