import { domainToASCII } from "node:url";
import { validateEmail } from "@boty/shared/api/lists/claim/claimRules";
import { Effect } from "effect";

/**
 * Trim and validate a typed email, and put its domain in the ASCII form mail is
 * delivered to: "ｇmail.com" and "gmail.com" are one inbox, so they must be one
 * address. Fails with the rejection code.
 */
export function readEmail(typed: string) {
	return Effect.gen(function* () {
		// Refuse a malformed address as typed: converting could make it look valid
		const trimmed = typed.trim();
		const typedError = validateEmail(trimmed);
		if (typedError) {
			return yield* Effect.fail(typedError);
		}

		// Validate again, as the ASCII form can be longer, or empty for an impossible domain
		const domainStart = trimmed.lastIndexOf("@") + 1;
		const email =
			trimmed.slice(0, domainStart) + domainToASCII(trimmed.slice(domainStart));
		const convertedError = validateEmail(email);
		if (convertedError) {
			return yield* Effect.fail(convertedError);
		}
		return email;
	});
}
