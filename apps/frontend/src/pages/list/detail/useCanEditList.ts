import { useSyncExternalStore } from "react";
import { hasOwnerToken } from "#/lib/ownerTokens.ts";

// Tokens are only read here, so there is no change to listen to.
const subscribe = () => () => {};

/**
 * Whether this browser holds edit access to a List. False on the server, which
 * cannot see browser storage, then settled once on hydration.
 */
export function useCanEditList(listId: string): boolean {
	return useSyncExternalStore(
		subscribe,
		() => hasOwnerToken(listId),
		() => false,
	);
}
