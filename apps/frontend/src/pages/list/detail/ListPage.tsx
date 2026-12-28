import { Link } from "@tanstack/react-router";
import { useLocalized } from "#/lib/language/LanguageProvider.tsx";
import { ShareListLink } from "#/share/ShareListLink.tsx";
import { Subtitle } from "#/ui/Subtitle.tsx";
import { List } from "./List.tsx";
import { detailMessages } from "./messages.ts";
import { useCanEditList } from "./useCanEditList.ts";
import { useList } from "./useList.query.ts";

interface Props {
	listId: string;
}

export function ListPage({ listId }: Props) {
	const messages = useLocalized(detailMessages);
	const { data } = useList(listId);
	const canEdit = useCanEditList(listId);

	return (
		<div>
			<Subtitle>
				{messages.by} {data.username}
			</Subtitle>
			{canEdit ? (
				<div className="-mt-4 flex flex-wrap justify-center gap-x-6 gap-y-2 px-8 pb-6 text-white">
					<Link
						to="/list/$listId/edit"
						params={{
							listId,
						}}
						className="underline"
					>
						{messages.editMyList}
					</Link>
					<ShareListLink listId={listId} />
				</div>
			) : null}
			<List items={data.items} />
		</div>
	);
}
