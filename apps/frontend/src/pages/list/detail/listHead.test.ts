import { expect, test } from "vitest";
import { listHead } from "./listHead.ts";

test("names the list's username, in the reader's Language", () => {
	expect(
		listHead({
			username: "Paulin",
			language: "en",
		}).meta,
	).toContainEqual({
		title: "Paulin's games of the year",
	});
	expect(
		listHead({
			username: "Paulin",
			language: "fr",
		}).meta,
	).toContainEqual({
		property: "og:title",
		content: "Les jeux de l'année, par Paulin",
	});
});
