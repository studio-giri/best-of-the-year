import { Link } from "@tanstack/react-router";
import { useLocalized } from "#/lib/language/LanguageProvider.tsx";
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
				<p className="-mt-4 pb-6 text-center text-white">
					<Link
						to="/list/$listId/edit"
						params={{
							listId,
						}}
						className="underline"
					>
						{messages.editMyList}
					</Link>
				</p>
			) : null}
			<List items={data.items} />
		</div>
	);
}
