export interface RecoveryVolumeAlertProps {
	// UTC day the emails were sent on, as YYYY-MM-DD
	readonly day: string;
	// Number of emails the day went past
	readonly threshold: number;
}

/**
 * Write the operator's alert about an unusual volume of recovery emails. Plain
 * text, and in both Languages at once: the operator has no chosen Language.
 */
export function recoveryVolumeAlert({
	day,
	threshold,
}: RecoveryVolumeAlertProps): {
	readonly subject: string;
	readonly text: string;
} {
	return {
		subject: `[Best of the Year] ${threshold}+ recovery emails / e-mails de récupération (${day})`,
		text: `More than ${threshold} recovery emails were sent on ${day} (UTC). Someone may be abusing the recovery form.
Sending continues, and you will get no other alert for that day.

---

Plus de ${threshold} e-mails de récupération ont été envoyés le ${day} (UTC). Quelqu'un abuse peut-être du formulaire de récupération.
Les envois continuent, et tu ne recevras pas d'autre alerte pour cette journée.
`,
	};
}
