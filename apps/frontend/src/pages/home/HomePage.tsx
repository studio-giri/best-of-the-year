import { Link } from "@tanstack/react-router";
import { useLocalized } from "#/lib/language/LanguageProvider.tsx";
import { HorizontalRule } from "#/ui/HorizontalRule.tsx";
import { homeMessages } from "./messages.ts";
import { useOwnedListId } from "./useOwnedListId.ts";

const mainActionClass =
	"bg-brand hover:bg-brand-hover rounded-md px-6 py-3 text-lg font-bold transition-colors";

/**
 * What the site is, and the one thing to do next: edit the List this browser
 * owns, or create one.
 */
export function HomePage() {
	const messages = useLocalized(homeMessages);
	const ownedListId = useOwnedListId();

	return (
		<section className="text-center text-white">
			<HorizontalRule size="small" />
			<p className="mx-auto max-w-xl px-8 pt-12 pb-10 text-2xl font-semibold text-balance">
				{messages.pitch}
			</p>

			{/* Keep the room but hide the actions until ownership is known, so an owner
			    never sees "create" turn into "edit". */}
			<div
				className={`flex flex-col items-center gap-6 px-8 ${ownedListId === undefined ? "invisible" : ""}`}
			>
				{ownedListId ? (
					<Link
						to="/list/$listId/edit"
						params={{
							listId: ownedListId,
						}}
						className={mainActionClass}
					>
						{messages.editMyList}
					</Link>
				) : (
					<>
						<Link to="/list/claim" className={mainActionClass}>
							{messages.createMyList}
						</Link>
						<Link to="/recover/request" className="underline">
							{messages.recover}
						</Link>
					</>
				)}
			</div>
		</section>
	);
}
