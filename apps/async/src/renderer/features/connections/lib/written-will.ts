import type { MqttLastWill } from '@mandor/schema';

/** The will after one change of a row; none when neither a topic nor a payload is written. */
export function writtenWill(
    held: MqttLastWill | undefined,
    part: Partial<MqttLastWill>,
): MqttLastWill | undefined {
    const will: MqttLastWill = { topic: '', payload: '', ...held, ...part };

    return will.topic === '' && will.payload === '' ? undefined : will;
}
