import { Api } from "@boty/shared/api/Api";
import { HttpApiBuilder } from "effect/http-api";
import { clientNetwork } from "../network/clientNetwork.ts";
import { claimList } from "./claim/claimList.handler.ts";
import { findListById } from "./find/findListById.handler.ts";
import { saveListItems } from "./items/saveListItems.handler.ts";
import { consumeRecovery } from "./recovery/consumeRecovery.handler.ts";
import { requestRecovery } from "./recovery/requestRecovery.handler.ts";

export const HttpListsLive = HttpApiBuilder.group(Api, "lists", (handlers) =>
	handlers
		.handle("findById", ({ params }) => findListById(params.id))
		.handle("saveItems", ({ params, headers, payload }) =>
			saveListItems({
				listId: params.id,
				authorization: headers.authorization,
				body: payload,
			}),
		)
		.handle("claim", ({ payload, request }) =>
			claimList(payload, clientNetwork(request.remoteAddress)),
		)
		.handle("requestRecovery", ({ payload, request }) =>
			requestRecovery(payload, clientNetwork(request.remoteAddress)),
		)
		.handle("consumeRecovery", ({ payload }) => consumeRecovery(payload)),
);
