import { describe, expect, test } from "bun:test";
import { Option } from "effect";
import { clientNetwork } from "./clientNetwork.ts";

describe("clientNetwork", () => {
	test.each([
		[
			"203.0.113.7",
			"203.0.113.7",
			"an IPv4 address stands for itself",
		],
		[
			"::ffff:203.0.113.7",
			"203.0.113.7",
			"an IPv4 client on a dual-stack socket is still IPv4",
		],
		[
			"2001:db8:1:2:aaaa:bbbb:cccc:dddd",
			"2001:db8:1:2::/64",
			"an IPv6 address stands for its /64",
		],
		[
			"not-an-address",
			"unknown",
			"unreadable addresses are counted together",
		],
	])("%p is counted as %p (%s)", (address, network) => {
		expect(clientNetwork(Option.some(address))).toBe(network);
	});

	test("counts requests without an address together", () => {
		expect(clientNetwork(Option.none())).toBe("unknown");
	});
});
