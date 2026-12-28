import { useEffect, useState } from "react";
import { useLocalized } from "#/lib/language/LanguageProvider.tsx";
import { shareMessages } from "./messages.ts";

const COPIED_NOTICE_MS = 2000;

interface Props {
	listId: string;
}

/**
 * Copies the address of a List's public view. When the browser refuses, it shows
 * the address to copy by hand.
 */
export function ShareListLink({ listId }: Props) {
	const messages = useLocalized(shareMessages);
	const [status, setStatus] = useState<"idle" | "copied" | "refused">("idle");

	// Let the "copied" notice give way to the link again.
	useEffect(() => {
		if (status !== "copied") {
			return;
		}
		const timer = setTimeout(() => setStatus("idle"), COPIED_NOTICE_MS);
		return () => clearTimeout(timer);
	}, [
		status,
	]);

	const publicAddress = () => `${window.location.origin}/list/${listId}`;

	async function copyAddress() {
		// The clipboard is missing outside HTTPS, and can be denied by the browser.
		try {
			await navigator.clipboard.writeText(publicAddress());
			setStatus("copied");
		} catch {
			setStatus("refused");
		}
	}

	if (status === "refused") {
		return (
			<input
				type="text"
				readOnly
				value={publicAddress()}
				aria-label={messages.copyByHand}
				title={messages.copyByHand}
				onFocus={(event) => event.target.select()}
				// biome-ignore lint/a11y/noAutofocus: it replaces the button just pressed, so focus moves to what to copy.
				autoFocus
				className="w-full max-w-md rounded-md border border-line bg-surface/90 px-3 py-1"
			/>
		);
	}

	return (
		<button
			type="button"
			onClick={copyAddress}
			className="cursor-pointer underline"
		>
			<span aria-live="polite">
				{status === "copied" ? messages.copied : messages.share}
			</span>
		</button>
	);
}
