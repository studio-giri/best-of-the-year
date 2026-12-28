import { Link } from "@tanstack/react-router";
import { useMessages } from "#/lib/language/commonMessages.ts";
import { useLocalized } from "#/lib/language/LanguageProvider.tsx";
import { ShareListLink } from "#/share/ShareListLink.tsx";
import { Subtitle } from "#/ui/Subtitle.tsx";
import { ListEditForm } from "./ListEditForm.tsx";
import { editMessages } from "./messages.ts";
import { useListForEdit } from "./useListForEdit.query.ts";

interface Props {
	listId: string;
}

/**
 * Owner-view shell. Reaching it already proves edit access (the route guard
 * refuses browsers holding no token).
 *
 * The shell owns the heading and the two states the editor cannot render — the
 * list still being fetched, and the fetch having failed — and hands the games to
 * the form, which owns everything from there.
 */
export function ListEditPage({ listId }: Props) {
	const messages = useLocalized(editMessages);
	const common = useMessages();
	const { data, isError, isFetchedAfterMount } = useListForEdit(listId);

	// The form copies the list once, and a save replaces it whole. Starting from an
	// old cached copy would delete games published since, so wait for a fresh one.
	const readyToEdit = data !== undefined && isFetchedAfterMount;

	return (
		<div data-testid="owner-view">
			<Subtitle>{messages.editingSubtitle}</Subtitle>
			<div className="-mt-4 flex flex-wrap justify-center gap-x-6 gap-y-2 px-8 pb-6 text-white">
				<Link
					to="/list/$listId"
					params={{
						listId,
					}}
					className="underline"
				>
					{messages.viewMyList}
				</Link>
				<ShareListLink listId={listId} />
			</div>
			{readyToEdit ? (
				<ListEditForm listId={listId} items={data.items} />
			) : (
				<p
					role={isError ? "alert" : undefined}
					className="text-center text-white"
				>
					{isError ? common.genericError : messages.loading}
				</p>
			)}
		</div>
	);
}
