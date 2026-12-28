import type { List } from "@boty/shared/api/lists/List.schema";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
	createMemoryHistory,
	createRootRoute,
	createRoute,
	createRouter,
	Outlet,
	RouterProvider,
} from "@tanstack/react-router";
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
} from "@testing-library/react";
import { Effect } from "effect";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { LanguageProvider } from "#/lib/language/LanguageProvider.tsx";

const findByIdMock = vi.fn();
vi.mock("#/lib/api/client.ts", () => ({
	client: {
		lists: {
			findById: () => findByIdMock(),
		},
	},
}));

import { listQueryOptions } from "#/lib/api/listQueryOptions.ts";
import { ListEditPage } from "./ListEditPage.tsx";

function listHolding(items: List["items"]): List {
	return {
		id: "list-1",
		username: "the-username",
		updatedAt: new Date(2026, 6, 26),
		items,
	};
}

/** The editor beside the public view, in a real router so the link navigates. */
async function renderEditor(queryClient = new QueryClient()) {
	const rootRoute = createRootRoute({
		component: () => (
			<QueryClientProvider client={queryClient}>
				<LanguageProvider initialLanguage="en">
					<Outlet />
				</LanguageProvider>
			</QueryClientProvider>
		),
	});
	const editRoute = createRoute({
		getParentRoute: () => rootRoute,
		path: "/list/$listId/edit",
		component: () => <ListEditPage listId="list-1" />,
	});
	const publicRoute = createRoute({
		getParentRoute: () => rootRoute,
		path: "/list/$listId",
		component: () => <p>Public view</p>,
	});
	const router = createRouter({
		routeTree: rootRoute.addChildren([
			editRoute,
			publicRoute,
		]),
		history: createMemoryHistory({
			initialEntries: [
				"/list/list-1/edit",
			],
		}),
	});

	render(<RouterProvider router={router} />);
	await screen.findByLabelText("Best game of 2011");
	return router;
}

async function followPublicLink() {
	await act(async () => {
		fireEvent.click(
			screen.getByRole("link", {
				name: "View my list",
			}),
		);
	});
}

const confirmMock = vi.fn();

beforeEach(() => {
	confirmMock.mockReset();
	findByIdMock.mockReset();
	findByIdMock.mockReturnValue(Effect.succeed(listHolding([])));
	vi.stubGlobal("confirm", confirmMock);
});

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
});

describe("ListEditPage public view link", () => {
	test("opens the public view without asking when nothing is unsaved", async () => {
		const router = await renderEditor();

		await followPublicLink();

		expect(confirmMock).not.toHaveBeenCalled();
		expect(router.state.location.pathname).toBe("/list/list-1");
		expect(screen.getByText("Public view")).toBeTruthy();
	});

	test("asks first when a year is unsaved, and cancelling stays", async () => {
		const router = await renderEditor();
		confirmMock.mockReturnValue(false);
		const field = screen.getByLabelText("Best game of 2011");
		fireEvent.change(field, {
			target: {
				value: "Portal 2",
			},
		});

		await followPublicLink();

		expect(confirmMock).toHaveBeenCalledWith(
			"You have 1 unsaved entry. Leave anyway?",
		);
		expect(router.state.location.pathname).toBe("/list/list-1/edit");
		expect(field).toHaveProperty("value", "Portal 2");
	});
});

describe("ListEditPage share link", () => {
	test("copies the public view's address, not the editor's", async () => {
		const writeText = vi.fn().mockResolvedValue(undefined);
		vi.stubGlobal("navigator", {
			clipboard: {
				writeText,
			},
		});
		await renderEditor();

		await act(async () => {
			fireEvent.click(
				screen.getByRole("button", {
					name: "Share my list",
				}),
			);
		});

		expect(writeText).toHaveBeenCalledWith(
			`${window.location.origin}/list/list-1`,
		);
	});
});

describe("ListEditPage opened over a cached list", () => {
	test("starts from the list as the server holds it now", async () => {
		// The public view cached the list before another browser added 2012.
		const queryClient = new QueryClient();
		queryClient.setQueryData(
			listQueryOptions("list-1").queryKey,
			listHolding([]),
		);
		findByIdMock.mockReturnValue(
			Effect.succeed(
				listHolding([
					{
						id: "item-2012",
						year: 2012,
						name: "Journey",
					},
				]),
			),
		);

		await renderEditor(queryClient);

		expect(screen.getByLabelText("Best game of 2012")).toHaveProperty(
			"value",
			"Journey",
		);
	});
});
