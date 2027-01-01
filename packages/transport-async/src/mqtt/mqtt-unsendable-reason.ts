/** Why something was refused before a byte of it left. */
export type MqttUnsendableReason =
    | 'password-without-username'
    | 'client-id-required'
    | 'keepalive'
    | 'will-topic'
    | 'topic'
    | 'qos'
    | 'retain'
    | 'packet-size'
    | 'receive-maximum'
    | 'client-refused';
