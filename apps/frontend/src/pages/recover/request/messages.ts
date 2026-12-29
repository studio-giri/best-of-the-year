import { emailRejectionMessages } from "#/lib/emailRejectionMessages.ts";
import { defineMessages } from "#/lib/language/defineMessages.ts";
import { networkLimitMessage } from "#/lib/networkLimitMessage.ts";

// The recovery form's copy, per Language. `rejections` reuses the shared
// email-rejection wording so claim and recovery render it identically.
export const recoverMessages = defineMessages({
	en: {
		subtitle: "Recover your list",
		emailLabel: "Email",
		emailHint: "The address you used when you created your list.",
		emailPlaceholder: "your@email.com",
		submit: "Email me a link",
		sent: "We've emailed you a link to get back into your list.",
		rejections: emailRejectionMessages.en,
		linksAlreadySent:
			"We've already sent links to this address. Check your inbox and your spam folder, or try again in an hour.",
		networkLimitReached: networkLimitMessage.en,
	},
	fr: {
		subtitle: "Récupère l'accès à ta liste",
		emailLabel: "E-mail",
		emailHint: "L'adresse que tu as utilisée en créant ta liste.",
		emailPlaceholder: "toi@email.com",
		submit: "Envoie-moi un lien",
		sent: "Nous t'avons envoyé un lien par mail pour récupérer l'accès à ta liste.",
		rejections: emailRejectionMessages.fr,
		linksAlreadySent:
			"Nous avons déjà envoyé des liens à cette adresse. Regarde dans ta boîte de réception et tes spams, ou réessaie dans une heure.",
		networkLimitReached: networkLimitMessage.fr,
	},
});
