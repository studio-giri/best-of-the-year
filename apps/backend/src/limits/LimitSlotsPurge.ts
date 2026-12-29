import { Effect, Layer, Schedule } from "effect";
import { purgeLimitSlots } from "./purgeLimitSlots.ts";

/**
 * Purge at startup, then every 5 minutes for as long as the server runs. A timer
 * is needed because IP addresses must go even when no request comes in. A failed
 * pass is logged and the next one catches up.
 */
export const LimitSlotsPurgeLive = Layer.effectDiscard(
	purgeLimitSlots.pipe(
		Effect.catchCause((cause) =>
			Effect.logError("Could not purge limit slots", cause),
		),
		Effect.repeat(Schedule.spaced("5 minutes")),
		Effect.forkScoped,
	),
);
