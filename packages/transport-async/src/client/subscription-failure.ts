/** Why a broker does not have the subscription asked for, as far as this side knows. */
export type SubscriptionFailure =
    /** The broker said no. */
    | 'refused'
    /** The line went before the answer: nobody knows what the broker did. */
    | 'connection-lost'
    /** No answer came in time. */
    | 'timeout'
    /** No broker takes it: nothing was sent. */
    | 'invalid'
    /** This broker or this version does not take it: nothing was sent. */
    | 'unsupported';
