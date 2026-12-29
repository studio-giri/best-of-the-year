import { Option, Result } from "effect";
import { IpNetwork, NetAddress } from "effect/net";

const IPV6_PREFIX_LENGTH = 64;

/** Unreadable addresses are counted together, so none of them escapes a limit. */
const UNKNOWN_NETWORK = "unknown";

/**
 * The network a client address is counted under: the IPv4 address itself, or the
 * /64 block of an IPv6 address, because one person usually controls a whole /64.
 */
export function clientNetwork(remoteAddress: Option.Option<string>): string {
	const parsed = NetAddress.ipFromString(
		Option.getOrElse(remoteAddress, () => ""),
	);
	if (Result.isFailure(parsed)) {
		return UNKNOWN_NETWORK;
	}

	// A dual-stack socket reports IPv4 clients as `::ffff:1.2.3.4`
	const address = NetAddress.toCanonical(parsed.success);
	return NetAddress.isIpv4Address(address)
		? NetAddress.formatIp(address)
		: IpNetwork.format(
				IpNetwork.fromAddressUnsafe(address, IPV6_PREFIX_LENGTH),
			);
}
