// DÉBLOCAGE D'UNE POSE — une place du regroupement est gardée pour le client.
//
// Aucune remise ne se décide seul chez le client : quand les places du
// regroupement sont prises, on appelle le gestionnaire de planning, il ouvre
// une place et dicte son code. Le code « MP2509 » ouvre la place avec la remise
// maximale.

/** Le gestionnaire de planning qu'on appelle pour ouvrir la place. */
export const RESPONSABLE_POSES = {
	nom: 'Yannick Sahli',
	role: 'Gestionnaire de planning',
	tel: '06 59 99 35 80',
	telLien: 'tel:+33659993580'
};

/** Code de déblocage (fictif) dicté par le gestionnaire de planning. */
export const CODE_DEBLOCAGE = 'MP2509';

/** Plafond du geste : un déblocage ne peut jamais porter plus. */
export const REMISE_MAX = 20;

/** Remise accordée quand le code de déblocage est saisi. */
export const REMISE_DEBLOCAGE = REMISE_MAX;

/**
 * Taux de remise porté par le code saisi, ou null si le code n'est pas le code
 * de déblocage. Le code se dicte au téléphone : on ignore espaces, tirets et
 * casse.
 */
export function remiseDuCode(code: string): number | null {
	const propre = code.replace(/[\s-]/g, '').toUpperCase();
	return propre === CODE_DEBLOCAGE ? REMISE_DEBLOCAGE : null;
}

/**
 * Ce qu'un déblocage laisse dans le devis : la remise obtenue et l'instant où
 * elle a été ouverte. C'est cette trace — et pas une saisie libre — qui
 * justifie la remise du devis.
 */
export type Deblocage = { remise: number; le: number };

const euro = new Intl.NumberFormat('fr-FR', {
	style: 'currency',
	currency: 'EUR',
	maximumFractionDigits: 0
});

/**
 * Message prêt à coller dans WhatsApp pour préparer une DO de regroupement.
 * Rien ne s'applique au devis : c'est une demande, pas une remise accordée.
 */
export function texteDemandeDo(o: { gamme: string; totalTTC: number; remise: number }): string {
	return [
		"==== DEMANDE D'OPPORTUNITÉ ====",
		`🏷️ Gamme produit : ${o.gamme}`,
		`💶 Prix de départ : ${euro.format(o.totalTTC)}`,
		`🎯 Remise souhaitée : ${o.remise} %`,
		`💰 Prix final : ${euro.format(o.totalTTC * (1 - o.remise / 100))}`,
		`📍 Type de DO : Place dans un regroupement`,
		'================================'
	].join('\n');
}
