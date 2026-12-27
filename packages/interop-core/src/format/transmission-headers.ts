/**
 * The headers that only tell of one transmission: when it was sent and how its bytes travelled. A
 * saved answer carries them and they say nothing of the contract.
 */
const OF_TRANSMISSION = new Set([
    'connection',
    'content-encoding',
    'content-length',
    'date',
    'keep-alive',
    'transfer-encoding',
]);

export function isTransmissionHeader(name: string): boolean {
    return OF_TRANSMISSION.has(name.toLowerCase());
}
