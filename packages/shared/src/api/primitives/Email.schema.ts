import { Schema } from "effect";

/**
 * Exactly one bare address: `local@domain.tld`, letters of any script allowed.
 * Mail libraries read a recipient as an address list, so only characters with
 * no meaning in that syntax are accepted (no comma, bracket, quote, space…),
 * and no leading dot, which they read as no recipient at all.
 */
export const Email = Schema.String.pipe(
	Schema.check(
		Schema.isPattern(
			/^(?!\.)[\p{L}\p{M}\p{N}.!#$%&'*+/=?^_`{|}~-]+@[\p{L}\p{M}\p{N}-]+(?:\.[\p{L}\p{M}\p{N}-]+)+$/u,
		),
	),
);
