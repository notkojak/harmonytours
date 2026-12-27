import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';
import { authTables } from '@convex-dev/auth/server';

// Table `users` étendue avec le profil métier de Harmony.
// Tous les nouveaux champs sont optionnels pour préserver la compatibilité.
const users = defineTable({
	name: v.optional(v.string()),
	email: v.optional(v.string()),
	phone: v.optional(v.string()),
	image: v.optional(v.string()),
	emailVerificationTime: v.optional(v.number()),
	phoneVerificationTime: v.optional(v.number()),
	isAnonymous: v.optional(v.boolean()),
	firstName: v.optional(v.string()),
	lastName: v.optional(v.string()),
	birthDate: v.optional(v.string()),
	role: v.optional(
		v.union(
			v.literal('administrateur'),
			v.literal('directeur de zone'),
			v.literal('animateur de zone'),
			v.literal('animateur'), // ancien libellé, accepté pour les comptes existants
			v.literal("directeur d'agence"),
			v.literal("animateur d'équipe"),
			v.literal('commercial')
		)
	),
	agencyId: v.optional(v.id('agences')),
	dateEntree: v.optional(v.number()),
	statut: v.optional(v.union(v.literal('actif'), v.literal('viré'))),
	firedAt: v.optional(v.number()),
	roleHistory: v.optional(v.array(v.object({ role: v.string(), at: v.number() }))),
	zone: v.optional(v.string()),
	photo: v.optional(v.string())
})
	.index('email', ['email'])
	.index('phone', ['phone'])
	.index('by_agency', ['agencyId']);

// Agences de l'entreprise (créées par l'administrateur uniquement).
const agences = defineTable({
	name: v.string(),
	zone: v.optional(v.string()),
	createdBy: v.optional(v.id('users'))
})
	.index('by_name', ['name'])
	.index('by_zone', ['zone']);

// Réponses des « Questions découverte » : stockées dans un champ structuré du
// contact (et plus dans la note, qui reste du texte libre).
export const qualifValidator = v.object({
	foyer: v.optional(v.string()),
	habite: v.optional(v.string()),
	plait: v.optional(v.string()),
	achat: v.optional(v.string()),
	achatDetail: v.optional(v.string()),
	metierMme: v.optional(v.string()),
	metierM: v.optional(v.string()),
	imposable: v.optional(v.string()),
	chauffage: v.optional(v.string()),
	chauffageCout: v.optional(v.string()),
	connait: v.optional(v.string()),
	concurrence: v.optional(v.string()),
	age: v.optional(v.string()),
	changer: v.optional(v.string()),
	pourQuand: v.optional(v.string()),
	soncas: v.optional(v.array(v.string()))
});

// Contacts (clients potentiels) créés par les employés.
const contacts = defineTable({
	// Questions découverte : structuré, hors note.
	qualif: v.optional(qualifValidator),
	name: v.string(),
	// Civilité du contact pour la fiche contact imprimable : choix multiple
	// possible (un couple = « M. » + « Mme »).
	civilites: v.optional(v.array(v.union(v.literal('M.'), v.literal('Mme'), v.literal('Melle')))),
	// Ancien champ mono-valeur : conservé pour les données déjà saisies.
	civilite: v.optional(v.union(v.literal('M.'), v.literal('Mme'), v.literal('Melle'))),
	address: v.optional(v.string()),
	// Adresse structurée : le libellé BAN reste dans `address` (affichage),
	// les composantes servent au rattachement aux zones, aux doublons et aux
	// tournées.
	addressStreet: v.optional(v.string()),
	addressPostalCode: v.optional(v.string()),
	addressCity: v.optional(v.string()),
	latitude: v.optional(v.number()),
	longitude: v.optional(v.number()),
	phone: v.optional(v.string()),
	// Téléphone normalisé (chiffres seuls) : détection de doublons.
	phoneKey: v.optional(v.string()),
	// Nom normalisé sans accents : détection de doublons par agence.
	nameKey: v.optional(v.string()),
	projet: v.optional(v.string()),
	// Suppression douce : la fiche et ses ventes restent en base et
	// réapparaissent tant que la purge n'est pas demandée.
	deletedAt: v.optional(v.number()),
	deletedBy: v.optional(v.id('users')),
	source: v.optional(
		v.union(v.literal('TAP'), v.literal('GMS'), v.literal('PHONE'), v.literal('LEAD'))
	),
	note: v.optional(v.string()),
	statut: v.optional(v.union(v.literal('actif'), v.literal('traité'))),
	recontacts: v.optional(v.array(v.object({ date: v.number(), response: v.string() }))),
	followUp: v.optional(
		v.object({
			type: v.union(v.literal('rappel'), v.literal('rdv')),
			date: v.string(),
			time: v.optional(v.string()),
			// Commercial rattaché au RDV (nom affiché), autre que le créateur du contact.
			commercial: v.optional(v.string()),
			// Lien fiable vers le commercial (le nom ci-dessus reste l'affichage
			// historique ; il ne sert plus de clé de calcul).
			commercialId: v.optional(v.id('users')),
			// Statut du RDV : non renseigné = en attente (bleu).
			status: v.optional(
				v.union(
					v.literal('annulé'),
					v.literal('déballé'),
					v.literal('vendu'),
					v.literal('à reprogrammer')
				)
			),
			// Type de RDV placé : confortation (validation client) ou gestion dossier.
			motif: v.optional(v.union(v.literal('confortation'), v.literal('gestion'))),
			// Raison de non-vente renseignée quand le RDV est passé en « déballé ».
			nonVenteReason: v.optional(v.string()),
			// Code normalisé de la raison (taxonomie partagée, agrégée dans les
			// bilans) : le texte libre reste dans `nonVenteReason`.
			nonVenteCode: v.optional(v.string()),
			// Raison d'annulation renseignée quand le RDV est passé en « annulé ».
			annulationReason: v.optional(v.string()),
			annulationCode: v.optional(v.string()),
			// Horodatage (ms) de la mise en « annulé » du RDV.
			annulationDate: v.optional(v.number())
		})
	),
	// Historique des RDV placés : conservé même si le suivi courant repasse en rappel.
	// Chaque entrée garde la raison du passage en rappel et, quand le RDV était
	// clos avant ce passage, son issue complète (statut, raison de non-vente,
	// annulation, motif, commercial, date planifiée) : repasser un RDV déballé en
	// rappel ne l'efface donc pas, il reste lisible dans l'historique.
	rdvHistory: v.optional(
		v.array(
			v.object({
				at: v.number(),
				// Type du suivi archivé : RDV (défaut, entrées plus anciennes) ou rappel.
				type: v.optional(v.union(v.literal('rdv'), v.literal('rappel'))),
				reason: v.optional(v.string()),
				status: v.optional(
					v.union(
						v.literal('annulé'),
						v.literal('déballé'),
						v.literal('vendu'),
						v.literal('à reprogrammer')
					)
				),
				nonVenteReason: v.optional(v.string()),
				nonVenteCode: v.optional(v.string()),
				annulationReason: v.optional(v.string()),
				annulationCode: v.optional(v.string()),
				annulationDate: v.optional(v.number()),
				motif: v.optional(v.union(v.literal('confortation'), v.literal('gestion'))),
				commercial: v.optional(v.string()),
				date: v.optional(v.string())
			})
		)
	),
	// Le contact devient un client dès qu'une vente lui est rattachée.
	isClient: v.optional(v.boolean()),
	// Horodatage (ms) de la dernière impression de la fiche contact : permet de
	// savoir en un coup d'œil quelles fiches ont déjà été imprimées.
	printedAt: v.optional(v.number()),
	// Marquage « traité » : date du traitement et raison, conservées pour
	// l'historique de la fiche (retirer le marquage ne les efface pas).
	treatedAt: v.optional(v.number()),
	treatedReason: v.optional(v.string()),
	// Date du contact, corrigeable depuis la fiche web. Quand elle est renseignée,
	// elle remplace la date de création (`_creationTime`, non modifiable) partout
	// où le contact est daté : fiche contact, annonce de RDV, impression.
	dateContact: v.optional(v.number()),
	agencyId: v.optional(v.id('agences')),
	createdBy: v.optional(v.id('users')),
	// Fiche absorbée par une fusion de doublons : la fiche source est archivée
	// et pointe vers la fiche principale, pour garder une trace de l'opération.
	mergedInto: v.optional(v.id('contacts'))
})
	.index('by_agency', ['agencyId'])
	.index('by_createdBy', ['createdBy'])
	.index('by_phone_key', ['phoneKey'])
	.index('by_agency_phone_key', ['agencyId', 'phoneKey'])
	.index('by_agency_name_key', ['agencyId', 'nameKey']); // Ventes : un contact devient client via une ou plusieurs ventes. Chaque vente
// contient plusieurs produits (TVA + montant HT) et son vendeur.
// Le statut de la vente peut être : en attente (défaut — pas encore
// validée), valide, erreur ou annulée.
const ventes = defineTable({
	contactId: v.id('contacts'),
	vendeurId: v.id('users'),
	vendeurName: v.string(),
	// Binôme crédité de la vente (1 ou 2 personnes), figé au moment de la vente.
	// Avant, le binôme était recalculé depuis le contact (créateur + commercial
	// du RDV + vendeurs de toutes ses ventes) : la même vente pouvait finir avec
	// trois « associés ». La vente porte désormais son propre binôme ; modifier
	// le contact ou une autre vente ne change plus son attribution.
	binomeIds: v.optional(v.array(v.id('users'))),
	statut: v.optional(
		v.union(v.literal('en attente'), v.literal('valide'), v.literal('erreur'), v.literal('annulée'))
	),
	// Erreur de dossier liée à la vente (posée par un manager) : documents
	// manquants, note argumentée, date et auteur.
	erreur: v.optional(
		v.object({
			manquants: v.array(v.string()),
			note: v.string(),
			at: v.number(),
			par: v.optional(v.string())
		})
	),
	date: v.number(),
	produits: v.array(
		v.object({
			produit: v.string(),
			// Conservé optionnel pour les ventes existantes ; plus utilisé dans l'UI.
			famille: v.optional(v.string()),
			// Taux conservé uniquement pour les ventes historiques.
			tva: v.optional(v.number()),
			montantHT: v.number()
		})
	),
	// Ancien détail TVA conservé uniquement pour valider les documents historiques.
	// Les nouvelles saisies enregistrent directement les totaux HT et TTC.
	tvaDetail: v.optional(
		v.array(
			v.object({
				taux: v.number(),
				montant: v.number()
			})
		)
	),
	totalHT: v.number(),
	// Ancien total dérivé, conservé facultatif pour compatibilité historique.
	totalTVA: v.optional(v.number()),
	totalTTC: v.number(),
	// Dates de pose (installation, livraison) rattachées à la vente : elles
	// apparaissent dans l'agenda et ne comptent dans aucune statistique de RDV.
	datesPoses: v.optional(
		v.array(
			v.object({
				id: v.string(),
				date: v.string(),
				time: v.optional(v.string()),
				note: v.optional(v.string())
			})
		)
	),
	// Vente confortée : le client a confirmé après réflexion. Sert au suivi
	// commercial, sans changer le calcul du CA. Remplacé par `suivi` ci-dessous.
	confortee: v.optional(v.boolean()),
	// Avancement du dossier après la vente, déduit des dates : date de pose ⇒
	// « posée », sinon date de métrage ⇒ « métrée ». Les cinq autres valeurs ne
	// sont plus écrites, elles restent déclarées pour les documents existants.
	suivi: v.optional(
		v.union(
			v.literal('à conforter'),
			v.literal('à rattraper'),
			v.literal('confortée'),
			v.literal('métré programmé'),
			v.literal('métrée'),
			v.literal('pose programmée'),
			v.literal('posée')
		)
	),
	// Dates du dossier, saisies depuis la fiche client/vente (jamais au moment de
	// la vente) : métrage technique et pose. `datePose` est recopiée dans
	// `datesPoses` pour rester visible dans l'agenda.
	dateMetrage: v.optional(v.string()),
	datePose: v.optional(v.string()),
	// Confirmation explicite que l'étape a bien eu lieu. Une date passée ne suffit
	// plus à considérer la pose / le métrage comme fait : tant que ces horodatages
	// sont vides, l'étape reste « à confirmer » et remonte dans les alertes.
	metrageConfirmeAt: v.optional(v.number()),
	poseConfirmeAt: v.optional(v.number()),
	// Paiement comptant ou financement ; pour un financement, `fiStatut` porte
	// l'état du dossier (en attente / accepté / refusé). `fiAccepte` reste écrit
	// pour les documents créés avant l'arrivée des trois états.
	paiement: v.optional(v.union(v.literal('comptant'), v.literal('financement'))),
	fiStatut: v.optional(v.union(v.literal('en attente'), v.literal('accepté'), v.literal('refusé'))),
	fiAccepte: v.optional(v.boolean()),
	// Date du dernier changement de statut : sert à mesurer l'ancienneté d'une
	// vente « en attente » (relance du manager).
	statutChangedAt: v.optional(v.number()),
	// Suppression douce : une vente supprimée n'apparaît plus mais reste
	// auditable et restaurable.
	deletedAt: v.optional(v.number()),
	deletedBy: v.optional(v.id('users')),
	agencyId: v.optional(v.id('agences'))
})
	.index('by_contact', ['contactId'])
	.index('by_vendeur', ['vendeurId'])
	.index('by_agency_date', ['agencyId', 'date']);

// Schéma final du projet Harmony. Les tables d'authentification (users,
// authAccounts, authSessions, authVerifiers) sont fournies par Convex Auth.

// Leads issus des landing pages (formulaire simulateur).
const leads = defineTable({
	nom: v.string(),
	telephone: v.string(),
	phoneKey: v.string(),
	codePostal: v.string(),
	offre: v.string(),
	reponses: v.optional(v.any()),
	resultat: v.optional(v.string()),
	creneau: v.optional(v.string()),
	source: v.optional(v.string()),
	utmSource: v.optional(v.string()),
	utmMedium: v.optional(v.string()),
	utmCampaign: v.optional(v.string()),
	utmContent: v.optional(v.string()),
	utmTerm: v.optional(v.string()),
	fbclid: v.optional(v.string()),
	pagePath: v.optional(v.string()),
	statut: v.optional(
		v.union(
			v.literal('nouveau'),
			v.literal('a_rappeler'),
			v.literal('rdv'),
			v.literal('devis'),
			v.literal('gagne'),
			v.literal('perdu'),
			v.literal('traite')
		)
	),
	// Statut précédent, restauré quand on retire un lead des traités.
	statutAvantTraite: v.optional(v.string()),
	note: v.optional(v.string()),
	// Contact créé quand le lead est transformé en rappel / rendez-vous.
	contactId: v.optional(v.id('contacts')),
	createdAt: v.number(),
	updatedAt: v.optional(v.number())
})
	.index('by_phone_key', ['phoneKey'])
	.index('by_statut', ['statut']);

export default defineSchema({
	...authTables,
	users,
	agences,
	contacts,
	ventes,
	leads,

	// Événements de l'agenda (réunion, formation, prospection, gestion dossier),
	// créés par les managers (admin, animateur, directeur d'agence).
	evenements: defineTable({
		type: v.union(
			v.literal('réunion'),
			v.literal('formation'),
			v.literal('prospection'),
			v.literal('gestion')
		),
		titre: v.string(),
		date: v.string(),
		start: v.string(),
		end: v.string(),
		secteur: v.optional(v.string()),
		membres: v.optional(v.array(v.id('users'))),
		// Sections de prospection : plusieurs secteurs + équipes dans un même
		// événement. Chaque section = nom d'équipe (optionnel) + secteur + membres.
		sections: v.optional(
			v.array(
				v.object({
					nom: v.optional(v.string()),
					secteur: v.string(),
					membres: v.array(v.id('users'))
				})
			)
		),
		agencyId: v.optional(v.id('agences')),
		createdBy: v.optional(v.id('users'))
	})
		.index('by_agency', ['agencyId'])
		.index('by_date', ['date']),

	// Pins « GMS » (grandes surfaces en cours) posés sur la carte : un point
	// avec un intitulé, lié à l'agence.
	gms: defineTable({
		externalId: v.string(),
		label: v.string(),
		latitude: v.number(),
		longitude: v.number(),
		agencyId: v.optional(v.id('agences')),
		createdAt: v.number(),
		// Planning hebdomadaire de la GMS (lundi → samedi) : pour chaque jour,
		// les membres affectés à l'ouverture et à la fermeture.
		planning: v.optional(
			v.array(
				v.object({
					jour: v.number(), // 0 = lundi … 5 = samedi
					ouvertures: v.array(v.id('users')),
					fermetures: v.array(v.id('users'))
				})
			)
		)
	})
		.index('by_externalId', ['externalId'])
		.index('by_createdAt', ['createdAt'])
		.index('by_agency', ['agencyId']),

	// Secteurs de prospection partagés par toute l'agence : polygones Mapbox et
	// date de dernière prospection pour piloter la prochaine tournée.
	zones: defineTable({
		// Identifiant externe (UUID généré côté client), utilisé par les features
		// dessinées sur la carte. Le `_id` Convex reste interne.
		externalId: v.string(),
		name: v.string(),
		lastProspected: v.optional(v.string()),
		createdAt: v.number(),
		// Couleur personnalisée du polygone (hex). Optionnel : les zones créées
		// avant l'ajout utilisent la couleur par défaut côté client.
		color: v.optional(v.string()),
		// Option « repasser en vert après 6 mois » : la zone perd sa couleur
		// personnalisée et devient verte une fois la dernière prospection
		// vieille de plus de 6 mois.
		greenWhenOld: v.optional(v.boolean()),
		// Anciennes affectations individuelles : gardées temporairement pour migration.
		commercialIds: v.optional(v.array(v.id('users'))),
		// Ancien champ mono-commercial : gardé temporairement pour migration.
		commercialId: v.optional(v.id('users')),
		// Agence propriétaire de la zone : chaque agence ne voit que ses zones.
		agencyId: v.optional(v.id('agences')),
		geometry: v.any()
	})
		.index('by_externalId', ['externalId'])
		.index('by_createdAt', ['createdAt'])
		.index('by_agency', ['agencyId']),

	// Arbres de progression (gamification) : étapes validées par employé, du bas
	// vers le haut. Chaque arbre (`tree`) est un parcours distinct (intégration,
	// tram de prospection…), avec ses propres étapes validées par les managers.
	progressions: defineTable({
		userId: v.id('users'),
		tree: v.optional(v.string()),
		validated: v.array(v.string()),
		updatedAt: v.number()
	})
		// by_user : docs créés avant l'ajout du champ `tree` (traités comme
		// l'arbre d'intégration) — conservé pour la compatibilité.
		.index('by_user', ['userId'])
		.index('by_user_tree', ['userId', 'tree']),

	// Objectifs mensuels (CA + RDV) fixés par le directeur d'agence pour ses
	// employés. `mois` est au format « YYYY-MM ».
	objectifs: defineTable({
		userId: v.id('users'),
		mois: v.string(),
		ca: v.number(),
		rdv: v.number()
	})
		.index('by_user_mois', ['userId', 'mois'])
		.index('by_mois', ['mois']),

	// Portes de prospection (BeastDoor) importées depuis l'app mobile, liées à
	// l'employé propriétaire (Pierre Torres via son `deviceId` de tablette).
	// Tables isolées : la BDD métier principale (contacts, ventes, zones) reste
	// intacte. Chaque ligne est un upsert idempotent par `id` (UUID mobile).
	portesBeastdoor: defineTable({
		id: v.string(),
		areaId: v.optional(v.string()),
		label: v.string(),
		street: v.optional(v.string()),
		postalCode: v.optional(v.string()),
		city: v.string(),
		latitude: v.optional(v.number()),
		longitude: v.optional(v.number()),
		status: v.optional(v.string()),
		score: v.optional(v.number()),
		notes: v.optional(v.string()),
		contactName: v.optional(v.string()),
		phone: v.optional(v.string()),
		email: v.optional(v.string()),
		nextActionAt: v.optional(v.number()),
		createdByName: v.optional(v.string()),
		createdAt: v.number(),
		updatedAt: v.number(),
		deletedAt: v.optional(v.number()),
		syncedAt: v.optional(v.number()),
		deviceId: v.optional(v.string()),
		userId: v.id('users'),
		agencyId: v.optional(v.id('agences'))
	})
		.index('by_doc_id', ['id'])
		.index('by_user', ['userId'])
		.index('by_user_status', ['userId', 'status'])
		.index('by_agency', ['agencyId'])
		// Pull incrémental de l'app (§ coût Convex) : on ne lit que les lignes
		// modifiées depuis `lastSyncAt` au lieu de toute l'agence.
		.index('by_agency_updated', ['agencyId', 'updatedAt'])
		.index('by_user_updated', ['userId', 'updatedAt']),

	// Compteurs GMS quotidiens importés depuis l'app mobile (tablette BeastDoor) :
	// salutations, flyers, questions, contacts et RDV par jour. Alimente le
	// « Bilan GMS ».
	gmsStatsBeastdoor: defineTable({
		id: v.string(),
		date: v.string(), // 'YYYY-MM-DD'
		salutation: v.number(),
		flyer: v.number(),
		question: v.number(),
		contact: v.optional(v.number()),
		rdv: v.optional(v.number()),
		createdAt: v.number(),
		updatedAt: v.number(),
		deletedAt: v.optional(v.number()),
		syncedAt: v.optional(v.number()),
		deviceId: v.optional(v.string()),
		userId: v.id('users')
	})
		.index('by_doc_id', ['id'])
		.index('by_user', ['userId'])
		.index('by_user_date', ['userId', 'date'])
		.index('by_user_updated', ['userId', 'updatedAt']),

	// Passages (visites) sur les portes importées : chaque passage porte un
	// statut (non présent, traité/refus, RDV, contact, étude…) et une date
	// `visitedAt` (timestamp ms), source du bilan par jour et par mois.
	visitesBeastdoor: defineTable({
		id: v.string(),
		addressId: v.string(),
		status: v.optional(v.string()),
		note: v.optional(v.string()),
		productType: v.optional(v.string()),
		revenueCents: v.optional(v.number()),
		splitWithPartner: v.optional(v.boolean()),
		source: v.optional(v.string()),
		score: v.optional(v.number()),
		harmonyContactId: v.optional(v.string()),
		visitedAt: v.number(),
		createdAt: v.number(),
		updatedAt: v.number(),
		deletedAt: v.optional(v.number()),
		syncedAt: v.optional(v.number()),
		deviceId: v.optional(v.string()),
		userId: v.id('users'),
		agencyId: v.optional(v.id('agences'))
	})
		.index('by_doc_id', ['id'])
		.index('by_user', ['userId'])
		.index('by_user_visited', ['userId', 'visitedAt'])
		.index('by_agency', ['agencyId'])
		.index('by_agency_visited', ['agencyId', 'visitedAt'])
		.index('by_agency_updated', ['agencyId', 'updatedAt'])
		.index('by_user_updated', ['userId', 'updatedAt'])
		// Vérification « cette porte a-t-elle déjà un RDV ? » sans scan complet.
		.index('by_address_status', ['addressId', 'status']),

	// Contacts liés aux portes (tablette) : copie miroir du backend BeastDoor,
	// liés à l'utilisateur. Chaque ligne est un upsert idempotent par `id`.
	doorContactsBeastdoor: defineTable({
		id: v.string(),
		addressId: v.string(),
		firstName: v.optional(v.string()),
		lastName: v.optional(v.string()),
		phone: v.optional(v.string()),
		email: v.optional(v.string()),
		role: v.optional(v.string()),
		notes: v.optional(v.string()),
		createdAt: v.number(),
		updatedAt: v.number(),
		deletedAt: v.optional(v.number()),
		syncedAt: v.optional(v.number()),
		deviceId: v.optional(v.string()),
		userId: v.id('users'),
		agencyId: v.optional(v.id('agences'))
	})
		.index('by_doc_id', ['id'])
		.index('by_user', ['userId'])
		.index('by_agency', ['agencyId'])
		.index('by_agency_updated', ['agencyId', 'updatedAt'])
		.index('by_user_updated', ['userId', 'updatedAt']),

	// RDV liés aux portes (tablette) : copie miroir du backend BeastDoor.
	doorAppointmentsBeastdoor: defineTable({
		id: v.string(),
		addressId: v.string(),
		contactId: v.optional(v.string()),
		title: v.string(),
		scheduledAt: v.number(),
		status: v.string(),
		notes: v.optional(v.string()),
		phone: v.optional(v.string()),
		reminderMinutes: v.number(),
		durationMinutes: v.number(),
		createdAt: v.number(),
		updatedAt: v.number(),
		deletedAt: v.optional(v.number()),
		syncedAt: v.optional(v.number()),
		deviceId: v.optional(v.string()),
		userId: v.id('users'),
		agencyId: v.optional(v.id('agences'))
	})
		.index('by_doc_id', ['id'])
		.index('by_user', ['userId'])
		.index('by_agency', ['agencyId'])
		.index('by_agency_updated', ['agencyId', 'updatedAt'])
		.index('by_user_updated', ['userId', 'updatedAt'])
		.index('by_address', ['addressId']),

	// Notes de calendrier (tablette) : copie miroir du backend BeastDoor.
	calendarNotesBeastdoor: defineTable({
		id: v.string(),
		title: v.string(),
		dateDay: v.number(),
		timeStr: v.optional(v.string()),
		colorValue: v.optional(v.number()),
		notes: v.optional(v.string()),
		createdAt: v.number(),
		updatedAt: v.number(),
		deletedAt: v.optional(v.number()),
		syncedAt: v.optional(v.number()),
		deviceId: v.optional(v.string()),
		userId: v.id('users')
	})
		.index('by_doc_id', ['id'])
		.index('by_user', ['userId'])
		.index('by_user_updated', ['userId', 'updatedAt']),

	// Stats quotidiennes des portes (tablette) : refus / non présent par jour.
	porteStatsBeastdoor: defineTable({
		id: v.string(),
		date: v.string(), // 'YYYY-MM-DD'
		refus: v.number(),
		nonPresent: v.number(),
		createdAt: v.number(),
		updatedAt: v.number(),
		deletedAt: v.optional(v.number()),
		syncedAt: v.optional(v.number()),
		deviceId: v.optional(v.string()),
		userId: v.id('users')
	})
		.index('by_doc_id', ['id'])
		.index('by_user', ['userId'])
		.index('by_user_date', ['userId', 'date'])
		.index('by_user_updated', ['userId', 'updatedAt']),

	// Devis enregistrés : le chiffrage ne vit plus seulement dans le navigateur.
	// Ils sont rattachables à un contact et convertibles en vente.
	devis: defineTable({
		numero: v.string(),
		clientName: v.string(),
		contactId: v.optional(v.id('contacts')),
		lignes: v.array(
			v.object({
				uid: v.string(),
				ref: v.string(),
				designation: v.string(),
				detail: v.optional(v.string()),
				prixUnitaireHT: v.number(),
				quantite: v.number(),
				unite: v.string(),
				tva: v.number()
			})
		),
		remise: v.number(),
		totalHT: v.number(),
		totalTVA: v.number(),
		totalTTC: v.number(),
		// La DO négociée (conditions, remise, validation) est conservée telle quelle.
		opportunite: v.optional(v.any()),
		statut: v.union(
			v.literal('brouillon'),
			v.literal('envoyé'),
			v.literal('accepté'),
			v.literal('refusé')
		),
		venteId: v.optional(v.id('ventes')),
		createdBy: v.id('users'),
		agencyId: v.optional(v.id('agences')),
		createdAt: v.number(),
		updatedAt: v.number(),
		deletedAt: v.optional(v.number())
	})
		.index('by_contact', ['contactId'])
		.index('by_numero', ['numero'])
		.index('by_agency_updated', ['agencyId', 'updatedAt']),

	// Pièces jointes (devis signé, plan, photo de chantier, justificatif FI…).
	documents: defineTable({
		name: v.string(),
		storageId: v.string(),
		mimeType: v.optional(v.string()),
		size: v.optional(v.number()),
		category: v.string(),
		contactId: v.optional(v.id('contacts')),
		venteId: v.optional(v.id('ventes')),
		devisId: v.optional(v.id('devis')),
		uploadedBy: v.id('users'),
		uploadedAt: v.number(),
		deletedAt: v.optional(v.number())
	})
		.index('by_contact', ['contactId'])
		.index('by_vente', ['venteId'])
		.index('by_devis', ['devisId'])
		.index('by_uploaded', ['uploadedAt']),

	// Absences et indisponibilités : sans elles, l'agenda et la capacité de
	// l'équipe sont faux (un commercial en congé reste « disponible »).
	absences: defineTable({
		userId: v.id('users'),
		type: v.union(
			v.literal('congé'),
			v.literal('maladie'),
			v.literal('formation'),
			v.literal('autre')
		),
		start: v.string(), // 'YYYY-MM-DD'
		end: v.string(), // 'YYYY-MM-DD' (inclus)
		note: v.optional(v.string()),
		createdBy: v.id('users'),
		agencyId: v.optional(v.id('agences')),
		createdAt: v.number()
	})
		.index('by_agency_start', ['agencyId', 'start'])
		.index('by_user_start', ['userId', 'start']),

	// Campagnes de conquête de territoire (web ↔ Hunter).
	campagnes: defineTable({
		id: v.string(),
		name: v.string(),
		zoneExternalId: v.string(),
		geometry: v.any(),
		consigne: v.string(),
		agencyId: v.optional(v.id('agences')),
		// Ancien champ d'affectation individuelle, conservé optionnel pour les
		// campagnes existantes. Les nouvelles campagnes appartiennent à l'équipe
		// (agencyId) et ne sont plus liées à un commercial.
		assignedUserId: v.optional(v.id('users')),
		createdBy: v.id('users'),
		totalHouses: v.number(),
		inventoryStatus: v.string(),
		inventoryVersion: v.number(),
		inventoryError: v.optional(v.string()),
		status: v.string(),
		// Date à laquelle la campagne est devenue « Territoire acquis ».
		// Au bout d'un an, elle redevient une zone refaisable.
		conqueredAt: v.optional(v.number()),
		createdAt: v.number(),
		updatedAt: v.number()
	})
		.index('by_doc_id', ['id'])
		.index('by_agency', ['agencyId'])
		.index('by_assigned', ['assignedUserId'])
		.index('by_assigned_updated', ['assignedUserId', 'updatedAt']),

	campagneMaisons: defineTable({
		campaignId: v.string(),
		houseKey: v.string(),
		label: v.string(),
		latitude: v.number(),
		longitude: v.number(),
		postalCode: v.optional(v.string()),
		city: v.optional(v.string()),
		createdAt: v.number()
	})
		.index('by_campaign', ['campaignId'])
		.index('by_campaign_key', ['campaignId', 'houseKey']),

	campagneSonnages: defineTable({
		id: v.string(),
		campaignId: v.string(),
		houseKey: v.string(),
		// Porte BeastDoor à l'origine du sonnage : supprimer le point supprime
		// aussi son comptage dans la campagne.
		addressId: v.optional(v.string()),
		userId: v.id('users'),
		deviceId: v.optional(v.string()),
		rungAt: v.number(),
		outcome: v.optional(v.string()),
		createdAt: v.number(),
		updatedAt: v.number(),
		deletedAt: v.optional(v.number())
	})
		.index('by_doc_id', ['id'])
		.index('by_campaign', ['campaignId'])
		.index('by_campaign_house', ['campaignId', 'houseKey'])
		.index('by_address', ['addressId'])
		.index('by_user', ['userId'])
		.index('by_user_updated', ['userId', 'updatedAt']),

	// ------------------------------------------------------------------
	// QG du chasseur : carrière (XP), crédits d'échange et boutique.
	// ------------------------------------------------------------------
	qgComptes: defineTable({
		userId: v.id('users'),
		agencyId: v.optional(v.id('agences')),
		xpTotal: v.number(),
		credits: v.number(),
		// Plus haut palier (6 à 9) validé par l'administration.
		niveauValide: v.optional(v.number()),
		updatedAt: v.number()
	}).index('by_user', ['userId']),

	// Boosters QG par agence. Le Double XP est actif pour la journée de Paris
	// correspondant à doubleXpDate (date YYYY-MM-DD), puis expire automatiquement.
	// Présence temps réel des commerciaux sur la carte BeastDoor.
	// Une seule ligne par utilisateur, mise à jour par heartbeat et supprimée
	// dès qu'il quitte l'app ; les lignes trop anciennes sont ignorées (TTL).
	beastdoorPresences: defineTable({
		userId: v.id('users'),
		agencyId: v.optional(v.id('agences')),
		latitude: v.number(),
		longitude: v.number(),
		updatedAt: v.number()
	})
		.index('by_user', ['userId'])
		.index('by_agency', ['agencyId']),

	qgBoosters: defineTable({
		agencyId: v.id('agences'),
		doubleXpDate: v.optional(v.string()),
		updatedAt: v.number(),
		updatedBy: v.optional(v.id('users'))
	}).index('by_agency', ['agencyId']),

	qgJournal: defineTable({
		userId: v.id('users'),
		agencyId: v.optional(v.id('agences')),
		kind: v.string(), // gain | depense | remboursement | correction | ajustement
		category: v.optional(v.string()), // Prospection | Rendez-vous | Vente | Progression
		label: v.string(),
		xpDelta: v.number(),
		creditsDelta: v.number(),
		doorId: v.optional(v.string()),
		tier: v.optional(v.number()),
		sourceKey: v.string(),
		motif: v.optional(v.string()),
		// Date d'annulation du gain (suppression de la porte / visite, relance).
		reversedAt: v.optional(v.number()),
		createdAt: v.number()
	})
		.index('by_user_created', ['userId', 'createdAt'])
		.index('by_source', ['sourceKey'])
		.index('by_door', ['doorId']),

	qgDemandes: defineTable({
		id: v.string(),
		userId: v.id('users'),
		rewardId: v.string(),
		rewardTitle: v.string(),
		cost: v.number(),
		status: v.string(), // en_attente | validee | refusee | annulee
		note: v.optional(v.string()),
		decidedBy: v.optional(v.id('users')),
		decidedAt: v.optional(v.number()),
		createdAt: v.number(),
		updatedAt: v.number()
	})
		.index('by_doc_id', ['id'])
		.index('by_user', ['userId'])
		.index('by_status', ['status']),

	// Caisse et boutique collectives de l'agence.
	qgCollectifComptes: defineTable({
		agencyId: v.id('agences'),
		credits: v.number(),
		updatedAt: v.number()
	}).index('by_agency', ['agencyId']),

	qgCollectifJournal: defineTable({
		agencyId: v.id('agences'),
		kind: v.string(), // gain | depense | remboursement | correction
		label: v.string(),
		creditsDelta: v.number(),
		sourceKey: v.string(),
		createdAt: v.number()
	})
		.index('by_agency_created', ['agencyId', 'createdAt'])
		.index('by_source', ['sourceKey']),

	qgCollectifDemandes: defineTable({
		id: v.string(),
		agencyId: v.id('agences'),
		userId: v.id('users'),
		rewardId: v.string(),
		rewardTitle: v.string(),
		cost: v.number(),
		status: v.string(), // en_attente | validee | refusee | annulee
		note: v.optional(v.string()),
		decidedBy: v.optional(v.id('users')),
		decidedAt: v.optional(v.number()),
		createdAt: v.number(),
		updatedAt: v.number()
	})
		.index('by_doc_id', ['id'])
		.index('by_agency', ['agencyId'])
		.index('by_agency_status', ['agencyId', 'status'])
		.index('by_user', ['userId']),

	// Organigramme d'agence : un prospecteur est rattaché à un manager commercial.
	qgAffectations: defineTable({
		agencyId: v.id('agences'),
		managerId: v.id('users'),
		prospecteurId: v.id('users'),
		createdAt: v.number(),
		updatedAt: v.number(),
		updatedBy: v.id('users')
	})
		.index('by_agency', ['agencyId'])
		.index('by_manager', ['managerId'])
		.index('by_prospecteur', ['prospecteurId']),

	// Tables métier du projet.
	stats: defineTable({
		token: v.string(),
		date: v.string(),
		clicks: v.number(),
		signups: v.number(),
		trials: v.number(),
		trialsAmount: v.number(),
		bills: v.number(),
		billsAmount: v.number(),
		upsellAmount: v.number(),
		unpaid: v.number(),
		totalAmount: v.number()
	})
		.index('by_date', ['date'])
		.index('by_token', ['token'])
});
