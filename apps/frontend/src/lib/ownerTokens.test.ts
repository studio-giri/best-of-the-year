import { afterEach, describe, expect, test, vi } from "vitest";
import {
	getOwnerToken,
	hasOwnerToken,
	latestOwnedListId,
	OwnerTokenNotStored,
	setOwnerToken,
} from "./ownerTokens.ts";

afterEach(() => {
	window.localStorage.clear();
	vi.restoreAllMocks();
});

describe("ownerTokens", () => {
	test("round-trips a token through localStorage", () => {
		setOwnerToken("list-1", "secret-token");
		expect(getOwnerToken("list-1")).toBe("secret-token");
		expect(hasOwnerToken("list-1")).toBe(true);
	});

	test("reports no access for an unknown list", () => {
		expect(getOwnerToken("never-claimed")).toBeUndefined();
		expect(hasOwnerToken("never-claimed")).toBe(false);
	});

	test("keeps tokens for several lists independently", () => {
		setOwnerToken("a", "token-a");
		setOwnerToken("b", "token-b");
		expect(getOwnerToken("a")).toBe("token-a");
		expect(getOwnerToken("b")).toBe("token-b");
	});

	test("names the list whose access was gained last, even when regained", () => {
		expect(latestOwnedListId()).toBeUndefined();
		setOwnerToken("a", "token-a");
		setOwnerToken("b", "token-b");
		expect(latestOwnedListId()).toBe("b");
		setOwnerToken("a", "token-a2");
		expect(latestOwnedListId()).toBe("a");
	});

	test("tolerates corrupt storage by reporting no access", () => {
		window.localStorage.setItem("boty:owner-tokens", "not json{");
		expect(hasOwnerToken("a")).toBe(false);
	});

	// Valid JSON of the wrong shape (e.g. tampering, or a stale format) must not
	// be trusted as a token map.
	test("rejects a map whose values are not strings", () => {
		window.localStorage.setItem(
			"boty:owner-tokens",
			JSON.stringify({
				a: 123,
			}),
		);
		expect(hasOwnerToken("a")).toBe(false);
		expect(getOwnerToken("a")).toBeUndefined();
	});

	// A failed write (quota exceeded, storage blocked) follows a claim that has
	// already succeeded, so it surfaces as a typed OwnerTokenNotStored — letting
	// the caller treat it as terminal rather than a transient, retryable failure.
	test("raises OwnerTokenNotStored when the write fails", () => {
		vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
			throw new DOMException("quota exceeded", "QuotaExceededError");
		});
		vi.spyOn(console, "error").mockImplementation(() => {});

		expect(() => setOwnerToken("list-1", "secret-token")).toThrow(
			OwnerTokenNotStored,
		);
	});
});
