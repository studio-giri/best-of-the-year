import { cleanup, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { act } from "react";
import { hydrateRoot } from "react-dom/client";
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
		params: {
			listId: string;
		};
		children: React.ReactNode;
	}) => <a href={to.replace("$listId", params.listId)}>{children}</a>,
}));

vi.mock("./useList.query.ts", () => ({
	useList: () => ({
		data: {
			username: "the-username",
			items: [],
		},
	}),
}));

import { ListPage } from "./ListPage.tsx";

function page(listId: string): ReactElement {
	return (
		<LanguageProvider initialLanguage="en">
			<ListPage listId={listId} />
		</LanguageProvider>
	);
}

function editLink() {
	return screen.queryByRole("link", {
		name: "Edit my list",
	});
}

afterEach(() => {
	cleanup();
	document.body.innerHTML = "";
	window.localStorage.clear();
});

function shareButton() {
	return screen.queryByRole("button", {
		name: "Share my list",
	});
}

describe("ListPage share link", () => {
	test("is offered only when this browser holds edit access", () => {
		render(page("list-1"));
		expect(shareButton()).toBeNull();
		cleanup();

		setOwnerToken("list-1", "stored-token");
		render(page("list-1"));
		expect(shareButton()).toBeTruthy();
	});
});

describe("ListPage edit link", () => {
	test("leads to the editor when this browser holds edit access", () => {
		setOwnerToken("list-1", "stored-token");
		render(page("list-1"));

		expect(editLink()?.getAttribute("href")).toBe("/list/list-1/edit");
	});

	test("is absent when this browser holds no edit access", () => {
		render(page("list-1"));

		expect(editLink()).toBeNull();
	});

	test("is absent when this browser only owns a different list", () => {
		setOwnerToken("list-2", "stored-token");
		render(page("list-1"));

		expect(editLink()).toBeNull();
	});

	test("is left out of the server's HTML, then appears without a mismatch", async () => {
		setOwnerToken("list-1", "stored-token");
		const container = document.createElement("div");
		document.body.append(container);
		container.innerHTML = renderToString(page("list-1"));
		expect(editLink()).toBeNull();

		// A hydration mismatch is reported as a recoverable error.
		const onRecoverableError = vi.fn();
		const root = await act(async () =>
			hydrateRoot(container, page("list-1"), {
				onRecoverableError,
			}),
		);

		expect(editLink()).toBeTruthy();
		expect(onRecoverableError).not.toHaveBeenCalled();
		act(() => root.unmount());
	});
});
