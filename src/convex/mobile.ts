import { httpAction } from './_generated/server';
import type { ActionCtx } from './_generated/server';
import { api } from './_generated/api';

// Endpoints HTTP de l'app mobile (BeastDoor) pour écrire dans la BDD métier
// Harmony : mêmes mutations que le web (api.contacts.create, api.employes
// .listRdvCommerciaux), authentifiées par le token de session (Bearer).

function json(body: unknown, status = 200): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: {
			'content-type': 'application/json',
			'access-control-allow-origin': '*',
			'access-control-allow-methods': 'POST, OPTIONS',
			'access-control-allow-headers': 'content-type, authorization'
		}
	});
}

async function readJson(request: Request): Promise<Record<string, unknown> | null> {
	try {
		const body = await request.json();
		return body && typeof body === 'object' ? (body as Record<string, unknown>) : null;
	} catch {
		return null;
	}
}

function text(v: unknown): string | undefined {
	return typeof v === 'string' && v.trim().length > 0 ? v.trim() : undefined;
}

// Questions découverte envoyées par l'app mobile : objet de chaînes (plus
// soncas : liste de chaînes). Toute autre clé est ignorée.
function readQualif(raw: unknown): Record<string, unknown> | undefined {
	if (!raw || typeof raw !== 'object') return undefined;
	const src = raw as Record<string, unknown>;
	const keys = [
		'foyer',
		'habite',
		'plait',
		'achat',
		'achatDetail',
		'metierMme',
		'metierM',
		'imposable',
		'chauffage',
		'chauffageCout',
		'connait',
		'concurrence',
		'age',
		'changer',
		'pourQuand'
	];
	const out: Record<string, unknown> = {};
	for (const key of keys) {
		const value = text(src[key]);
		if (value) out[key] = value;
	}
	if (Array.isArray(src.soncas)) {
		const soncas = src.soncas
			.filter((x): x is string => typeof x === 'string')
			.map((x) => x.trim())
			.filter(Boolean);
		if (soncas.length > 0) out.soncas = soncas;
	}
	return out;
}

// Civilités envoyées par l'app mobile : array de 'M.' | 'Mme' | 'Melle'.
// Renvoie undefined si le champ est absent, [] pour vider, null si invalide.
function readCivilites(raw: unknown): ('M.' | 'Mme' | 'Melle')[] | undefined | null {
	if (raw === undefined || raw === null) return undefined;
	if (!Array.isArray(raw)) return null;
	const allowed = ['M.', 'Mme', 'Melle'] as const;
	const out: ('M.' | 'Mme' | 'Melle')[] = [];
	for (const item of raw) {
		if (typeof item !== 'string') return null;
		const value = item.trim() as (typeof allowed)[number];
		if (!allowed.includes(value)) return null;
		if (!out.includes(value)) out.push(value);
	}
	return out;
}

// Sections de prospection envoyées par l'app : array de { nom?, secteur,
// membres[] }. Filtre et normalise les entrées invalides.
function parseSections(
	raw: unknown
): { nom?: string; secteur: string; membres: string[] }[] | undefined {
	if (!Array.isArray(raw)) return undefined;
	const out: { nom?: string; secteur: string; membres: string[] }[] = [];
	for (const item of raw) {
		if (!item || typeof item !== 'object') continue;
		const o = item as Record<string, unknown>;
		const secteur = typeof o.secteur === 'string' ? o.secteur.trim() : '';
		const membres = Array.isArray(o.membres)
			? o.membres.filter((m): m is string => typeof m === 'string')
			: [];
		const nom = typeof o.nom === 'string' ? o.nom.trim() : '';
		if (!secteur && membres.length === 0 && !nom) continue; // section vide
		out.push({ ...(nom ? { nom } : {}), secteur, membres });
	}
	return out.length > 0 ? out : undefined;
}

// Identité de l'utilisateur connecté, ou null si non authentifié. Quand le
// token est expiré/invalide, Convex lève « Could not verify OIDC token claim »
// au lieu de renvoyer null : on la convertit en null pour que l'endpoint
// réponde 401 proprement et que l'app coupe la session (et non l'erreur brute).
async function getIdentity(ctx: ActionCtx) {
	try {
		return await ctx.auth.getUserIdentity();
	} catch {
		return null;
	}
}

// POST /api/mobile/contacts — crée un contact Harmony (même structure que le
// web : statut actif, agence et créateur = utilisateur connecté, suivi RDV/rappel).
export const createContact = httpAction(async (ctx, request) => {
	if (request.method === 'OPTIONS') return json({ ok: true }, 204);
	if (request.method !== 'POST') {
		return json({ ok: false, error: 'Méthode non autorisée.' }, 405);
	}

	const identity = await getIdentity(ctx);
	if (!identity) return json({ ok: false, error: 'Session expirée. Reconnecte-toi.' }, 401);

	const body = await readJson(request);
	const name = text(body?.name);
	if (!name) return json({ ok: false, error: 'Le nom est requis.' }, 400);

	const source = text(body?.source);
	if (source && !['TAP', 'GMS', 'PHONE', 'LEAD'].includes(source)) {
		return json({ ok: false, error: 'Source invalide.' }, 400);
	}

	// Civilités (M. / Mme / Melle, choix multiple) pour la fiche imprimable.
	const civilites = readCivilites(body?.civilites);
	if (civilites === null) {
		return json({ ok: false, error: 'Civilité invalide.' }, 400);
	}

	// Questions découverte (structuré, hors note).
	const qualif = readQualif(body?.qualif);

	const fu = body?.followUp;
	let followUp: Record<string, unknown> | undefined;
	if (fu && typeof fu === 'object') {
		const f = fu as Record<string, unknown>;
		followUp = {
			type: f.type === 'rappel' ? 'rappel' : 'rdv',
			date: typeof f.date === 'string' ? f.date : '',
			...(text(f.time) ? { time: text(f.time) } : {}),
			...(text(f.commercial) ? { commercial: text(f.commercial) } : {}),
			...(text(f.status) ? { status: text(f.status) } : {})
		};
	}

	try {
		const contactId = await ctx.runMutation(api.contacts.create, {
			name,
			...(civilites && civilites.length > 0 ? { civilites } : {}),
			...(qualif && Object.keys(qualif).length > 0 ? { qualif } : {}),
			...(text(body?.address) ? { address: text(body?.address) } : {}),
			...(text(body?.phone) ? { phone: text(body?.phone) } : {}),
			...(text(body?.projet) ? { projet: text(body?.projet) } : {}),
			...(source ? { source: source as 'TAP' | 'GMS' | 'PHONE' | 'LEAD' } : {}),
			...(text(body?.note) ? { note: text(body?.note) } : {}),
			...(followUp ? { followUp: followUp as never } : {})
		});
		return json({ ok: true, contactId });
	} catch (e) {
		const message = e instanceof Error ? e.message : 'Création impossible.';
		return json({ ok: false, error: message }, 400);
	}
});

// POST /api/mobile/commerciaux — liste des commerciaux rattachables à un RDV
// (même périmètre que le web : hors soi-même, hors admin, agence si manager).
export const listCommerciaux = httpAction(async (ctx, request) => {
	if (request.method === 'OPTIONS') return json({ ok: true }, 204);
	if (request.method !== 'POST') {
		return json({ ok: false, error: 'Méthode non autorisée.' }, 405);
	}

	const identity = await getIdentity(ctx);
	if (!identity) return json({ ok: false, error: 'Session expirée. Reconnecte-toi.' }, 401);

	const commerciaux = await ctx.runQuery(api.employes.listRdvCommerciaux, {});
	return json({ ok: true, commerciaux });
});

// POST /api/mobile/contacts/get — renvoie un contact Harmony par id (pour
// préremplir le formulaire d'édition depuis la carte).
export const getContact = httpAction(async (ctx, request) => {
	if (request.method === 'OPTIONS') return json({ ok: true }, 204);
	if (request.method !== 'POST') {
		return json({ ok: false, error: 'Méthode non autorisée.' }, 405);
	}

	const identity = await getIdentity(ctx);
	if (!identity) return json({ ok: false, error: 'Session expirée. Reconnecte-toi.' }, 401);

	const body = await readJson(request);
	const contactId = text(body?.contactId);
	if (!contactId) return json({ ok: false, error: 'contactId requis.' }, 400);

	try {
		const contact = await ctx.runQuery(api.contacts.getById, {
			contactId: contactId as never
		});
		return json({ ok: true, contact });
	} catch (e) {
		const message = e instanceof Error ? e.message : 'Contact introuvable.';
		return json({ ok: false, error: message }, 400);
	}
});

// POST /api/mobile/contacts/update — modifie un contact Harmony (mêmes champs
// et mêmes règles que le web : créateur ou commercial lié au RDV).
export const updateContact = httpAction(async (ctx, request) => {
	if (request.method === 'OPTIONS') return json({ ok: true }, 204);
	if (request.method !== 'POST') {
		return json({ ok: false, error: 'Méthode non autorisée.' }, 405);
	}

	const identity = await getIdentity(ctx);
	if (!identity) return json({ ok: false, error: 'Session expirée. Reconnecte-toi.' }, 401);

	const body = await readJson(request);
	const contactId = text(body?.contactId);
	if (!contactId) return json({ ok: false, error: 'contactId requis.' }, 400);

	const source = text(body?.source);
	if (source && !['TAP', 'GMS', 'PHONE', 'LEAD'].includes(source)) {
		return json({ ok: false, error: 'Source invalide.' }, 400);
	}

	// Civilités (M. / Mme / Melle, choix multiple) pour la fiche imprimable.
	const civilites = readCivilites(body?.civilites);
	if (civilites === null) {
		return json({ ok: false, error: 'Civilité invalide.' }, 400);
	}

	// Questions découverte (structuré, hors note) : envoyées à chaque update.
	const qualif = readQualif(body?.qualif) ?? {};

	const fu = body?.followUp;
	let followUp: Record<string, unknown> | undefined;
	if (fu && typeof fu === 'object') {
		const f = fu as Record<string, unknown>;
		followUp = {
			type: f.type === 'rappel' ? 'rappel' : 'rdv',
			date: typeof f.date === 'string' ? f.date : '',
			...(text(f.time) ? { time: text(f.time) } : {}),
			...(text(f.commercial) ? { commercial: text(f.commercial) } : {}),
			...(text(f.status) ? { status: text(f.status) } : {})
		};
	}

	try {
		await ctx.runMutation(api.contacts.update, {
			contactId: contactId as never,
			...(body?.name !== undefined && body?.name !== null ? { name: text(body.name) } : {}),
			...(civilites !== null ? { civilites } : {}),
			qualif,
			...(body?.address !== undefined && body?.address !== null
				? { address: text(body.address) }
				: {}),
			...(body?.phone !== undefined && body?.phone !== null ? { phone: text(body.phone) } : {}),
			...(body?.projet !== undefined && body?.projet !== null ? { projet: text(body.projet) } : {}),
			...(source !== undefined ? { source: source as 'TAP' | 'GMS' | 'PHONE' | 'LEAD' } : {}),
			...(body?.note !== undefined && body?.note !== null ? { note: text(body.note) } : {}),
			...(followUp ? { followUp: followUp as never } : {})
		});
		return json({ ok: true });
	} catch (e) {
		const message = e instanceof Error ? e.message : 'Mise à jour impossible.';
		return json({ ok: false, error: message }, 400);
	}
});

// POST /api/mobile/contacts/printed — marque la fiche contact comme imprimée
// (le bouton reste vert et l'état est partagé avec le web).
export const markContactPrinted = httpAction(async (ctx, request) => {
	if (request.method === 'OPTIONS') return json({ ok: true }, 204);
	if (request.method !== 'POST') {
		return json({ ok: false, error: 'Méthode non autorisée.' }, 405);
	}

	const identity = await getIdentity(ctx);
	if (!identity) return json({ ok: false, error: 'Session expirée. Reconnecte-toi.' }, 401);

	const body = await readJson(request);
	const contactId = text(body?.contactId);
	if (!contactId) return json({ ok: false, error: 'contactId requis.' }, 400);

	try {
		await ctx.runMutation(api.contacts.markPrinted, { contactId: contactId as never });
		return json({ ok: true });
	} catch (e) {
		const message = e instanceof Error ? e.message : 'Marquage impossible.';
		return json({ ok: false, error: message }, 400);
	}
});

// POST /api/mobile/contacts/delete — supprime un contact Harmony (créateur
// uniquement). Le RDV/rappel lié est supprimé avec le contact.
export const deleteContact = httpAction(async (ctx, request) => {
	if (request.method === 'OPTIONS') return json({ ok: true }, 204);
	if (request.method !== 'POST') {
		return json({ ok: false, error: 'Méthode non autorisée.' }, 405);
	}

	const identity = await getIdentity(ctx);
	if (!identity) return json({ ok: false, error: 'Session expirée. Reconnecte-toi.' }, 401);

	const body = await readJson(request);
	const contactId = text(body?.contactId);
	if (!contactId) return json({ ok: false, error: 'contactId requis.' }, 400);

	try {
		await ctx.runMutation(api.contacts.remove, {
			contactId: contactId as never
		});
		return json({ ok: true });
	} catch (e) {
		const message = e instanceof Error ? e.message : 'Suppression impossible.';
		return json({ ok: false, error: message }, 400);
	}
});

// POST /api/mobile/contacts/follow-up — mise à jour rapide du RDV depuis la
// fiche : statut (avec raisons pour déballé/annulé) et commercial (binôme).
// Mêmes règles que le web : créateur ou commercial lié, RDV existant.
export const setFollowUp = httpAction(async (ctx, request) => {
	if (request.method === 'OPTIONS') return json({ ok: true }, 204);
	if (request.method !== 'POST') {
		return json({ ok: false, error: 'Méthode non autorisée.' }, 405);
	}

	const identity = await getIdentity(ctx);
	if (!identity) return json({ ok: false, error: 'Session expirée. Reconnecte-toi.' }, 401);

	const body = await readJson(request);
	const contactId = text(body?.contactId);
	if (!contactId) return json({ ok: false, error: 'contactId requis.' }, 400);

	const status = typeof body?.status === 'string' ? body.status : undefined;
	const commercial = typeof body?.commercial === 'string' ? body.commercial : undefined;
	const nonVenteReason = typeof body?.nonVenteReason === 'string' ? body.nonVenteReason : undefined;
	const annulationReason =
		typeof body?.annulationReason === 'string' ? body.annulationReason : undefined;

	try {
		await ctx.runMutation(api.contacts.setFollowUpFields, {
			contactId: contactId as never,
			...(status !== undefined ? { status: status as never } : {}),
			...(commercial !== undefined ? { commercial } : {}),
			...(nonVenteReason !== undefined ? { nonVenteReason } : {}),
			...(annulationReason !== undefined ? { annulationReason } : {})
		});
		return json({ ok: true });
	} catch (e) {
		const message = e instanceof Error ? e.message : 'Mise à jour impossible.';
		return json({ ok: false, error: message }, 400);
	}
});

// POST /api/mobile/agenda — données complètes de l'agenda partagé (même
// logique que le web) : RDV des contacts de l'agence (clients inclus), les
// événements (réunion, formation, prospection, gestion), les membres de
// l'équipe liables, et le profil (pour les permissions).
export const agenda = httpAction(async (ctx, request) => {
	if (request.method === 'OPTIONS') return json({ ok: true }, 204);
	if (request.method !== 'POST') {
		return json({ ok: false, error: 'Méthode non autorisée.' }, 405);
	}

	const identity = await getIdentity(ctx);
	if (!identity) return json({ ok: false, error: 'Session expirée. Reconnecte-toi.' }, 401);

	const rdvs = await ctx.runQuery(api.contacts.listAgenda, { includeClients: true });
	const evenements = await ctx.runQuery(api.evenements.list, {});
	const membres = await ctx.runQuery(api.evenements.listMembres, {});
	const profile = await ctx.runQuery(api.users.getProfile, {});
	// Dates de pose et de métrage : elles vivent sur la vente et s'affichent
	// dans l'agenda mobile comme sur le web, sans compter comme des RDV.
	const ventes = await ctx.runQuery(api.ventes.listVentes, {});
	const poses = (ventes ?? []).flatMap((v: any) => [
		...(v.datesPoses ?? []).map((p: any) => ({
			id: p.id,
			venteId: v._id,
			date: p.date,
			time: p.time ?? null,
			note: p.note ?? null,
			contactName: v.contactName,
			vendeur: v.vendeurDisplay ?? v.vendeurName ?? null
		})),
		...(v.dateMetrage
			? [
					{
						id: `metrage-${v._id}`,
						venteId: v._id,
						date: v.dateMetrage,
						time: null,
						note: null,
						contactName: v.contactName,
						vendeur: v.vendeurDisplay ?? v.vendeurName ?? null
					}
				]
			: [])
	]);
	return json({ ok: true, rdvs, evenements, membres, profile, poses });
});

// POST /api/mobile/evenements — crée un événement d'agenda (mêmes champs et
// règles que le web : managers uniquement).
export const createEvenement = httpAction(async (ctx, request) => {
	if (request.method === 'OPTIONS') return json({ ok: true }, 204);
	if (request.method !== 'POST') {
		return json({ ok: false, error: 'Méthode non autorisée.' }, 405);
	}

	const identity = await getIdentity(ctx);
	if (!identity) return json({ ok: false, error: 'Session expirée. Reconnecte-toi.' }, 401);

	const body = await readJson(request);
	const type = text(body?.type);
	const titre = text(body?.titre);
	const date = text(body?.date);
	const start = text(body?.start);
	const end = text(body?.end);
	if (!type || !titre || !date || !start || !end) {
		return json({ ok: false, error: 'Champs requis : type, titre, date, start, end.' }, 400);
	}
	const secteur = text(body?.secteur);
	const membresRaw = body?.membres;
	const membres = Array.isArray(membresRaw)
		? membresRaw.filter((m): m is string => typeof m === 'string')
		: undefined;
	const sectionsRaw = body?.sections;
	const sections = parseSections(sectionsRaw);

	try {
		await ctx.runMutation(api.evenements.create, {
			type: type as never,
			titre,
			date,
			start,
			end,
			...(secteur ? { secteur } : {}),
			...(membres && membres.length > 0 ? { membres: membres as never } : {}),
			...(sections && sections.length > 0 ? { sections: sections as never } : {})
		});
		return json({ ok: true });
	} catch (e) {
		const message = e instanceof Error ? e.message : 'Création impossible.';
		return json({ ok: false, error: message }, 400);
	}
});

// POST /api/mobile/evenements/update — modifie/déplace un événement (date,
// horaires, type, intitulé, secteur, membres). Seuls les champs fournis sont
// mis à jour ; un secteur/membres vidé est retiré.
export const updateEvenement = httpAction(async (ctx, request) => {
	if (request.method === 'OPTIONS') return json({ ok: true }, 204);
	if (request.method !== 'POST') {
		return json({ ok: false, error: 'Méthode non autorisée.' }, 405);
	}

	const identity = await getIdentity(ctx);
	if (!identity) return json({ ok: false, error: 'Session expirée. Reconnecte-toi.' }, 401);

	const body = await readJson(request);
	const eventId = text(body?.eventId);
	if (!eventId) return json({ ok: false, error: 'eventId requis.' }, 400);

	const type = text(body?.type);
	const titre = text(body?.titre);
	const date = text(body?.date);
	const start = text(body?.start);
	const end = text(body?.end);
	const secteurRaw = body?.secteur;
	const secteur = typeof secteurRaw === 'string' ? secteurRaw.trim() || undefined : undefined;
	const membresRaw = body?.membres;
	const membres = Array.isArray(membresRaw)
		? membresRaw.filter((m): m is string => typeof m === 'string')
		: undefined;
	const sectionsRaw = body?.sections;
	const sections = body?.sections !== undefined ? parseSections(sectionsRaw) : undefined;

	try {
		await ctx.runMutation(api.evenements.update, {
			eventId: eventId as never,
			...(type ? { type: type as never } : {}),
			...(titre ? { titre } : {}),
			...(date ? { date } : {}),
			...(start ? { start } : {}),
			...(end ? { end } : {}),
			...(secteurRaw !== undefined ? { secteur: secteur as never } : {}),
			...(membresRaw !== undefined ? { membres: (membres ?? []) as never } : {}),
			...(sections !== undefined ? { sections: (sections ?? []) as never } : {})
		});
		return json({ ok: true });
	} catch (e) {
		const message = e instanceof Error ? e.message : 'Mise à jour impossible.';
		return json({ ok: false, error: message }, 400);
	}
});

// POST /api/mobile/evenements/delete — supprime un événement (managers
// uniquement, même périmètre que le web).
export const deleteEvenement = httpAction(async (ctx, request) => {
	if (request.method === 'OPTIONS') return json({ ok: true }, 204);
	if (request.method !== 'POST') {
		return json({ ok: false, error: 'Méthode non autorisée.' }, 405);
	}

	const identity = await getIdentity(ctx);
	if (!identity) return json({ ok: false, error: 'Session expirée. Reconnecte-toi.' }, 401);

	const body = await readJson(request);
	const eventId = text(body?.eventId);
	if (!eventId) return json({ ok: false, error: 'eventId requis.' }, 400);

	try {
		await ctx.runMutation(api.evenements.remove, {
			eventId: eventId as never
		});
		return json({ ok: true });
	} catch (e) {
		const message = e instanceof Error ? e.message : 'Suppression impossible.';
		return json({ ok: false, error: message }, 400);
	}
});

// POST /api/mobile/qg — état complet du QG du chasseur pour l'app mobile :
// niveau/XP/crédits, boutique individuelle, parcours des niveaux, classement
// de l'agence et caisse/boutique collective.
export const qgMobile = httpAction(async (ctx, request) => {
	if (request.method === 'OPTIONS') return json({ ok: true }, 204);
	if (request.method !== 'POST') {
		return json({ ok: false, error: 'Méthode non autorisée.' }, 405);
	}
	const identity = await getIdentity(ctx);
	if (!identity) return json({ ok: false, error: 'Session expirée. Reconnecte-toi.' }, 401);
	const body = await readJson(request);
	const periode = typeof body?.periode === 'string' ? body.periode : 'tout';
	try {
		// Crédite les éventuels bonus de missions hebdomadaires atteints puis
		// renvoie leur progression pour la carte « Missions de la semaine ».
		try {
			await ctx.runMutation(api.qg.reclamerMissionsHebdo, {});
		} catch {
			// Le reste du QG doit rester disponible même si la réclamation échoue.
		}
		const boutique = await ctx.runQuery(api.qg.boutique, {});
		const parcours = await ctx.runQuery(api.qg.parcoursNiveaux, {});
		const classement = await ctx.runQuery(api.qg.classement, { periode });
		const collectif = await ctx.runQuery(api.qg.collectif, {});
		const missions = await ctx.runQuery(api.qg.missionsHebdo, {});
		return json({ ok: true, boutique, parcours, classement, collectif, missions });
	} catch (e) {
		const message = e instanceof Error ? e.message : 'QG indisponible.';
		return json({ ok: false, error: message }, 400);
	}
});

// POST /api/mobile/qg/demander — demande un avantage de la boutique individuelle.
export const qgDemander = httpAction(async (ctx, request) => {
	if (request.method === 'OPTIONS') return json({ ok: true }, 204);
	if (request.method !== 'POST') {
		return json({ ok: false, error: 'Méthode non autorisée.' }, 405);
	}
	const identity = await getIdentity(ctx);
	if (!identity) return json({ ok: false, error: 'Session expirée. Reconnecte-toi.' }, 401);
	const body = await readJson(request);
	const rewardId = text(body?.rewardId);
	if (!rewardId) return json({ ok: false, error: 'Avantage introuvable.' }, 400);
	try {
		await ctx.runMutation(api.qg.demander, { rewardId });
		return json({ ok: true });
	} catch (e) {
		const message = e instanceof Error ? e.message : 'Demande impossible.';
		return json({ ok: false, error: message }, 400);
	}
});

// POST /api/mobile/qg/annuler — annule une demande individuelle en attente.
export const qgAnnuler = httpAction(async (ctx, request) => {
	if (request.method === 'OPTIONS') return json({ ok: true }, 204);
	if (request.method !== 'POST') {
		return json({ ok: false, error: 'Méthode non autorisée.' }, 405);
	}
	const identity = await getIdentity(ctx);
	if (!identity) return json({ ok: false, error: 'Session expirée. Reconnecte-toi.' }, 401);
	const body = await readJson(request);
	const demandeId = text(body?.demandeId);
	if (!demandeId) return json({ ok: false, error: 'Demande introuvable.' }, 400);
	try {
		await ctx.runMutation(api.qg.annulerDemande, { demandeId });
		return json({ ok: true });
	} catch (e) {
		const message = e instanceof Error ? e.message : 'Annulation impossible.';
		return json({ ok: false, error: message }, 400);
	}
});

// POST /api/mobile/qg/demander-collectif — demande un avantage de la caisse collective.
export const qgDemanderCollectif = httpAction(async (ctx, request) => {
	if (request.method === 'OPTIONS') return json({ ok: true }, 204);
	if (request.method !== 'POST') {
		return json({ ok: false, error: 'Méthode non autorisée.' }, 405);
	}
	const identity = await getIdentity(ctx);
	if (!identity) return json({ ok: false, error: 'Session expirée. Reconnecte-toi.' }, 401);
	const body = await readJson(request);
	const rewardId = text(body?.rewardId);
	if (!rewardId) return json({ ok: false, error: 'Avantage collectif introuvable.' }, 400);
	try {
		await ctx.runMutation(api.qg.demanderCollectif, { rewardId });
		return json({ ok: true });
	} catch (e) {
		const message = e instanceof Error ? e.message : 'Demande collective impossible.';
		return json({ ok: false, error: message }, 400);
	}
});

// POST /api/mobile/gms — pins GMS (grandes surfaces en cours) visibles par
// l'utilisateur, pour afficher le bandeau GMS de l'accueil mobile.
export const gmsMobile = httpAction(async (ctx, request) => {
	if (request.method === 'OPTIONS') return json({ ok: true }, 204);
	if (request.method !== 'POST') {
		return json({ ok: false, error: 'Méthode non autorisée.' }, 405);
	}
	const identity = await getIdentity(ctx);
	if (!identity) return json({ ok: false, error: 'Session expirée. Reconnecte-toi.' }, 401);
	try {
		const pins = await ctx.runQuery(api.gms.list, {});
		return json({
			ok: true,
			gms: (pins ?? []).map((p: any) => ({
				id: p.externalId ?? p._id,
				label: p.label ?? 'GMS',
				latitude: p.latitude,
				longitude: p.longitude
			}))
		});
	} catch (e) {
		const message = e instanceof Error ? e.message : 'GMS indisponibles.';
		return json({ ok: false, error: message }, 400);
	}
});

// POST /api/mobile/gms/planning — planning hebdomadaire des GMS (lundi →
// samedi, ouvertures/fermetures) + membres de l'équipe + rôle du connecté.
export const gmsPlanningMobile = httpAction(async (ctx, request) => {
	if (request.method === 'OPTIONS') return json({ ok: true }, 204);
	if (request.method !== 'POST') {
		return json({ ok: false, error: 'Méthode non autorisée.' }, 405);
	}
	const identity = await getIdentity(ctx);
	if (!identity) return json({ ok: false, error: 'Session expirée. Reconnecte-toi.' }, 401);
	try {
		const pins = await ctx.runQuery(api.gms.list, {});
		const membres = await ctx.runQuery(api.gms.listMembres, {});
		const profile = await ctx.runQuery(api.users.getProfile, {});
		return json({
			ok: true,
			role: profile?.role ?? null,
			gms: (pins ?? []).map((p) => ({
				id: p.externalId ?? p._id,
				label: p.label ?? 'GMS',
				agencyId: p.agencyId ?? null,
				planning: p.planning ?? []
			})),
			membres: membres ?? []
		});
	} catch (e) {
		const message = e instanceof Error ? e.message : 'Planning GMS indisponible.';
		return json({ ok: false, error: message }, 400);
	}
});

// POST /api/mobile/gms/assign — affecte/déplace/retire un membre du planning
// d'une GMS (réservé à l'administrateur, même règle que le web).
export const gmsAssignMobile = httpAction(async (ctx, request) => {
	if (request.method === 'OPTIONS') return json({ ok: true }, 204);
	if (request.method !== 'POST') {
		return json({ ok: false, error: 'Méthode non autorisée.' }, 405);
	}
	const identity = await getIdentity(ctx);
	if (!identity) return json({ ok: false, error: 'Session expirée. Reconnecte-toi.' }, 401);
	const body = await readJson(request);
	const id = text(body?.id);
	const userId = text(body?.userId);
	const jour = typeof body?.jour === 'number' ? body.jour : Number(body?.jour);
	if (!id || !userId || !Number.isInteger(jour)) {
		return json({ ok: false, error: 'GMS, membre ou jour manquant.' }, 400);
	}
	const roleRaw = body?.role;
	if (
		roleRaw !== undefined &&
		roleRaw !== null &&
		roleRaw !== 'ouverture' &&
		roleRaw !== 'fermeture'
	) {
		return json({ ok: false, error: 'Créneau invalide.' }, 400);
	}
	const role = roleRaw === 'ouverture' || roleRaw === 'fermeture' ? roleRaw : null;
	const fromJourRaw = body?.fromJour;
	const fromJour =
		typeof fromJourRaw === 'number' && Number.isInteger(fromJourRaw) ? fromJourRaw : undefined;
	try {
		const planning = await ctx.runMutation(api.gms.assign, {
			id,
			userId: userId as never,
			jour,
			role: role as never,
			...(fromJour !== undefined ? { fromJour } : {})
		});
		return json({ ok: true, planning });
	} catch (e) {
		const message = e instanceof Error ? e.message : 'Affectation impossible.';
		return json({ ok: false, error: message }, 400);
	}
});

// ---------------------------------------------------------------------------
// POST /api/mobile/bilan — récapitulatif de coaching d'une visite enregistrée
// côté téléphone (transcription locale). Appelle un LLM texte compatible
// OpenAI (DeepSeek via Nexus si configuré) ; à défaut, produit un récap
// express déterministe à partir de la transcription.
// ---------------------------------------------------------------------------

const BILAN_ETAPES_PAP = [
	['00', 'Attitude, posture et espace', ['bonjour', 'madame', 'monsieur', 'enchanté', 'ravi']],
	[
		'01',
		'Ambiance',
		['jardin', 'façade', 'toiture', 'quartier', 'calme', 'agréable', 'photovoltaïque']
	],
	[
		'02',
		'Présentation et prise de contact',
		[
			'documentation',
			'renseigner',
			'catalogue',
			'distribu',
			'prestataire',
			'commune',
			'courrier',
			'flyer'
		]
	],
	[
		'03',
		'Découverte',
		[
			'projet',
			'chauffage',
			'chauffé',
			'facture',
			'confort',
			'menuiserie',
			'photovoltaïque',
			'climatisation',
			'pompe à chaleur',
			'isolation',
			'travaux',
			'économie'
		]
	],
	[
		'04',
		'Prise d’adresse',
		['adresse', 'habitez', 'coordonnées', 'vous êtes monsieur', 'vous êtes madame']
	],
	['05', 'Notion de prix', ['prix', 'tarif', 'budget', 'aides', 'chiffrage', 'estimation', 'coût']],
	[
		'06',
		'Prise de rendez-vous',
		[
			'rendez-vous',
			'rendez vous',
			'rdv',
			'disponible',
			'vendredi',
			'lundi',
			'mardi',
			'mercredi',
			'jeudi',
			'semaine',
			'créneau'
		]
	],
	[
		'07',
		'Confirmation',
		['confirmation', 'confirmer', 'confirme', 'sms', 'on se dit', 'c’est noté', 'c est noté']
	],
	[
		'08',
		'Confortation',
		[
			'bonne journée',
			'bonne soirée',
			'merci',
			'au revoir',
			'à bientôt',
			'n’hésitez pas',
			'n hésitez pas'
		]
	]
] as const;

const BILAN_ETAPES_GMS = [
	[
		'00',
		'Attitude, posture et espace',
		['bonjour', 'bonsoir', 'flyer', 'documentation', 'venez avec moi']
	],
	['01', 'Ambiance', ['caddie', 'flash', 'apéro', 'courses', 'caisse', 'tous les jours', 'envie']],
	[
		'02',
		'Présentation et prise de contact',
		['documentation', 'flyer', 'question rapide', 'bravaux', 'caisse', 'connaissez']
	],
	[
		'03',
		'Découverte',
		[
			'projet',
			'chauffage',
			'chauffé',
			'facture',
			'confort',
			'menuiserie',
			'photovoltaïque',
			'climatisation',
			'pompe à chaleur',
			'isolation',
			'travaux',
			'économie'
		]
	],
	[
		'04',
		'Prise d’adresse',
		[
			'adresse',
			'habitez',
			'coordonnées',
			'catalogue gratuit',
			'vous êtes monsieur',
			'vous êtes madame'
		]
	],
	[
		'05',
		'Notion de prix',
		['prix', 'tarif', 'budget', 'aides', 'chiffrage', 'estimation', 'coût', 'galerie']
	],
	[
		'06',
		'Prise de rendez-vous',
		[
			'rendez-vous',
			'rendez vous',
			'rdv',
			'disponible',
			'vendredi',
			'lundi',
			'mardi',
			'mercredi',
			'jeudi',
			'secteur',
			'créneau'
		]
	],
	[
		'07',
		'Confirmation',
		['confirmation', 'confirmer', 'confirme', 'sms', 'on se dit', 'c’est noté', 'c est noté']
	],
	[
		'08',
		'Confortation',
		[
			'bonne journée',
			'bonne soirée',
			'merci',
			'au revoir',
			'à bientôt',
			'repassez',
			'stand',
			'n’hésitez pas',
			'n hésitez pas'
		]
	]
] as const;

const BILAN_QUALIF = [
	[
		1,
		'Propriétaire et décisionnaire',
		['propriétaire', 'proprietaire', 'locataire', 'usufruit', 'compromis', 'tutelle', 'curatelle']
	],
	[
		2,
		'Rendez-vous sous 48 heures',
		['48 heures', '48h', 'deux jours', 'demain', 'après-demain', 'apres-demain']
	],
	[
		3,
		'Tous les décisionnaires présents',
		[
			'conjoint',
			'votre femme',
			'votre mari',
			'décisionnaires',
			'decissionnaires',
			'tous les deux',
			'tous les 2'
		]
	],
	[
		4,
		'Rendez-vous d’au moins 1 h 30',
		['1h30', '1 h 30', 'une heure trente', 'une heure et demie', 'comptez une heure']
	],
	[
		5,
		'Produit de la gamme Bravaux',
		[
			'bravaux',
			'normabaie',
			'photovoltaïque',
			'photovoltaique',
			'climatisation',
			'pompe à chaleur',
			'pompe a chaleur',
			'ballon thermodynamique',
			'menuiserie',
			'isolation',
			'toiture',
			'façade',
			'facade'
		]
	],
	[6, 'Confirmation avec Monsieur', ['monsieur', 'confirmer avec', 'confirmation avec']]
] as const;

const BILAN_DECOUVERTE = [
	[
		1,
		'Nombre de personnes dans le foyer',
		['combien', 'foyer', 'enfants', 'conjoint', 'à la maison', 'a la maison']
	],
	[
		2,
		'Ancienneté dans la maison',
		['longtemps', 'installés', 'installes', 'quartier', 'depuis combien', 'années', 'annees']
	],
	[
		3,
		'Attachement au logement',
		['plais', 'déménager', 'demenager', 'vendre', 'rester', 'maison de famille']
	],
	[
		4,
		'Dernier gros investissement',
		[
			'travaux',
			'toiture',
			'fenêtres',
			'fenetres',
			'voiture',
			'améliorations',
			'ameliorations',
			'rénov'
		]
	],
	[
		5,
		'Métier / ancien métier',
		[
			'métier',
			'metier',
			'travail',
			'secteur d’activité',
			'secteur d activite',
			'retraite',
			'retraité',
			'retraite'
		]
	],
	[6, 'Situation fiscale', ['imposable', 'impôt', 'impot', 'revenu', 'fiscal', 'tranche']],
	[
		7,
		'Mode de chauffage et coût',
		[
			'chauffage',
			'chauffé',
			'chauffe',
			'électrique',
			'electrique',
			'gaz',
			'fioul',
			'radiateurs',
			'facture',
			'consommation',
			'bilan thermique'
		]
	],
	[
		8,
		'Connaissance du produit / concurrence',
		[
			'connaissez',
			'renseigné',
			'renseigne',
			'concurrence',
			'estimation ailleurs',
			'marché',
			'marche',
			'regardé',
			'regarde',
			'compar'
		]
	],
	[
		9,
		'Fourchette tarifaire concurrente',
		['fourchette', 'annoncé', 'annonce', 'devis', 'combien ils', 'combien vous']
	],
	[
		10,
		'Âge du foyer',
		['âge', 'age', 'génération', 'generation', 'jeunes retraités', 'jeunes retraites', 'retraite']
	],
	[
		11,
		'Priorités et échéance',
		[
			'prioriser',
			'priorité',
			'priorite',
			'changer',
			'pour quand',
			'échéance',
			'echeance',
			'délai',
			'delai'
		]
	]
] as const;

function sansAccentsBas(s: string): string {
	return s
		.toLowerCase()
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '');
}

function phrasePour(transcript: string, mots: readonly string[]): string | null {
	const phrases = transcript
		.replace(/\[\d{1,2}:\d{2}(?::\d{2})?\]/g, ' ')
		.split(/(?<=[.!?…])\s+|\n+/)
		.map((p) => p.trim())
		.filter((p) => p.length > 3);
	for (const phrase of phrases) {
		const low = sansAccentsBas(phrase);
		if (mots.some((m) => low.includes(sansAccentsBas(m)))) {
			return phrase.length > 200 ? `${phrase.slice(0, 197)}…` : phrase;
		}
	}
	return null;
}

function statutPresence(transcript: string, mots: readonly string[]): boolean {
	const low = sansAccentsBas(transcript);
	return mots.some((m) => low.includes(sansAccentsBas(m)));
}

function analyseBilanExpress(
	transcript: string,
	canal: string,
	dureeSec: number,
	avertissement: string
) {
	const propre = transcript.replace(/\[\d{1,2}:\d{2}(?::\d{2})?\]/g, ' ').trim();
	const mots = propre.split(/\s+/).filter((w) => /[a-zA-ZÀ-ÿ0-9]/.test(w));
	const nbMots = mots.length;
	const nbQuestions = (propre.match(/\?/g) || []).length;
	const etapesModele: readonly (readonly [string, string, readonly string[]])[] =
		canal === 'gms' ? BILAN_ETAPES_GMS : BILAN_ETAPES_PAP;
	const etapes = etapesModele.map(([code, nom, motifs]) => {
		const vu = statutPresence(propre, motifs);
		return { code, nom, statut: vu ? 'Repéré' : 'Non repéré' };
	});
	const etapesVues = etapes.filter((e) => e.statut === 'Repéré');
	const qualification = BILAN_QUALIF.map(([critere, libelle, motifs]) => {
		const vu = statutPresence(propre, motifs);
		let statut = 'À vérifier (agenda / CRM)';
		if (critere === 1) {
			statut = statutPresence(propre, ['locataire', 'usufruit', 'tutelle', 'curatelle'])
				? 'Non valide (à confirmer)'
				: statutPresence(propre, ['propriétaire', 'proprietaire'])
					? 'À confirmer'
					: 'Non observé';
		} else if (critere === 3) {
			statut = vu ? 'À confirmer' : 'Non observé';
		} else if (critere === 4) {
			statut = vu ? 'À confirmer' : 'Non observé';
		} else if (critere === 6) {
			statut = vu ? 'À confirmer' : 'Non observé';
		} else if (critere === 2) {
			statut = vu ? 'À confirmer dans l’agenda' : 'Non observé';
		} else if (critere === 5) {
			statut = vu ? 'Repéré dans l’échange (à confirmer catalogue)' : 'Non observé';
		}
		return { critere, libelle, statut };
	});
	const decouverte = BILAN_DECOUVERTE.map(([point, libelle, motifs]) => {
		const vu = statutPresence(propre, motifs);
		return { point, libelle, statut: vu ? 'Évoqué' : 'Non évoqué' };
	});
	const pointsForts: { titre: string; citation: string; pourquoi: string }[] = [];
	if (etapesVues.length > 0) {
		const premiere = etapesVues[0];
		const citation =
			phrasePour(propre, etapesModele.find((e) => e[0] === premiere.code)?.[2] ?? []) ?? '';
		if (citation) {
			pointsForts.push({
				titre: `Étape ${premiere.code} · ${premiere.nom} abordée`,
				citation,
				pourquoi: 'Cette étape de la trame est identifiable dans l’échange.'
			});
		}
	}
	if (nbQuestions >= 2) {
		const citation = phrasePour(propre, ['?']) ?? propre.slice(0, 180);
		pointsForts.push({
			titre: 'Questions posées au prospect',
			citation,
			pourquoi: `${nbQuestions} questions repérées : la découverte est engagée, à approfondir avec des relances ouvertes.`
		});
	}
	if (pointsForts.length === 0) {
		pointsForts.push({
			titre: 'Échange capté',
			citation: propre.slice(0, 180),
			pourquoi: 'La transcription fournit une base exploitable pour un premier repérage.'
		});
	}
	const etapesManquantes = etapes
		.filter((e) => e.statut === 'Non repéré')
		.map((e) => `${e.code} ${e.nom}`);
	const axes: { titre: string; citation: string; conseil: string }[] = [];
	for (const manque of etapesManquantes.slice(0, 3)) {
		axes.push({
			titre: `Étape non repérée : ${manque}`,
			citation: '',
			conseil: `Prépare une formulation simple pour intégrer « ${manque} » naturellement à la prochaine visite.`
		});
	}
	if (axes.length === 0) {
		axes.push({
			titre: 'Approfondir la reformulation',
			citation: '',
			conseil:
				'Après chaque réponse du prospect, reformule ce que tu as compris avant de passer à la suite.'
		});
	}
	const resume = [
		`Échange transcrit : ${nbMots} mots${dureeSec > 0 ? ` · ${Math.floor(dureeSec / 60)} min ${dureeSec % 60} s` : ''}.`,
		`${etapesVues.length} étape(s) de la trame repérée(s) sur ${etapes.length}.`,
		`${decouverte.filter((d) => d.statut === 'Évoqué').length} point(s) de découverte évoqué(s) sur 11 · ${nbQuestions} question(s) repérée(s).`
	];
	return {
		source: 'express',
		avertissement,
		resume,
		points_forts: pointsForts,
		axes_de_progres: axes,
		etapes,
		qualification,
		decouverte,
		prochaine_action:
			etapesManquantes.length > 0
				? `Prochaine visite : intégrer naturellement l’étape ${etapesManquantes[0]}.`
				: 'Prochaine visite : poser au moins une question ouverte de plus et reformuler la réponse du prospect.'
	};
}

function promptBilanVisite(canal: string): string {
	return `Tu es un coach commercial Hunter. Tu analyses la transcription d’une visite réelle (canal ${canal === 'gms' ? 'GMS / galerie marchande' : 'porte-à-porte'}). Tu n’étais pas présent : utilise uniquement la transcription fournie. Une seule micro a enregistré les deux interlocuteurs : ne prétends pas identifier avec certitude qui a dit quoi.

Référentiel PAP : 00 Attitude/posture/espace; 01 Ambiance; 02 Présentation et prise de contact; 03 Découverte; 04 Prise d’adresse; 05 Notion de prix; 06 Prise de rendez-vous; 07 Confirmation; 08 Confortation.
Référentiel GMS : mêmes étapes 00 à 08, adaptées à la galerie (se tenir à ~1 m du stand, occuper l’allée, flyer, humour léger, cas locataire, prise de coordonnées, présence dans la galerie, RDV, SMS).
6 critères de qualification : 1 propriétaire et décisionnaire (locataire/usufruitier/compromis/tutelle/curatelle non décisionnaires); 2 RDV sous 48 h; 3 tous les décisionnaires présents; 4 RDV ≥ 1 h 30; 5 produit de la gamme Bravaux; 6 si RDV pris avec Madame, confirmer le jour même avec Monsieur.
11 points de découverte : 1 nombre de personnes dans le foyer; 2 ancienneté dans la maison; 3 attachement au logement; 4 dernier gros investissement; 5 métier/ancien métier; 6 situation fiscale; 7 mode de chauffage et coût; 8 connaissance du produit/concurrence; 9 fourchette tarifaire concurrente uniquement si le point 8 a reçu une réponse positive; 10 âge du foyer; 11 priorités et échéance du projet.

Règles : cite de courts extraits exacts; n’invente rien; écris « non observé » si absent; ne juge jamais la personnalité, l’accent, l’origine, l’âge, le genre ou la situation sociale; distingue faits et hypothèses; maximum 3 axes de progrès concrets avec une reformulation; signale les prétextes, fausses informations, promesses non vérifiables ou pressions dans un avertissement, sans accuser sans preuve; ne récompense pas la manipulation; sois direct, bienveillant et actionnable. En GMS, tiens compte de la brièveté de l’échange.

Réponds uniquement en JSON valide avec exactement ces clés :
{"resume":["3 phrases max"],"points_forts":[{"titre":"","citation":"","pourquoi":""}],"axes_de_progres":[{"titre":"","citation":"","conseil":""}],"etapes":[{"code":"00","nom":"","statut":"Repéré|Partiel|Non repéré"}],"qualification":[{"critere":1,"libelle":"","statut":""}],"decouverte":[{"point":1,"libelle":"","statut":"Évoqué|Partiel|Non évoqué"}],"prochaine_action":"","avertissement":""}`;
}

async function analyserBilanIA(transcript: string, canal: string): Promise<any> {
	const apiKey = (process.env.NEXUS_AI_API_KEY || process.env.DEEPSEEK_API_KEY || '').trim();
	if (!apiKey) throw new Error('Clé IA non configurée côté serveur.');
	const base = (
		process.env.NEXUS_AI_BASE_URL ||
		process.env.DEEPSEEK_BASE_URL ||
		'https://api.deepseek.com'
	)
		.trim()
		.replace(/\/+$/, '');
	const model = (
		process.env.NEXUS_AI_MODEL ||
		process.env.DEEPSEEK_MODEL ||
		'deepseek-chat'
	).trim();
	const url = /\/chat\/completions$/.test(base)
		? base
		: base.endsWith('/v1')
			? `${base}/chat/completions`
			: base.includes('deepseek.com')
				? `${base}/chat/completions`
				: `${base}/v1/chat/completions`;
	const payload = {
		model,
		temperature: 0.25,
		max_tokens: 9000,
		response_format: { type: 'json_object' },
		messages: [
			{ role: 'system', content: promptBilanVisite(canal) },
			{ role: 'user', content: `Transcription de la visite :\n${transcript}` }
		]
	};
	let response = await fetch(url, {
		method: 'POST',
		headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
		body: JSON.stringify(payload)
	});
	if (!response.ok && response.status === 400) {
		const { response_format: _ignore, ...sansFormat } = payload;
		response = await fetch(url, {
			method: 'POST',
			headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
			body: JSON.stringify(sansFormat)
		});
	}
	if (!response.ok) {
		const detail = (await response.text().catch(() => '')).slice(0, 180);
		throw new Error(`IA HTTP ${response.status}${detail ? ` : ${detail}` : ''}`);
	}
	const data: any = await response.json();
	const brut = String(data?.choices?.[0]?.message?.content ?? '').trim();
	const json = brut
		.replace(/^```(?:json)?\s*/i, '')
		.replace(/\s*```$/i, '')
		.trim();
	const parsed = JSON.parse(json);
	if (!parsed || !Array.isArray(parsed.resume)) throw new Error('Réponse IA invalide.');
	return {
		source: 'ia',
		avertissement: typeof parsed.avertissement === 'string' ? parsed.avertissement : '',
		resume: parsed.resume,
		points_forts: Array.isArray(parsed.points_forts) ? parsed.points_forts : [],
		axes_de_progres: Array.isArray(parsed.axes_de_progres) ? parsed.axes_de_progres : [],
		etapes: Array.isArray(parsed.etapes) ? parsed.etapes : [],
		qualification: Array.isArray(parsed.qualification) ? parsed.qualification : [],
		decouverte: Array.isArray(parsed.decouverte) ? parsed.decouverte : [],
		prochaine_action: typeof parsed.prochaine_action === 'string' ? parsed.prochaine_action : ''
	};
}

export const bilanVisite = httpAction(async (ctx, request) => {
	if (request.method === 'OPTIONS') return json({ ok: true }, 204);
	if (request.method !== 'POST') {
		return json({ ok: false, error: 'Méthode non autorisée.' }, 405);
	}
	const identity = await getIdentity(ctx);
	if (!identity) return json({ ok: false, error: 'Session expirée. Reconnecte-toi.' }, 401);
	const body = await readJson(request);
	const canal = body?.canal === 'gms' ? 'gms' : 'porte_a_porte';
	const dureeSec = Math.max(0, Math.min(14400, Math.round(Number(body?.dureeSec) || 0)));
	const segmentsBruts = Array.isArray(body?.segments) ? body.segments : [];
	const segments = segmentsBruts
		.map((s: any) => ({
			t: Math.max(0, Math.round(Number(s?.t) || 0)),
			text: typeof s?.text === 'string' ? s.text.trim() : ''
		}))
		.filter((s) => s.text.length > 0)
		.slice(0, 400);
	const transcriptSegments = segments
		.map(
			(s) =>
				`[${String(Math.floor(s.t / 60)).padStart(2, '0')}:${String(s.t % 60).padStart(2, '0')}] ${s.text}`
		)
		.join('\n');
	const transcript = (transcriptSegments || text(body?.transcript) || '').slice(0, 40000).trim();
	if (transcript.length < 12) {
		return json(
			{ ok: false, error: 'La transcription est trop courte pour générer un bilan.' },
			400
		);
	}
	try {
		const recap = await analyserBilanIA(transcript, canal);
		return json({ ok: true, recap });
	} catch (e) {
		const raison = e instanceof Error ? e.message : 'Erreur inconnue';
		const avertissement = raison.includes('Clé IA')
			? 'Analyse IA non configurée côté serveur : récap express généré à partir de la transcription.'
			: `Analyse IA momentanément indisponible (${raison.slice(0, 120)}) : récap express généré à partir de la transcription.`;
		const recap = analyseBilanExpress(transcript, canal, dureeSec, avertissement);
		return json({ ok: true, recap });
	}
});

// POST /api/mobile/presence — heartbeat de présence sur la carte et positions
// des autres commerciaux de la même agence. Une absence (actif: false) retire
// immédiatement l'utilisateur ; sans heartbeat, il disparaît après le TTL.
export const presenceMobile = httpAction(async (ctx, request) => {
	if (request.method === 'OPTIONS') return json({ ok: true }, 204);
	if (request.method !== 'POST') {
		return json({ ok: false, error: 'Méthode non autorisée.' }, 405);
	}
	const identity = await getIdentity(ctx);
	if (!identity) return json({ ok: false, error: 'Session expirée. Reconnecte-toi.' }, 401);
	const body = await readJson(request);
	const actif = body?.actif !== false;
	const latitude = Number(body?.latitude);
	const longitude = Number(body?.longitude);
	if (actif && (!Number.isFinite(latitude) || !Number.isFinite(longitude))) {
		return json({ ok: false, error: 'Position invalide.' }, 400);
	}
	try {
		await ctx.runMutation(api.presence.heartbeat, {
			latitude: actif ? latitude : 0,
			longitude: actif ? longitude : 0,
			actif
		});
		const presences = actif ? await ctx.runQuery(api.presence.equipe, {}) : [];
		return json({ ok: true, presences });
	} catch (e) {
		const message = e instanceof Error ? e.message : 'Présence indisponible.';
		return json({ ok: false, error: message }, 400);
	}
});
