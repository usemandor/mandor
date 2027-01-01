/** Whether the server answered with the receipt asked for. */
export type Confirmation = { confirmed: boolean };

/** The answer to a message that waits for one. */
export type Acknowledgement = {
    /** The id the server gave the message. */
    messageId: string;
    /** The subscription that brought it, when the message named one. */
    subscription?: number | undefined;
    /** NACK: the message is turned down. */
    refuse?: boolean | undefined;
    transaction?: string | undefined;
};

export type TransactionStep = {
    action: 'begin' | 'commit' | 'abort';
    transaction: string;
};

/** What only a STOMP connection can be asked, besides sending and subscribing. */
export type StompOperations = {
    acknowledge(acknowledgement: Acknowledgement): Promise<Confirmation>;
    transaction(step: TransactionStep): Promise<Confirmation>;
};
