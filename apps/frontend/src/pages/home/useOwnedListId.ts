import { useSyncExternalStore } from "react";
import { latestOwnedListId } from "#/lib/ownerTokens.ts";

// Tokens are only read here, so there is no change to listen to.
const subscribe = () => () => {};

/**
 * The List this browser can edit, or null if none. Undefined until known: the
 * server cannot see browser storage, so the answer only arrives on hydration.
 */
export function useOwnedListId(): string | null | undefined {
	return useSyncExternalStore(
		subscribe,
		() => latestOwnedListId() ?? null,
		() => undefined,
	);
}
