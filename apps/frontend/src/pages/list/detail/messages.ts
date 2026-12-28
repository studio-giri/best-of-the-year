import { defineMessages } from "#/lib/language/defineMessages.ts";

// List-detail copy, per Language.
export const detailMessages = defineMessages({
	en: {
		notFound: "List not found",
		notFoundMalformed: "List not found: the URL is malformed",
		// The "By <Username>" byline prefix.
		by: "By",
		editMyList: "Edit my list",
		pageTitle: (username: string) => `${username}'s games of the year`,
		pageDescription: (username: string) =>
			`The best game of each year, picked by ${username}.`,
	},
	fr: {
		notFound: "Liste introuvable",
		notFoundMalformed: "Liste introuvable : l'URL est incorrecte",
		by: "Par",
		editMyList: "Modifier ma liste",
		pageTitle: (username: string) => `Les jeux de l'année, par ${username}`,
		pageDescription: (username: string) =>
			`Le meilleur jeu de chaque année, choisi par ${username}.`,
	},
});
