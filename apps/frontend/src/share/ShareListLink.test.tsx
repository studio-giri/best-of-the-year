import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { LanguageProvider } from "#/lib/language/LanguageProvider.tsx";
import { ShareListLink } from "./ShareListLink.tsx";

const writeText = vi.fn();

async function clickShare() {
	render(
		<LanguageProvider initialLanguage="en">
			<ShareListLink listId="list-1" />
		</LanguageProvider>,
	);
	await act(async () => {
		fireEvent.click(screen.getByRole("button"));
	});
}

beforeEach(() => {
	vi.useFakeTimers();
	writeText.mockReset();
	vi.stubGlobal("navigator", {
		clipboard: {
			writeText,
		},
	});
});

afterEach(() => {
	cleanup();
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

describe("ShareListLink", () => {
	test("copies the public address and says so for a moment", async () => {
		writeText.mockResolvedValue(undefined);
		await clickShare();

		expect(writeText).toHaveBeenCalledWith(
			`${window.location.origin}/list/list-1`,
		);
		expect(screen.getByRole("button").textContent).toBe("Link copied!");

		act(() => {
			vi.advanceTimersByTime(2000);
		});
		expect(screen.getByRole("button").textContent).toBe("Share my list");
	});

	test("shows the address when the browser refuses to copy", async () => {
		writeText.mockRejectedValue(new Error("denied"));
		await clickShare();

		expect(
			screen.getByLabelText("Copy this link to share your list"),
		).toHaveProperty("value", `${window.location.origin}/list/list-1`);
	});

	test("shows the address when the browser has no clipboard", async () => {
		vi.stubGlobal("navigator", {});
		await clickShare();

		expect(
			screen.getByLabelText("Copy this link to share your list"),
		).toHaveProperty("value", `${window.location.origin}/list/list-1`);
	});
});
