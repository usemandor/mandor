import type { MqttLastWill } from '@mandor/schema';

/** What each field of the last will shows, a default where nobody wrote. */
export function shownWill({
    delaySeconds = 0,
    payload = '',
    qos = 0,
    retain = false,
    topic = '',
}: Partial<MqttLastWill> = {}) {
    return { delaySeconds, payload, qos: String(qos), retain, topic };
}
