/** How far back actions are counted, for every limit. */
export const LIMIT_WINDOW_MS = 60 * 60 * 1000;

/**
 * How many actions each limit allows within the window. The per-network values
 * are loose on purpose: a campus or a mobile operator can share one IP address.
 */
export const limits = {
	recovery_emails_per_address: 3,
	recovery_emails_per_network: 20,
	lists_created_per_network: 100,
} as const;

export type LimitName = keyof typeof limits;
