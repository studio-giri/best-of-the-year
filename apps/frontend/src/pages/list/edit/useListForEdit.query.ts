import { useQuery } from "@tanstack/react-query";
import { listQueryOptions } from "#/lib/api/listQueryOptions.ts";

/**
 * The editor's read of the List being edited. Edit access is settled before
 * this runs, so the request starts from the component and the caller renders the
 * pending and failed states itself. The cache key is the public view's, so the
 * copy already held may be old: opening the editor always fetches again.
 */
export function useListForEdit(id: string) {
	return useQuery({
		...listQueryOptions(id),
		refetchOnMount: "always",
	});
}
