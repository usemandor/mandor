/** The versions of the protocol this client speaks, oldest first, as a greeting offers them. */
export const STOMP_VERSIONS = ['1.0', '1.1', '1.2'] as const;

export type StompVersion = (typeof STOMP_VERSIONS)[number];

export function isStompVersion(value: string): value is StompVersion {
    return (STOMP_VERSIONS as readonly string[]).includes(value);
}
