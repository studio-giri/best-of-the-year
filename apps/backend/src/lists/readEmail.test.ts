import { describe, expect, test } from "bun:test";
import { Effect } from "effect";
import { readEmail } from "./readEmail.ts";

const read = (typed: string) => Effect.runSync(readEmail(typed));
const rejection = (typed: string) =>
	Effect.runSync(Effect.flip(readEmail(typed)));

describe("readEmail", () => {
	test("gives every spelling of a domain the same address", () => {
		expect(read("ana@ｇmail.com")).toBe("ana@gmail.com");
		expect(read("ana@𝐠mail.com")).toBe("ana@gmail.com");
		expect(read("ana@bücher.de")).toBe("ana@xn--bcher-kva.de");
		expect(read("ana@xn--bcher-kva.de")).toBe("ana@xn--bcher-kva.de");
	});

	test("trims, and leaves the part before the @ as typed", () => {
		expect(read("  Ana+Été@x.com ")).toBe("Ana+Été@x.com");
	});

	test("refuses an address that is malformed or too long once converted", () => {
		expect(rejection(" ")).toBe("email_empty");
		expect(rejection("ana@x")).toBe("email_invalid");
		expect(rejection(`ana@${"é.".repeat(120)}com`)).toBe("email_invalid");
	});
});
