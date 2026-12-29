import { Api } from "@boty/shared/api/Api";
import { BunHttpServer } from "@effect/platform-bun";
import { Config, Layer } from "effect";
import { HttpRouter, HttpServer } from "effect/http";
import { HttpApiSwagger } from "effect/http-api";
import { PgClientLive } from "./db/PgClient.ts";
import { PgDrizzleLive } from "./db/PgDrizzle.ts";
import { Env } from "./env.ts";
import { HttpApiHandlersLive } from "./http.ts";
import { LimitSlotsPurgeLive } from "./limits/LimitSlotsPurge.ts";
import { Mailer } from "./mailer/Mailer.ts";
import { TrustedProxiesLive } from "./network/TrustedProxies.ts";

const DbLive = PgClientLive.pipe(Layer.provide(Env.Live));

/**
 * Handler dependencies are request-scoped in v4's HttpRouter, so they are
 * provided with HttpRouter.provideRequest rather than Layer.provide: PgDrizzle
 * (the per-request DB handle), plus Env (config) and Mailer (email seam) that
 * the recovery handler reads. The PgClient DbLive backs PgDrizzle as a regular
 * (global) layer.
 */
const ApiLive = HttpApiHandlersLive.pipe(
	HttpRouter.provideRequest(
		Layer.mergeAll(PgDrizzleLive, Env.Live, Mailer.Live),
	),
	Layer.provide(DbLive),
);

/**
 * Everything the server runs: the typed API handlers, the Swagger UI, the
 * trusted-proxy and CORS middleware, and the background purge of limit slots.
 * Request logging is enabled by default in v4's HttpRouter.serve.
 */
const AppLive = Layer.mergeAll(
	ApiLive,
	TrustedProxiesLive.pipe(Layer.provide(Env.Live)),
	LimitSlotsPurgeLive.pipe(Layer.provide(PgDrizzleLive), Layer.provide(DbLive)),
	HttpApiSwagger.layer(Api),
	HttpRouter.cors(),
);

export const Server = HttpRouter.serve(AppLive).pipe(
	HttpServer.withLogAddress,
	Layer.provide(
		BunHttpServer.layerConfig({
			// Listen port is declared and overridable via PORT (default 3000)
			port: Config.withDefault(Config.Number("PORT"), 3000),
		}),
	),
);
