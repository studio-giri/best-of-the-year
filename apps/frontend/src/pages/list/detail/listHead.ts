import type { Language } from "@boty/shared/language/Language.schema";
import { detailMessages } from "./messages.ts";

/** The page title and link preview of a List's public view. */
export function listHead(args: { username: string; language: Language }) {
	const messages = detailMessages[args.language];
	const title = messages.pageTitle(args.username);
	const description = messages.pageDescription(args.username);

	return {
		meta: [
			{
				title,
			},
			{
				name: "description",
				content: description,
			},
			{
				property: "og:title",
				content: title,
			},
			{
				property: "og:description",
				content: description,
			},
		],
	};
}
