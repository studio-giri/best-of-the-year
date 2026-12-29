import { Schema } from "effect";

export class ListNotFound extends Schema.TaggedError<ListNotFound>()(
	"ListNotFound",
	{
		id: Schema.String,
	},
) {}
