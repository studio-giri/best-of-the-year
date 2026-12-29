import type { Language } from "@boty/shared/language/Language.schema";

/**
 * Shown when a network made too many requests. Shared so every form words it the
 * same way. It names sharing as the likely cause, never the person's own behavior.
 */
export const networkLimitMessage = {
	en: "There have been too many requests from your network. It can happen when many people share it. Try again in an hour.",
	fr: "Il y a eu trop de demandes depuis ton réseau. Ça peut arriver quand on est nombreux à le partager. Réessaie dans une heure.",
} satisfies Record<Language, string>;
