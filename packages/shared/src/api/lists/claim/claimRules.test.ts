import { describe, expect, test } from "bun:test";
import { validateEmail, validateUsername } from "./claimRules.ts";

describe("validateEmail", () => {
	test.each([
		"",
		"   ",
	])("flags %p as email_empty", (value) => {
		expect(validateEmail(value)).toBe("email_empty");
	});

	test.each([
		"foo@",
		"no-at-sign",
		`${"a".repeat(250)}@b.com`,
	])("flags %p as email_invalid", (value) => {
		expect(validateEmail(value)).toBe("email_invalid");
	});

	// Anything that is not exactly one bare address. A separator before the only
	// `@` counts too: a mail library reads `a,b@example.com` as `b@example.com`.
	test.each([
		"a@example.com, b@example.org",
		"a,b@example.com",
		"a;b@example.com",
		"a b@example.com",
		"a@b@example.com",
		"Name <me@example.com>",
		"<me@example.com>",
		"me@example.com (Name)",
		"group:me@example.com",
		".me@example.com",
	])("flags %p as email_invalid, not being one bare address", (value) => {
		expect(validateEmail(value)).toBe("email_invalid");
	});

	test.each([
		"me@example.com",
		"first.last+games@mail.my-site.co.uk",
		"o'brien_99@example.com",
		"élodie@société.fr",
		"  me@example.com  ",
	])("accepts the ordinary address %p", (value) => {
		expect(validateEmail(value)).toBeUndefined();
	});
});

describe("validateUsername", () => {
	test.each([
		"",
		"   ",
	])("flags %p as username_empty", (value) => {
		expect(validateUsername(value)).toBe("username_empty");
	});

	test("flags a trimmed length < 2 as username_too_short", () => {
		expect(validateUsername(" a ")).toBe("username_too_short");
	});

	test("flags a trimmed length > 30 as username_too_long", () => {
		expect(validateUsername(`  ${"x".repeat(31)}  `)).toBe("username_too_long");
	});

	test("accepts a 2..30 char username after trimming", () => {
		expect(validateUsername("  Paulin ")).toBeUndefined();
	});
});
