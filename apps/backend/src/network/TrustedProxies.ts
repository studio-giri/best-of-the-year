import { Effect } from "effect";
import { HttpMiddleware, HttpRouter } from "effect/http";
import { Env } from "../env.ts";

/**
 * Resolve the client address behind the configured proxies. `X-Forwarded-For` is
 * read only when the socket peer is one of them, and from the right, so an address
 * the client wrote in it is never used.
 */
export const TrustedProxiesLive = HttpRouter.middleware(
	Effect.gen(function* () {
		const { trustedProxies } = yield* Env;
		return HttpMiddleware.xForwardedHeaders({
			trustedProxies,
		});
	}),
	{
		global: true,
	},
);
