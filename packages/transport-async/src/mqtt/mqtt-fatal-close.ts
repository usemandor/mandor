/**
 * The codes another attempt with the same settings only repeats. Those of a 3.1.1 CONNACK are
 * under 16; a 3.1.1 broker says nothing when it hangs up later, so only MQTT 5 names the rest.
 */
const FATAL: ReadonlySet<number> = new Set([
    // The version, the client id or the credentials are not taken.
    1, 2, 4, 5, 132, 133, 134, 135, 140,
    // The broker bans this client, or sends it somewhere else.
    138, 156, 157,
    // Another connection took over the client id: dialing again would throw it out in turn.
    142,
    // A packet past the cap is most often kept by the broker, and would arrive again.
    149,
]);

export function isFatalMqttClose(code: number): boolean {
    return FATAL.has(code);
}
