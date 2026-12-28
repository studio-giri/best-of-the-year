import { defineMessages } from "#/lib/language/defineMessages.ts";

// List-detail copy, per Language.
export const detailMessages = defineMessages({
	en: {
		notFound: "List not found",
		notFoundMalformed: "List not found: the URL is malformed",
		// The "By <Username>" byline prefix.
		by: "By",
		editMyList: "Edit my list",
	},
	fr: {
		notFound: "Liste introuvable",
		notFoundMalformed: "Liste introuvable : l'URL est incorrecte",
		by: "Par",
		editMyList: "Modifier ma liste",
	},
});
