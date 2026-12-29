import { validateEmail } from "@boty/shared/api/lists/claim/claimRules";
import { NetworkLimitReached } from "@boty/shared/api/lists/NetworkLimitReached.error";
import { RecoveryLinksAlreadySent } from "@boty/shared/api/lists/recover/RecoveryLinksAlreadySent.error";
import { RecoveryRejected } from "@boty/shared/api/lists/recover/RecoveryRejected.error";
import type { RequestRecoveryBody } from "@boty/shared/api/lists/recover/RequestRecoveryBody.schema";
import type { RequestRecoveryResponse } from "@boty/shared/api/lists/recover/RequestRecoveryResponse.schema";
import { sql } from "drizzle-orm";
import { Effect } from "effect";
import { PgDrizzle } from "../../db/PgDrizzle.ts";
import { listsTable } from "../../db/schema/lists.table.ts";
import { Env } from "../../env.ts";
import { releaseLimitSlots } from "../../limits/releaseLimitSlots.ts";
import { takeLimitSlot } from "../../limits/takeLimitSlot.ts";
import { Mailer } from "../../mailer/Mailer.ts";
import { coerceLanguage } from "./coerceLanguage.ts";
import { countRecoveryEmail } from "./countRecoveryEmail.ts";
import { issueRecoveryToken } from "./recoveryToken.service.ts";

/**
 * Request recovery by email: validate the email (first failure wins, before any
 * lookup runs), then look up the list it backs. A match issues a recovery
 * link and emails it; a miss is refused as `email_unknown` — a mistyped address
 * the person corrects in place. The response never echoes the submitted email
 * nor the raw token.
 *
 * The emails sent to one address, and those requested from one `network`, are
 * limited (ADR-004).
 */
export function requestRecovery(
	body: RequestRecoveryBody,
	network: string,
): Effect.Effect<
	RequestRecoveryResponse,
	RecoveryRejected | RecoveryLinksAlreadySent | NetworkLimitReached,
	PgDrizzle | Env | Mailer
> {
	return Effect.gen(function* () {
		// Reuse the same email validation used at claim time, so rejection codes
		// and messages match across both flows. Refuse before any lookup runs.
		const trimmedEmail = body.email.trim();
		const emailErrorCode = validateEmail(trimmedEmail);
		if (emailErrorCode) {
			return yield* Effect.fail(
				new RecoveryRejected({
					code: emailErrorCode,
				}),
			);
		}

		// Match case and whitespace insensitively against the same
		// lower(trim(email)) expression the unique index is built on.
		const db = yield* PgDrizzle;
		const matches = yield* db
			.select({
				id: listsTable.id,
				email: listsTable.email,
			})
			.from(listsTable)
			.where(
				sql`lower(trim(${listsTable.email})) = ${trimmedEmail.toLowerCase()}`,
			)
			.pipe(Effect.orDie);

		const list = matches[0];
		if (!list) {
			// No list backs this email: the address is mistyped. Refuse it as an
			// email rejection, the same shape as a malformed one, so the form shows
			// the reason inline and the person fixes it without leaving.
			return yield* Effect.fail(
				new RecoveryRejected({
					code: "email_unknown",
				}),
			);
		}

		// The email follows the reader's current Language, carried in the request
		// body and coerced with an English fallback.
		const language = coerceLanguage(body.language);

		// Issue a fresh single-use link (stored hashed) and email the raw token in
		// an absolute URL built from the configured frontend origin.
		const env = yield* Env;
		const mailer = yield* Mailer;
		const sendLink = Effect.gen(function* () {
			const rawToken = yield* issueRecoveryToken(list.id);
			yield* mailer.sendOwnerLink({
				// The stored address, never the typed one: two different addresses can
				// lowercase to the same text
				to: list.email,
				url: `${env.appBaseUrl}/recover/consume/${rawToken}`,
				language,
			});
		});

		// Take the slots before sending, so parallel requests cannot pass a limit, and
		// give them back if the send fails. Uninterruptible: hanging up mid-send must
		// not give back the slots of an email that still goes out.
		yield* Effect.gen(function* () {
			const slotIds = yield* takeRecoverySlots(list.id, network);
			yield* sendLink.pipe(Effect.onError(() => releaseLimitSlots(slotIds)));
			yield* countRecoveryEmail;
		}).pipe(Effect.uninterruptible);

		return {
			outcome: "sent",
		};
	});
}

/**
 * Take a slot for the address, then one for the network, or neither. The address
 * comes first because its message is the more useful one when both limits are reached.
 */
function takeRecoverySlots(listId: string, network: string) {
	return Effect.gen(function* () {
		const db = yield* PgDrizzle;
		return yield* db
			.transaction((tx) =>
				Effect.all([
					// An email backs one list, so the list's id stands for the address
					// however it was typed, and the address is not stored again.
					takeLimitSlot(tx, {
						limitName: "recovery_emails_per_address",
						subject: listId,
					}),
					takeLimitSlot(tx, {
						limitName: "recovery_emails_per_network",
						subject: network,
					}),
				]),
			)
			.pipe(
				Effect.catchTag("SqlError", Effect.die),
				Effect.catchTag("LimitReached", ({ limitName }) =>
					Effect.fail(
						limitName === "recovery_emails_per_address"
							? new RecoveryLinksAlreadySent()
							: new NetworkLimitReached(),
					),
				),
			);
	});
}
