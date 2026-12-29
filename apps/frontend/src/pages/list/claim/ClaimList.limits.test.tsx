import { NetworkLimitReached } from "@boty/shared/api/lists/NetworkLimitReached.error";
import type { Language } from "@boty/shared/language/Language.schema";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { LanguageProvider } from "#/lib/language/LanguageProvider.tsx";

const mutateAsyncMock = vi.fn();
vi.mock("./useClaimList.mutation.ts", () => ({
	useClaimList: () => ({
		mutateAsync: mutateAsyncMock,
		isPending: false,
	}),
}));
vi.mock("@tanstack/react-router", () => ({
	useNavigate: () => vi.fn(),
	Link: ({ children }: { children: ReactNode }) => <a href="/">{children}</a>,
}));

import { ClaimList } from "./ClaimList.tsx";

afterEach(() => {
	cleanup();
});

const cases: ReadonlyArray<
	[
		Language,
		RegExp,
	]
> = [
	[
		"en",
		/too many requests from your network.*in an hour/,
	],
	[
		"fr",
		/trop de demandes depuis ton réseau.*dans une heure/,
	],
];

test.each(
	cases,
)("explains the network limit in %s and keeps what was typed", async (language, message) => {
	mutateAsyncMock.mockRejectedValue(new NetworkLimitReached());
	render(
		<LanguageProvider initialLanguage={language}>
			<ClaimList />
		</LanguageProvider>,
	);
	const [username, email] = screen.getAllByRole<HTMLInputElement>("textbox");
	if (!username || !email) {
		throw new Error("expected the username and email fields");
	}
	fireEvent.change(username, {
		target: {
			value: "MyUsername",
		},
	});
	fireEvent.change(email, {
		target: {
			value: "me@example.com",
		},
	});
	fireEvent.click(screen.getByRole("button"));

	expect((await screen.findByRole("alert")).textContent).toMatch(message);
	expect(username.value).toBe("MyUsername");
	expect(email.value).toBe("me@example.com");
});
