import type { Language } from "@boty/shared/language/Language.schema";
import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, test, vi } from "vitest";
import { LanguageProvider } from "#/lib/language/LanguageProvider.tsx";
import { setOwnerToken } from "#/lib/ownerTokens.ts";

vi.mock("@tanstack/react-router", () => ({
	Link: ({
		to,
		params,
		children,
	}: {
		to: string;
		params?: {
			listId: string;
		};
		children: ReactNode;
	}) => <a href={to.replace("$listId", params?.listId ?? "")}>{children}</a>,
}));

import { HomePage } from "./HomePage.tsx";

function page(language: Language = "en") {
	return (
		<LanguageProvider initialLanguage={language}>
			<HomePage />
		</LanguageProvider>
	);
}

/** Every link on the page, as label → address. */
function links() {
	return Object.fromEntries(
		screen.getAllByRole("link").map((link) => [
			link.textContent,
			link.getAttribute("href"),
		]),
	);
}

afterEach(() => {
	cleanup();
	window.localStorage.clear();
});

describe("HomePage", () => {
	test("offers a newcomer to create a list, or get back to one", () => {
		render(page());

		expect(
			screen.getByText(
				"Pick your best game of each year, and share your list.",
			),
		).toBeTruthy();
		expect(links()).toEqual({
			"Create my list": "/list/claim",
			"Already have a list? Get back to it": "/recover/request",
		});
	});

	test("offers an owner only to edit their list", () => {
		setOwnerToken("list-1", "stored-token");
		render(page());

		expect(links()).toEqual({
			"Edit my list": "/list/list-1/edit",
		});
	});

	test("reads in French", () => {
		render(page("fr"));

		expect(links()).toHaveProperty("Créer ma liste", "/list/claim");
	});

	test("hides the actions in the server's HTML, where ownership is unknown", () => {
		const container = document.createElement("div");
		container.innerHTML = renderToString(page());

		expect(container.querySelector("a")?.closest(".invisible")).toBeTruthy();
	});
});
