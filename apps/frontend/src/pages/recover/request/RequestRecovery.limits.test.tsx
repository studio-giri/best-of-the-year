import { NetworkLimitReached } from "@boty/shared/api/lists/NetworkLimitReached.error";
import { RecoveryLinksAlreadySent } from "@boty/shared/api/lists/recover/RecoveryLinksAlreadySent.error";
import type { Language } from "@boty/shared/language/Language.schema";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { LanguageProvider } from "#/lib/language/LanguageProvider.tsx";

const mutateAsyncMock = vi.fn();
vi.mock("./useRequestRecovery.mutation.ts", () => ({
	useRequestRecovery: () => ({
		mutateAsync: mutateAsyncMock,
		isPending: false,
	}),
}));

import { RequestRecovery } from "./RequestRecovery.tsx";

afterEach(() => {
	cleanup();
});

const cases: ReadonlyArray<
	[
		Language,
		string,
		Error,
		RegExp,
	]
> = [
	[
		"en",
		"Email",
		new RecoveryLinksAlreadySent(),
		/already sent links.*spam folder.*in an hour/,
	],
	[
		"fr",
		"E-mail",
		new RecoveryLinksAlreadySent(),
		/déjà envoyé des liens.*spams.*dans une heure/,
	],
	[
		"en",
		"Email",
		new NetworkLimitReached(),
		/too many requests from your network.*in an hour/,
	],
	[
		"fr",
		"E-mail",
		new NetworkLimitReached(),
		/trop de demandes depuis ton réseau.*dans une heure/,
	],
];

test.each(
	cases,
)("explains in %s, next to %s, that %s", async (language, label, error, message) => {
	mutateAsyncMock.mockRejectedValue(error);
	render(
		<LanguageProvider initialLanguage={language}>
			<RequestRecovery />
		</LanguageProvider>,
	);
	fireEvent.change(screen.getByLabelText(label), {
		target: {
			value: "me@example.com",
		},
	});
	fireEvent.click(screen.getByRole("button"));

	expect((await screen.findByRole("alert")).textContent).toMatch(message);
});
