<script lang="ts" module>
	export type ContactRow = {
		_id: string;
		name: string;
		civilites?: ('M.' | 'Mme' | 'Melle')[] | null;
		qualif?: Record<string, unknown> | null;
		civilite?: 'M.' | 'Mme' | 'Melle' | null;
		printedAt?: number | null;
		address?: string | null;
		addressStreet?: string | null;
		addressPostalCode?: string | null;
		addressCity?: string | null;
		latitude?: number | null;
		longitude?: number | null;
		phone?: string | null;
		projet?: string | null;
		source?: string | null;
		note?: string | null;
		statut?: string | null;
		recontacts?: { date: number; response: string }[] | null;
		followUp?: {
			type: 'rappel' | 'rdv';
			date: string;
			time?: string | null;
			commercial?: string | null;
			commercialId?: string | null;
			status?: string | null;
			motif?: 'confortation' | 'gestion' | null;
			nonVenteReason?: string | null;
			nonVenteCode?: string | null;
			annulationReason?: string | null;
			annulationCode?: string | null;
			annulationDate?: number | null;
		} | null;
		// Historique des RDV : la raison du passage en rappel et, quand le RDV était
		// clos avant ce passage, son issue (statut, raisons, motif, commercial,
		// date planifiée) — rien n'est effacé par le retour en rappel.
		rdvHistory?:
			| {
					at: number;
					type?: 'rdv' | 'rappel' | null;
					reason?: string | null;
					status?: 'annulé' | 'déballé' | 'vendu' | 'à reprogrammer' | null;
					nonVenteReason?: string | null;
					nonVenteCode?: string | null;
					annulationReason?: string | null;
					annulationCode?: string | null;
					annulationDate?: number | null;
					motif?: 'confortation' | 'gestion' | null;
					commercial?: string | null;
					date?: string | null;
			  }[]
			| null;
		// Date et raison du marquage « traité » : rejouées dans l'historique.
		treatedAt?: number | null;
		treatedReason?: string | null;
		isClient?: boolean | null;
		agencyId?: string | null;
		createdBy?: string | null;
		createdByName?: string | null;
		_creationTime?: number;
		// Date du contact corrigée depuis la fiche (ms) : remplace la date de création.
		dateContact?: number | null;
	};
</script>

<script lang="ts">
	import { tick } from 'svelte';
	import {
		confortationClass,
		confortationLabel,
		dateCourt,
		etapeAConfirmer,
		fiLabel,
		fiStatutOf,
		paiementClass,
		paiementLabel,
		PUCE,
		suiviClass,
		suiviDeVente,
		suiviLabel,
		prenoms,
		type FiStatut
	} from '$lib/data/vente-suivi';
	import {
		AlertTriangle,
		BellRing,
		CalendarClock,
		CalendarDays,
		CalendarPlus,
		CalendarX,
		Check,
		CheckCircle2,
		Copy,
		Ellipsis,
		FileText,
		History,
		LoaderCircle,
		MapPin,
		Megaphone,
		Package,
		Pencil,
		PhoneCall,
		Plus,
		Printer,
		ShoppingBag,
		Sparkles,
		Trash2,
		Undo2,
		UserRound,
		X
	} from '@lucide/svelte';
	import { CalendarDate, getLocalTimeZone, type DateValue } from '@internationalized/date';
	import { useMutation, useQuery } from 'convex-svelte';
	import { api } from '../../convex/_generated/api.js';
	import { authState } from '$lib/auth-state.svelte';
	import type { Id } from '../../convex/_generated/dataModel.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Calendar } from '$lib/components/ui/calendar/index.js';
	import Avatar from './Avatar.svelte';
	import {
		Dialog,
		DialogContent,
		DialogFooter,
		DialogHeader,
		DialogTitle
	} from '$lib/components/ui/dialog/index.js';
	import { Input } from '$lib/components/ui/input/index.js';
	import { Label } from '$lib/components/ui/label/index.js';
	import { Popover, PopoverContent, PopoverTrigger } from '$lib/components/ui/popover/index.js';
	import {
		Select,
		SelectContent,
		SelectItem,
		SelectTrigger
	} from '$lib/components/ui/select/index.js';
	import { Textarea } from '$lib/components/ui/textarea/index.js';
	import VenteParcours from '$lib/components/VenteParcours.svelte';
	import { contactSources, sourceClass, sourceLabel, type ContactSource } from '$lib/data/sources';
	import { FAMILLES } from '$lib/data/catalogue';
	import { binomeClient } from '$lib/data/commercial';
	import { formatPhone, onPhoneInput } from '$lib/data/phone';
	import AddressInput from './AddressInput.svelte';
	import ErreurVenteDialog from './ErreurVenteDialog.svelte';
	import SaleDialog from './SaleDialog.svelte';
	import AgendaApercuDialog from './agenda-apercu-dialog.svelte';
	import { canAccessAdministration, canReassignContact, canWriteCrm } from '$lib/data/roles';
	import { dateInputToMs, msToDateInput } from '$lib/data/dates';
	import {
		contactQualif,
		foyerLabel,
		initialQualification,
		qualifAnswered,
		stripQualificationBlock,
		toQualifDoc
	} from '$lib/data/qualification';
	import QualificationQuestions from './QualificationQuestions.svelte';
	import ContactPrintSheet from './contact-print-sheet.svelte';
	import ContactPrintSheetClassic from './contact-print-sheet-classic.svelte';
	import { waitForPrintAssets } from '$lib/actions/print-page';
	import ContactJournal from './ContactJournal.svelte';
	import { ANNULATION_REASONS, NON_VENTE_REASONS, reasonLabel } from '$lib/data/reasons';
	import {
		CIVILITES,
		civiliteChipClass,
		CONTACT_FIELD_CLASS,
		CONTACT_LABEL_CLASS,
		CONTACT_SECTION_CLASS,
		CONTACT_SECTION_TITLE_CLASS,
		CONTACT_VIEW_CARD_CLASS,
		initialsOf,
		rdvStatusClass,
		rdvStatusLabel,
		SUIVI_TIMES,
		suiviTileClass,
		suiviTileIconClass
	} from '$lib/data/contact-ui';

	let {
		contact = $bindable(null),
		open = $bindable(false)
	}: { contact?: ContactRow | null; open?: boolean } = $props();

	const updateContact = useMutation(api.contacts.update);
	const removeContact = useMutation(api.contacts.remove);
	const supprimerSuivi = useMutation(api.contacts.supprimerSuivi);
	const markContactTreated = useMutation(api.contacts.markTreated);
	const markContactPrinted = useMutation(api.contacts.markPrinted);
	const setFollowUpFields = useMutation(api.contacts.setFollowUpFields);
	const updateVenteStatut = useMutation(api.ventes.updateStatut);
	const setFiStatut = useMutation(api.ventes.setFiStatut);
	const removeVenteErreur = useMutation(api.ventes.removeErreur);
	const removeVente = useMutation(api.ventes.removeVente);

	const profile = useQuery(api.users.getProfile, () => (authState.isAuthenticated ? {} : 'skip'));
	const isManager = $derived(canAccessAdministration(profile.data?.role));
	const myId = $derived((profile.data?._id as string | undefined) ?? undefined);
	const myName = $derived(
		`${profile.data?.firstName ?? ''} ${profile.data?.lastName ?? ''}`.trim().toLowerCase()
	);
	// Le commercial écrit sur ses propres fiches (créateur ou commercial du RDV) ;
	// les managers gardent l'écriture sur tout leur périmètre. Même règle côté
	// serveur (convex/contacts.ts et ventes.ts).
	const isMyContact = $derived(
		!!contact &&
			((!!myId && contact.createdBy === myId) ||
				(!!myId && contact.followUp?.commercialId === myId) ||
				(!!myName && (contact.followUp?.commercial ?? '').trim().toLowerCase() === myName))
	);
	const canWrite = $derived(canWriteCrm(profile.data?.role) || isMyContact);
	// Suppression possible pour un rôle qui écrit dans le CRM.
	const canDelete = $derived(!!contact && canWrite);
	// « Qui a pris le contact » : réservé au directeur de zone et au directeur
	// d'agence (le serveur applique la même règle).
	const canReassign = $derived(canReassignContact(profile.data?.role));

	let deleteOpen = $state(false);
	let deleteBusy = $state(false);
	let deleteError = $state('');
	// Suppression du seul rendez-vous d'un client : la fiche et les ventes restent.
	let deleteSuiviOpen = $state(false);
	let deleteSuiviBusy = $state(false);
	let deleteSuiviError = $state('');

	async function handleDeleteContact() {
		if (!contact) return;
		deleteBusy = true;
		deleteError = '';
		try {
			await removeContact({ contactId: contact._id as Id<'contacts'> });
			deleteOpen = false;
			contact = null;
			open = false;
		} catch (e) {
			deleteError = e instanceof Error ? e.message : 'Suppression impossible.';
		} finally {
			deleteBusy = false;
		}
	}

	async function handleDeleteSuivi() {
		if (!contact) return;
		deleteSuiviBusy = true;
		deleteSuiviError = '';
		try {
			await supprimerSuivi({ contactId: contact._id as Id<'contacts'> });
			deleteSuiviOpen = false;
			// La fiche reste ouverte, sans rendez-vous : elle se met à jour sans
			// fermer la fenêtre ni toucher aux ventes du client.
			contact = { ...contact, followUp: null };
		} catch (e) {
			deleteSuiviError = e instanceof Error ? e.message : 'Suppression impossible.';
		} finally {
			deleteSuiviBusy = false;
		}
	}

	// Identifiant stable de la fiche ouverte : les requêtes ne doivent dépendre
	// que de cet identifiant (et non de l'objet `contact` réassigné plus bas),
	// sinon chaque mise à jour temps réel relance l'abonnement en boucle.
	const ficheId = $derived(contact?._id ?? null);

	// Ventes du contact affiché (fiche).
	const ventes = useQuery(api.ventes.getVentes, () =>
		ficheId && open ? { contactId: ficheId as Id<'contacts'> } : 'skip'
	);
	// Fiche en direct : le parent passe un instantané du contact depuis sa liste.
	// `getById` suit la base en temps réel : chaque nouvelle version remplace
	// l’instantané lié sans réabonner les requêtes (même `ficheId`).
	const ficheLive = useQuery(api.contacts.getById, () =>
		ficheId && open ? { contactId: ficheId as Id<'contacts'> } : 'skip'
	);
	$effect(() => {
		const live = ficheLive.data;
		if (!open || !live || !contact) return;
		if (live._id !== contact._id) return;
		if ((live as unknown) === (contact as unknown)) return;
		contact = live as unknown as ContactRow;
	});
	// Client = au moins une vente active. Le statut n'est jamais choisi à la main :
	// il suit les ventes (ajout → client, suppression de la dernière → contact).
	const estClient = $derived(
		ventes.data === undefined ? !!contact?.isClient : ventes.data.length > 0
	);

	// Commerciaux liés au client : le binôme de sa vente la plus récente (deux
	// personnes maximum). À défaut de vente, le créateur du contact et le
	// commercial rattaché au RDV. On n'agrège plus les vendeurs de toutes les
	// ventes, qui faisaient apparaître trois noms sur une fiche.
	const commerciauxLies = $derived(
		binomeClient(contact?.createdByName, contact, ventes.data ?? [])
	);

	// Le binôme : la deuxième personne attachée au dossier, s'il y en a une.
	// On ne garde que le prénom dans l'affichage.
	const binome = $derived(commerciauxLies.length > 1 ? commerciauxLies[1] : null);
	// Dernier dossier et total encaissé : deux repères utiles en haut de fiche.
	const totalVentesTTC = $derived(
		(ventes.data ?? [])
			.filter((v) => v.statut !== 'annulée')
			.reduce((somme, v) => somme + v.totalTTC, 0)
	);
	const ventesListe = $derived(ventes.data ?? []);
	const ventesValides = $derived(
		ventesListe.filter((v) => !v.statut || v.statut === 'valide').length
	);
	const ventesATraiter = $derived(
		ventesListe.filter((v) => v.statut === 'en attente' || v.statut === 'erreur').length
	);

	let saleOpen = $state(false);
	let saleEditOpen = $state(false);

	let editingVente = $state<{
		_id: string;
		vendeurId?: string | null;
		produits: { produit: string; montantHT: number }[];
		totalHT?: number;
		totalTTC?: number;
		date?: number | null;
		confortee?: boolean | null;
		paiement?: 'comptant' | 'financement' | null;
		fiAccepte?: boolean | null;
		binomeIds?: string[] | null;
		binomeNames?: string[] | null;
	} | null>(null);
	let erreurOpen = $state(false);
	// Échec du dernier changement de statut : affiché dans la carte de la vente
	// concernée (en production, Convex masque le détail du message serveur).
	let venteStatutError = $state<{ venteId: string; message: string } | null>(null);
	let erreurVente = $state<{
		_id: string;
		vendeurName?: string;
		vendeurDisplay?: string;
		totalTTC?: number;
	} | null>(null);

	type VenteStatut = 'en attente' | 'valide' | 'erreur' | 'annulée';
	const venteStatutLabel = (s: string | undefined | null): string => {
		if (s === 'erreur') return 'Erreur';
		if (s === 'annulée') return 'Annulée';
		if (s === 'en attente') return 'En attente';
		return 'Valide';
	};
	const venteStatutClass = (s: string | undefined | null): string => {
		if (s === 'erreur') return 'bg-orange-500/15 text-orange-700 dark:text-orange-300';
		if (s === 'annulée') return 'bg-red-500/15 text-red-700 dark:text-red-300';
		if (s === 'en attente') return 'bg-sky-500/15 text-sky-700 dark:text-sky-300';
		return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
	};
	// Émojis et couleurs pour mettre en évidence les ventes dans la fiche.
	const venteEmoji = (s: string | undefined | null): string =>
		s === 'erreur' ? '⚠️' : s === 'annulée' ? '❌' : s === 'en attente' ? '⏳' : '✅';
	// Fond de la carte assorti à l'état de la vente : une vente annulée reprend le
	// rouge d'un RDV annulé, une vente posée le vert de sa puce « Posée » ; erreur
	// et en attente gardent leur teinte, les autres restent très diluées.
	const venteCardClass = (s: string | undefined | null, _suivi?: string | null): string => {
		if (s === 'erreur') return 'border-l-4 border-l-orange-500/80 bg-card';
		if (s === 'annulée') return 'border-l-4 border-l-red-500/80 bg-card';
		if (s === 'en attente') return 'border-l-4 border-l-sky-500/80 bg-card';
		return 'border-l-4 border-l-emerald-500/75 bg-card';
	};
	const venteTotalClass = (s: string | undefined | null): string =>
		s === 'erreur'
			? 'text-orange-700 dark:text-orange-300'
			: s === 'annulée'
				? 'text-red-700 dark:text-red-300'
				: s === 'en attente'
					? 'text-sky-700 dark:text-sky-300'
					: 'text-emerald-700 dark:text-emerald-300';
	// Montant lisible partout dans la fiche.
	const fmtMoney = (n: number | null | undefined): string =>
		(n ?? 0).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
	const projetCourt = (projet: string | null | undefined): string =>
		projet?.toLocaleLowerCase('fr-FR').includes('photovoltaïque') ? 'PV' : (projet ?? '—');
	const setDatesVente = useMutation(api.ventes.setDatesVente);
	const setConfortation = useMutation(api.ventes.setConfortation);
	const confirmerEtape = useMutation(api.ventes.confirmerEtape);
	let suiviError = $state<{ venteId: string; message: string } | null>(null);

	// Une date passée ne suffit pas : on confirme explicitement que la pose ou le
	// métrage a bien eu lieu, ce qui sort le dossier des alertes.
	async function confirmerEtapeVente(venteId: string, etape: 'metrage' | 'pose') {
		suiviError = null;
		try {
			await confirmerEtape({ venteId: venteId as Id<'ventes'>, etape });
		} catch (e) {
			console.error(e);
			suiviError = { venteId, message: 'Confirmation impossible.' };
		}
	}

	// Confortation : le client a confirmé la vente. Case séparée du suivi.
	async function toggleConfortation(venteId: string, confortee: boolean) {
		suiviError = null;
		try {
			await setConfortation({ venteId: venteId as Id<'ventes'>, confortee });
		} catch (e) {
			console.error(e);
			suiviError = { venteId, message: 'Changement de confortation impossible.' };
		}
	}

	// État du dossier de financement : modifiable directement sur la carte de
	// vente (en attente, accepté, refusé).
	async function changeFiStatut(venteId: string, fiStatut: FiStatut) {
		suiviError = null;
		try {
			await setFiStatut({ venteId: venteId as Id<'ventes'>, fiStatut });
		} catch (e) {
			console.error(e);
			suiviError = { venteId, message: 'Changement du financement impossible.' };
		}
	}

	// Dates du dossier : elles s’ajoutent ici, après la vente (jamais au moment
	// de la saisie), et restent modifiables à tout moment.
	async function changeDateVente(
		venteId: string,
		champ: 'dateMetrage' | 'datePose',
		valeur: string
	) {
		suiviError = null;
		try {
			await setDatesVente({ venteId: venteId as Id<'ventes'>, [champ]: valeur });
		} catch (e) {
			console.error(e);
			suiviError = {
				venteId,
				message: champ === 'datePose' ? 'Date de pose invalide.' : 'Date de métrage invalide.'
			};
		}
	}

	// Date ISO (YYYY-MM-DD) → valeur du calendrier.
	const isoVersDate = (iso: string | null | undefined): CalendarDate | undefined => {
		if (!iso) return undefined;
		const [y, m, d] = iso.split('-').map(Number);
		return y && m && d ? new CalendarDate(y, m, d) : undefined;
	};

	async function changeVenteStatut(venteId: string, statut: VenteStatut) {
		venteStatutError = null;
		try {
			await updateVenteStatut({ venteId: venteId as Id<'ventes'>, statut });
		} catch (e) {
			console.error(e);
			venteStatutError = {
				venteId,
				message: 'Changement de statut impossible. Réessaie ou demande au manager de l’agence.'
			};
		}
	}

	// Le statut « erreur » passe par une popup de documents manquants (managers uniquement).
	function onVenteStatutChange(
		vente: { _id: string; vendeurName?: string; vendeurDisplay?: string; totalTTC?: number },
		value: string
	) {
		if (value === 'erreur') {
			if (!isManager) return;
			erreurVente = vente;
			erreurOpen = true;
			return;
		}
		changeVenteStatut(vente._id, value as VenteStatut);
	}

	async function handleRemoveErreur(venteId: string) {
		try {
			await removeVenteErreur({ venteId: venteId as Id<'ventes'> });
		} catch (e) {
			console.error(e);
		}
	}

	// Suppression d'une vente (managers uniquement), avec confirmation.
	async function handleRemoveVente(vente: { _id: string }) {
		if (!confirm(`Supprimer cette vente ? Le client perdra ce dossier.`)) return;
		try {
			await removeVente({ venteId: vente._id as Id<'ventes'> });
		} catch (e) {
			console.error(e);
		}
	}

	function openEditVente(vente: {
		_id: string;
		vendeurId?: string | null;
		produits: { produit: string; montantHT: number }[];
		totalHT?: number;
		totalTTC?: number;
		date?: number | null;
		confortee?: boolean | null;
		paiement?: 'comptant' | 'financement' | null;
		fiAccepte?: boolean | null;
		binomeIds?: string[] | null;
		binomeNames?: string[] | null;
	}) {
		editingVente = vente;
		saleEditOpen = true;
	}

	// Commerciaux disponibles pour rattacher un RDV (autres que le connecté).
	const commerciaux = useQuery(api.employes.listRdvCommerciaux, () =>
		authState.isAuthenticated ? {} : 'skip'
	);

	// Employés du périmètre pour corriger « qui a pris le contact » (utilisé
	// seulement par l'administrateur, le directeur de zone et le directeur
	// d'agence) : actifs et rattachés à une agence, comme l'exige le serveur.
	const preneurs = useQuery(api.access.listAssignables, () =>
		authState.isAuthenticated && canReassign ? {} : 'skip'
	);
	// Options du select « Pris par » : les employés du périmètre, plus le
	// créateur actuel s'il n'y figure pas (contact venu d'une autre zone).
	const preneurOptions = $derived.by(() => {
		const list = (preneurs.data ?? []).map((v) => ({
			_id: v._id as string,
			name: v.name,
			isMe: v.isMe
		}));
		const creatorId = contact?.createdBy;
		const creatorName = contact?.createdByName;
		if (creatorId && creatorName && !list.some((o) => o._id === creatorId)) {
			list.unshift({ _id: creatorId, name: creatorName, isMe: false });
		}
		return list;
	});

	// Photos des commerciaux (nom complet → photo) pour les avatars de la fiche.
	const membresPhotos = useQuery(api.evenements.listMembres, () =>
		authState.isAuthenticated ? {} : 'skip'
	);
	const photoByName = $derived.by(() => {
		const map = new Map<string, string>();
		for (const m of membresPhotos.data ?? []) {
			const key = `${m.firstName ?? ''} ${m.lastName ?? ''}`.trim().toLowerCase();
			if (m.photo && key) map.set(key, m.photo);
		}
		return map;
	});

	const NONE = '__none__';
	const commercialName = (c: { firstName?: string; lastName?: string } | null | undefined) =>
		`${c?.firstName ?? ''} ${c?.lastName ?? ''}`.trim();

	// Personnes rattachables au RDV : toutes les personnes actives du périmètre,
	// connecté compris. Le créateur du contact peut suivre le RDV lui-même.
	const rattachables = $derived(commerciaux.data ?? []);

	let mode = $state<'view' | 'edit'>('view');
	let copied = $state('');
	let annonceCopied = $state(false);
	let editBusy = $state(false);
	let editError = $state('');
	let editSwitchReason = $state('');

	let editAgendaOpen = $state(false);
	let editName = $state('');
	// Civilités cochées dans la fiche (choix multiple : un couple = M. + Mme).
	let editCivilites = $state<string[]>([]);
	function toggleEditCivilite(value: string) {
		editCivilites = editCivilites.includes(value)
			? editCivilites.filter((c) => c !== value)
			: [...editCivilites, value];
	}
	let editAddress = $state('');
	let editAddressStreet = $state('');
	let editAddressPostalCode = $state('');
	let editAddressCity = $state('');
	let editLatitude = $state<number | undefined>();
	let editLongitude = $state<number | undefined>();
	let editPhone = $state('');
	let editProjet = $state('');
	let editSource = $state('');
	let editNote = $state('');
	// Date du contact (AAAA-MM-JJ) et « qui a pris le contact ».
	let editDateContact = $state('');
	let editCreatedBy = $state<string | undefined>(undefined);
	let editFollowUpType = $state<'rappel' | 'rdv'>('rappel');
	let editFollowUpTime = $state('10:00');
	let editRdvCommercial = $state(NONE);
	let editRdvStatus = $state(NONE);
	// Type du RDV : '' (classique), 'confortation' ou 'gestion' (gestion dossier).
	let editRdvMotif = $state<'confortation' | 'gestion' | ''>('');
	// Réponses du questionnaire « Questions découverte » (lues depuis / réécrites dans la note).
	let editQualif = $state(initialQualification());
	const today = new Date();
	let editFollowUpDate = $state(
		new CalendarDate(today.getFullYear(), today.getMonth() + 1, today.getDate())
	);

	// L'agenda (web et mobile) affiche du lundi au samedi : un RDV un dimanche
	// serait invisible. On interdit la saisie d'un dimanche pour un RDV (le cas
	// hérité — RDV déjà posé un dimanche — reste modifiable sans changer la date).
	const isSunday = (date: DateValue) => date.toDate(getLocalTimeZone()).getDay() === 0;
	const keepsLegacySunday = (date: CalendarDate) =>
		contact?.followUp?.type === 'rdv' && date.toString() === (contact.followUp?.date ?? '');

	$effect(() => {
		if (contact) {
			mode = 'view';
			copied = '';
			editName = contact.name;
			editCivilites = Array.isArray(contact.civilites)
				? [...contact.civilites]
				: contact.civilite
					? [contact.civilite]
					: [];
			editAddress = contact.address ?? '';
			editAddressStreet = contact.addressStreet ?? '';
			editAddressPostalCode = contact.addressPostalCode ?? '';
			editAddressCity = contact.addressCity ?? '';
			editLatitude = contact.latitude ?? undefined;
			editLongitude = contact.longitude ?? undefined;
			editPhone = contact.phone ?? '';
			editProjet = contact.projet ?? '';
			editSource = contact.source ?? '';
			// Date affichée : la date corrigée, sinon la date de création du contact.
			editDateContact = msToDateInput(contact.dateContact ?? contact._creationTime);
			editCreatedBy = contact.createdBy ?? undefined;
			// Le bloc « Questions découverte » est extrait de la note pour pré-remplir le
			// questionnaire ; la note éditée ne garde que le texte libre (le bloc est
			// régénéré à l'enregistrement depuis les réponses du formulaire).
			// Réponses structurées du contact ; repli sur l'ancien bloc dans la note.
			const parsed = contactQualif(contact);
			editQualif = parsed ?? initialQualification();
			editNote = stripQualificationBlock(contact.note ?? '');
			editFollowUpType = contact.followUp?.type ?? 'rappel';
			editFollowUpTime = contact.followUp?.time ?? '10:00';
			editRdvCommercial = contact.followUp?.commercial ?? NONE;
			editRdvStatus = contact.followUp?.status ?? NONE;
			editRdvMotif = contact.followUp?.motif ?? '';
			editSwitchReason = '';
			if (contact.followUp?.date) {
				const [y, m, d] = contact.followUp.date.split('-').map(Number);
				editFollowUpDate = new CalendarDate(y, m, d);
			}
		}
	});

	// treated = false : on annule le marquage, le contact revient dans son état
	// principal (RDV, rappel ou actif) — son suivi est conservé tel quel.
	// La raison du traitement est conservée sur le contact pour l'historique.
	// Renvoie false quand le serveur refuse : l'erreur est affichée, on ne masque
	// plus un refus (sinon le clic semble sans effet).
	async function handleMarkTreated(treated = true, reason?: string): Promise<boolean> {
		if (!contact) return false;
		const at = Date.now();
		const motif = reason?.trim() || contact.treatedReason || null;
		traiteError = '';
		try {
			await markContactTreated({
				contactId: contact._id as Id<'contacts'>,
				treated,
				reason: treated ? (motif ?? undefined) : undefined
			});
			contact = {
				...contact,
				statut: treated ? 'traité' : 'actif',
				treatedAt: treated ? at : (contact.treatedAt ?? null),
				treatedReason: motif
			};
			return true;
		} catch (e) {
			traiteError = e instanceof Error ? e.message : 'Marquage impossible.';
			return false;
		}
	}

	// Mise à jour rapide depuis la fiche (sans ouvrir « Modifier ») : le statut du
	// RDV et/ou le commercial rattaché.
	let quickBusy = $state(false);

	// Report rapide de l'échéance depuis le bandeau (date du RDV ou du rappel).
	const replanifier = useMutation(api.contacts.replanifierSuivi);
	let reportOpen = $state(false);
	let reportDate = $state<CalendarDate | undefined>(undefined);
	let reportTime = $state('10:00');
	// Action choisie : simple report, nouveau RDV, ou passage en rappel.
	let reportMode = $state<'reporter' | 'nouveau' | 'rappel'>('reporter');
	let reportBusy = $state(false);
	let reportError = $state('');
	// Planification d'un premier suivi sur une fiche qui n'en a plus (cas d'un
	// client dont on vient de supprimer le rendez-vous) : même calendrier, mais
	// on crée un nouveau RDV ou rappel au lieu d'en reporter un.
	let planifierOpen = $state(false);
	let planifierType = $state<'rdv' | 'rappel'>('rdv');
	let planifierDate = $state<CalendarDate | undefined>(undefined);
	let planifierTime = $state('10:00');
	let planifierBusy = $state(false);
	let planifierError = $state('');
	// Message du serveur quand le marquage « traité » est refusé.
	let traiteError = $state('');
	// Fenêtres de motif : on demande seulement la raison, sans texte libre.
	let nonVenteOpen = $state(false);
	let nonVenteCode = $state('');
	let annulationOpen = $state(false);
	let annulationCode = $state('');

	function patchFollowUp(patch: {
		commercial?: string | null;
		status?: string | null;
		nonVenteReason?: string | null;
		nonVenteCode?: string | null;
		annulationReason?: string | null;
		annulationCode?: string | null;
	}) {
		if (!contact?.followUp) return;
		const fu = contact.followUp;
		contact = {
			...contact,
			followUp: {
				type: fu.type ?? 'rdv',
				date: fu.date ?? '',
				time: fu.time ?? null,
				commercial: patch.commercial !== undefined ? patch.commercial : (fu.commercial ?? null),
				status: patch.status !== undefined ? patch.status : (fu.status ?? null),
				// On conserve le type du RDV (confortation / gestion dossier).
				motif: fu.motif ?? null,
				nonVenteReason:
					patch.nonVenteReason !== undefined ? patch.nonVenteReason : (fu.nonVenteReason ?? null),
				nonVenteCode:
					patch.nonVenteCode !== undefined ? patch.nonVenteCode : (fu.nonVenteCode ?? null),
				annulationReason:
					patch.annulationReason !== undefined
						? patch.annulationReason
						: (fu.annulationReason ?? null),
				annulationCode:
					patch.annulationCode !== undefined ? patch.annulationCode : (fu.annulationCode ?? null),
				// Date d'annulation : posée à la première mise en « annulé », conservée
				// ensuite (même logique que le serveur).
				annulationDate:
					patch.status === 'annulé'
						? fu.status === 'annulé'
							? fu.annulationDate
							: Date.now()
						: (fu.annulationDate ?? null)
			}
		};
	}

	// Passe le RDV en « déballé » : la fenêtre demande uniquement le motif.
	function quickSetDeballe() {
		if (!contact) return;
		nonVenteCode = contact.followUp?.nonVenteCode ?? '';
		nonVenteOpen = true;
	}

	async function confirmNonVente() {
		if (!contact) return;
		quickBusy = true;
		try {
			await setFollowUpFields({
				contactId: contact._id as Id<'contacts'>,
				status: 'déballé',
				nonVenteCode: nonVenteCode || undefined
			});
			patchFollowUp({ status: 'déballé', nonVenteCode: nonVenteCode || null });
			nonVenteOpen = false;
		} catch (e) {
			console.error(e);
		} finally {
			quickBusy = false;
		}
	}

	// Passe le RDV en « annulé » : même principe, motif seul.
	function quickSetAnnule() {
		if (!contact) return;
		annulationCode = contact.followUp?.annulationCode ?? '';
		annulationOpen = true;
	}

	async function confirmAnnulation() {
		if (!contact) return;
		quickBusy = true;
		try {
			await setFollowUpFields({
				contactId: contact._id as Id<'contacts'>,
				status: 'annulé',
				annulationCode: annulationCode || undefined
			});
			patchFollowUp({ status: 'annulé', annulationCode: annulationCode || null });
			annulationOpen = false;
		} catch (e) {
			console.error(e);
		} finally {
			quickBusy = false;
		}
	}

	async function quickSetStatus(value: string) {
		if (value === 'déballé') {
			quickSetDeballe();
			return;
		}
		if (value === 'annulé') {
			quickSetAnnule();
			return;
		}
		if (!contact) return;
		quickBusy = true;
		try {
			await setFollowUpFields({
				contactId: contact._id as Id<'contacts'>,
				status: value === NONE ? '' : (value as 'annulé' | 'déballé' | 'vendu' | 'à reprogrammer')
			});
			patchFollowUp({ status: value === NONE ? null : value });
		} catch (e) {
			console.error(e);
		} finally {
			quickBusy = false;
		}
	}

	async function quickSetCommercial(value: string) {
		if (!contact) return;
		quickBusy = true;
		try {
			await setFollowUpFields({
				contactId: contact._id as Id<'contacts'>,
				commercial: value === NONE ? '' : value
			});
			patchFollowUp({ commercial: value === NONE ? '' : value });
		} catch (e) {
			console.error(e);
		} finally {
			quickBusy = false;
		}
	}

	// Report rapide : prépare le calendrier sur la date actuelle du suivi.
	function ouvrirReport(dateIso: string | null | undefined, time: string | null | undefined) {
		if (!dateIso) return;
		const [y, m, d] = dateIso.split('-').map(Number);
		reportDate = y && m && d ? new CalendarDate(y, m, d) : undefined;
		reportTime = time ?? '10:00';
		reportMode = 'reporter';
		reportError = '';
	}

	// Une échéance de plus de 30 jours est rejouée : le report crée un nouveau
	// rendez-vous (l'ancien reste dans l'historique et ne disparaît pas).
	const echeanceAncienne = $derived.by(() => {
		const iso = contact?.followUp?.date;
		if (!iso) return false;
		const [y, m, d] = iso.split('-').map(Number);
		if (!y || !m || !d) return false;
		return new Date(y, m - 1, d).getTime() < Date.now() - 30 * 86_400_000;
	});

	// Type du suivi courant : pilote le bouton « RDV / Rappel » du pied de fiche.
	const suiviKind = $derived(contact?.followUp?.type ?? null);

	// La date choisie cible un rendez-vous : report d'un RDV existant ou
	// transformation d'un rappel en rendez-vous.
	const reportVersRdv = $derived(
		reportMode === 'nouveau' || (reportMode === 'reporter' && contact?.followUp?.type === 'rdv')
	);

	async function reporterSuivi() {
		if (!contact?.followUp?.date || !reportDate || reportBusy) return;
		const ancien = contact.followUp;
		const date = reportDate.toString();
		const transformer = reportMode === 'rappel' && ancien.type === 'rdv';
		const nouveauRdv = reportMode === 'nouveau';
		const devientRdv = nouveauRdv && ancien.type === 'rappel';
		const nouveauSuivi = nouveauRdv || (!transformer && echeanceAncienne);
		const time = transformer
			? undefined
			: ancien.type === 'rdv' || nouveauRdv
				? reportTime
				: (ancien.time ?? undefined);
		reportBusy = true;
		reportError = '';
		try {
			await replanifier({
				contactId: contact._id as Id<'contacts'>,
				date,
				time,
				enRappel: transformer || undefined,
				nouveauRdv: nouveauRdv || undefined
			});
			const history = contact.rdvHistory ?? [];
			const last = history[history.length - 1];
			const lastAt = typeof last === 'object' && last ? (last.at ?? null) : null;
			const lastEstRdv = !last || typeof last === 'object' ? last?.type !== 'rappel' : true;
			const archive = {
				at: lastAt ?? contact.dateContact ?? Date.now(),
				type: 'rdv' as const,
				...(typeof last === 'object' && last?.reason ? { reason: last.reason } : {}),
				date: ancien.date,
				status: (ancien.status as 'annulé' | 'déballé' | 'vendu' | 'à reprogrammer') ?? null,
				motif: ancien.motif ?? null,
				commercial: ancien.commercial ?? null,
				nonVenteReason: ancien.nonVenteReason ?? null,
				nonVenteCode: ancien.nonVenteCode ?? null,
				annulationReason: ancien.annulationReason ?? null,
				annulationCode: ancien.annulationCode ?? null,
				annulationDate: ancien.annulationDate ?? null
			};
			const avant = lastEstRdv ? history.slice(0, -1) : history;
			// Un rappel issu d'un RDV : le dernier RDV archivé redevient le RDV
			// courant (même prise). Sinon, la transformation crée une prise.
			const aRdvArchive = history.some((e) => typeof e !== 'object' || e.type !== 'rappel');
			const rdvHistory = transformer
				? [
						...avant,
						{
							...archive,
							reason: (typeof last === 'object' && last?.reason) || 'transformé en rappel'
						}
					]
				: devientRdv
					? aRdvArchive
						? history
						: [...history, { at: Date.now(), type: 'rdv' as const }]
					: nouveauRdv || (echeanceAncienne && ancien.type === 'rdv')
						? [...avant, archive, { at: Date.now(), type: 'rdv' as const }]
						: echeanceAncienne && ancien.type === 'rappel'
							? [...history, { at: Date.now(), type: 'rappel' as const }]
							: history;
			// Transformation en rappel : la fiche passe en rappel et le RDV
			// d'origine reste dans l'historique, à sa date de prise.
			contact = {
				...contact,
				followUp: transformer
					? {
							type: 'rappel',
							date,
							time: null,
							commercial: ancien.commercial ?? null,
							commercialId: ancien.commercialId ?? null
						}
					: devientRdv
						? {
								type: 'rdv',
								date,
								time: time ?? null,
								commercial: ancien.commercial ?? null,
								commercialId: ancien.commercialId ?? null
							}
						: {
								...ancien,
								date,
								time: time ?? null,
								...(nouveauSuivi
									? {
											motif: ancien.motif === 'confortation' ? null : (ancien.motif ?? null),
											status: null,
											nonVenteReason: null,
											nonVenteCode: null,
											annulationReason: null,
											annulationCode: null,
											annulationDate: null
										}
									: {})
							},
				rdvHistory
			};
			reportOpen = false;
			reportMode = 'reporter';
		} catch (e) {
			reportError = e instanceof Error ? e.message : 'Report impossible.';
		} finally {
			reportBusy = false;
		}
	}

	// Ouvre le mini-calendrier de création sur aujourd'hui.
	function ouvrirPlanifier() {
		const now = new Date();
		planifierType = 'rdv';
		planifierDate = new CalendarDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
		planifierTime = '10:00';
		planifierError = '';
	}

	// Crée le suivi d'une fiche qui n'en a plus (client dont le RDV a été
	// supprimé) : un nouveau RDV ou un rappel, sans passer par « Modifier ».
	async function creerSuivi() {
		if (!contact || !planifierDate || planifierBusy) return;
		if (planifierType === 'rdv' && isSunday(planifierDate) && !keepsLegacySunday(planifierDate)) {
			planifierError = 'Les RDV ne peuvent pas être planifiés un dimanche.';
			return;
		}
		const date = planifierDate.toString();
		const time = planifierType === 'rdv' ? planifierTime : undefined;
		planifierBusy = true;
		planifierError = '';
		try {
			await updateContact({
				contactId: contact._id as Id<'contacts'>,
				followUp: {
					type: planifierType,
					date,
					...(time ? { time } : {})
				}
			});
			contact = {
				...contact,
				followUp: {
					type: planifierType,
					date,
					time: time ?? null,
					commercial: null,
					commercialId: null,
					status: null
				}
			};
			planifierOpen = false;
		} catch (e) {
			planifierError = e instanceof Error ? e.message : 'Planification impossible.';
		} finally {
			planifierBusy = false;
		}
	}

	// Suivi « tram » : historique chronologique du contact — prises de RDV,
	// rappels (recontacts) et ventes, puis le suivi planifié quand il est en attente.
	// Date locale d'un horodatage ms en « YYYY-MM-DD » (pour comparer à fu.date).
	function dateKey(ms: number): string {
		const d = new Date(ms);
		const m = String(d.getMonth() + 1).padStart(2, '0');
		const day = String(d.getDate()).padStart(2, '0');
		return `${d.getFullYear()}-${m}-${day}`;
	}
	// Réponses du questionnaire « Questions découverte », relues depuis la note
	// pour l'affichage structuré dans la fiche (vue consultation).
	const viewQualif = $derived(contact ? contactQualif(contact) : null);
	const viewQualifItems = $derived.by(() => {
		const a = viewQualif;
		if (!a) return [];
		const items: { emoji: string; text: string }[] = [];
		if (a.foyer) items.push({ emoji: '👥', text: `Foyer : ${foyerLabel(a.foyer)}` });
		if (a.habite) items.push({ emoji: '🏠', text: `Depuis ${a.habite}` });
		if (a.plait)
			items.push({
				emoji: a.plait === 'oui' ? '😊' : '😕',
				text: a.plait === 'oui' ? 'Se plaît chez eux' : "N'aime pas son logement"
			});
		if (a.achat) {
			const detail =
				(a.achat === 'Rénovation' || a.achat === 'Autre…') && a.achatDetail.trim()
					? ` (${a.achatDetail.trim()})`
					: '';
			items.push({ emoji: '🛒', text: `Dernier achat : ${a.achat}${detail}` });
		}
		if (a.metierMme.trim()) items.push({ emoji: '💼', text: `Mme : ${a.metierMme.trim()}` });
		if (a.metierM.trim()) items.push({ emoji: '💼', text: `M. : ${a.metierM.trim()}` });
		if (a.imposable)
			items.push({ emoji: '🧾', text: a.imposable === 'oui' ? 'Imposable' : 'Non imposable' });
		if (a.chauffage)
			items.push({
				emoji: '🔥',
				text: `Chauffage : ${a.chauffage}${a.chauffageCout.trim() ? ` — ${a.chauffageCout.trim()} €/mois` : ''}`
			});
		if (a.connait)
			items.push({
				emoji: '🎯',
				text: a.connait === 'oui' ? 'Connaît le produit' : 'Ne connaît pas le produit'
			});
		if (a.connait === 'oui' && a.concurrence)
			items.push({ emoji: '💶', text: `Concurrence : ${a.concurrence}` });
		if (a.age) items.push({ emoji: '🎂', text: a.age });
		if (a.soncas.length > 0) items.push({ emoji: '🧲', text: `SONCAS : ${a.soncas.join(', ')}` });
		return items;
	});

	type TimelineKind = 'rdv' | 'relance' | 'vente' | 'statut';
	type TimelineEntry = {
		at: number;
		label: string;
		detail?: string;
		icon: string;
		kind: TimelineKind;
		tone: string;
	};

	const timeline = $derived.by<TimelineEntry[]>(() => {
		const entries: TimelineEntry[] = [];

		// Quand un RDV est encore « planifié » (date posée, sans statut final),
		// la mention historique « RDV pris » posée le même jour est redondante avec
		// l'entrée « RDV planifié … à hh:mm » : on ne la réaffiche pas.
		const plannedRdvDate =
			contact?.followUp?.type === 'rdv' && !contact.followUp.status && contact.followUp.date
				? contact.followUp.date
				: null;

		for (const h of contact?.rdvHistory ?? []) {
			// Une entrée peut être un rappel archivé (report d'une échéance de plus
			// de 30 jours) : il garde son libellé et sa date d'origine.
			const estRappel = h.type === 'rappel';
			if (!estRappel && plannedRdvDate && dateKey(h.at) === plannedRdvDate) continue;
			const ancienneDate = h.date
				? new Date(`${h.date}T12:00:00`).toLocaleDateString('fr-FR', {
						day: 'numeric',
						month: 'short'
					})
				: null;
			entries.push({
				at: h.at,
				label: estRappel ? 'Rappel planifié' : 'RDV pris',
				// Qui suivait le RDV et, s'il a été repassé en rappel, la raison de
				// ce passage : les deux restent lisibles après coup.
				detail:
					[
						h.commercial?.trim(),
						estRappel
							? ancienneDate
								? `échéance du ${ancienneDate}`
								: null
							: h.reason
								? `→ passage en rappel : ${h.reason}`
								: null
					]
						.filter(Boolean)
						.join(' · ') || undefined,
				icon: estRappel ? '🔔' : '📅',
				kind: estRappel ? 'relance' : 'rdv',
				tone: estRappel
					? 'bg-amber-500/12 text-amber-700 dark:text-amber-400'
					: 'bg-blue-500/12 text-blue-700 dark:text-blue-300'
			});
			if (estRappel) continue;
			// RDV clos avant de repasser en rappel : son issue reste dans
			// l'historique, à la date planifiée du RDV, avec sa raison.
			const issue = issueRdvEntry(
				h.status,
				jourMs(h.date, h.at),
				h.nonVenteReason,
				h.annulationReason,
				h.annulationDate,
				h.nonVenteCode,
				h.annulationCode
			);
			if (issue) entries.push(issue);
		}
		for (const v of ventes.data ?? []) {
			entries.push({
				at: v.date,
				label: 'Vente',
				detail: `${v.produits.map((p) => p.produit).join(' · ')} · ${v.totalTTC.toLocaleString(
					'fr-FR',
					{ minimumFractionDigits: 2, maximumFractionDigits: 2 }
				)} € TTC · ${v.vendeurDisplay ?? v.vendeurName}`,
				icon: '💰',
				kind: 'vente',
				tone:
					v.statut === 'erreur'
						? 'bg-orange-500/12 text-orange-700 dark:text-orange-300'
						: v.statut === 'annulée'
							? 'bg-red-500/12 text-red-700 dark:text-red-300'
							: v.statut === 'en attente'
								? 'bg-sky-500/12 text-sky-700 dark:text-sky-300'
								: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
			});
		}

		const fu = contact?.followUp;
		if (fu?.date) {
			const [y, m, d] = fu.date.split('-').map(Number);
			const at = new Date(y, m - 1, d).getTime();
			const motif = rdvMotifLabel(fu.motif);
			// Un suivi encore ouvert est déjà affiché dans le bandeau d'échéance :
			// inutile de le répéter ici.
			const suiviOuvert = !fu.status;
			if (fu.type === 'rdv' && !suiviOuvert) {
				// Le RDV clos garde sa date dans l'historique (annulé / déballé / vendu).
				entries.push({
					at,
					label: motif ? `RDV ${motif}` : 'RDV',
					detail: fu.time ? `à ${fu.time}` : undefined,
					icon: '📅',
					kind: 'rdv',
					tone: motif
						? 'bg-violet-500/12 text-violet-700 dark:text-violet-300'
						: 'bg-blue-500/12 text-blue-700 dark:text-blue-300'
				});
				// L'issue du RDV reste dans l'historique, avec sa raison quand il y en a une.
				const issue = issueRdvEntry(
					fu.status,
					at,
					fu.nonVenteReason,
					fu.annulationReason,
					fu.annulationDate,
					fu.nonVenteCode,
					fu.annulationCode
				);
				if (issue) entries.push(issue);
			} else if (fu.type === 'rappel' && !suiviOuvert) {
				entries.push({
					at,
					label: 'Rappel planifié',
					icon: '🔔',
					kind: 'relance',
					tone: 'bg-amber-500/12 text-amber-700 dark:text-amber-300'
				});
			}
		}

		// Les relances consignées complètent l'histoire du client : elles
		// apparaissent ici comme dans la carte de tracking.
		for (const relance of contact?.recontacts ?? []) {
			entries.push({
				at: relance.date,
				label: 'Relance',
				detail: relance.response,
				icon: '📞',
				kind: 'relance',
				tone: 'bg-amber-500/12 text-amber-700 dark:text-amber-300'
			});
		}

		// Marquage « traité » : la trace reste dans l'historique, avec sa raison,
		// comme les autres issues du dossier.
		if (contact?.statut === 'traité') {
			entries.push({
				at: contact.treatedAt ?? contact.dateContact ?? contact._creationTime ?? Date.now(),
				label: 'Traité',
				detail: contact.treatedReason ?? undefined,
				icon: '🏁',
				kind: 'statut',
				tone: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
			});
		}

		// Du plus récent au plus ancien : l'information la plus fraîche d'abord.
		return entries.sort((a, b) => b.at - a.at);
	});

	const timelineGroupes = $derived.by(() => {
		const groupes: { key: string; label: string; entries: TimelineEntry[] }[] = [];
		for (const entry of timeline) {
			const date = new Date(entry.at);
			const key = `${date.getFullYear()}-${date.getMonth()}`;
			let groupe = groupes.find((g) => g.key === key);
			if (!groupe) {
				groupe = {
					key,
					label: date.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }),
					entries: []
				};
				groupes.push(groupe);
			}
			groupe.entries.push(entry);
		}
		return groupes;
	});

	const formattedDate = $derived(
		editFollowUpDate.toDate(getLocalTimeZone()).toLocaleDateString('fr-FR', {
			weekday: 'short',
			day: 'numeric',
			month: 'short',
			year: 'numeric'
		})
	);

	function formatTsJour(ts: number): string {
		const date = new Date(ts);
		const memeAnnee = date.getFullYear() === new Date().getFullYear();
		return date.toLocaleDateString('fr-FR', {
			day: 'numeric',
			month: 'short',
			...(memeAnnee ? {} : { year: 'numeric' })
		});
	}

	/** Décompose une date ISO en repères lisibles (jour, mois, compte à rebours). */
	function dateMeta(iso: string | null | undefined) {
		if (!iso) return null;
		const [y, m, d] = iso.split('-').map(Number);
		if (!y || !m || !d) return null;
		const date = new Date(y, m - 1, d);
		const auj = new Date();
		auj.setHours(0, 0, 0, 0);
		const jours = Math.round((date.getTime() - auj.getTime()) / 86_400_000);
		const quand =
			jours === 0
				? "aujourd'hui"
				: jours === 1
					? 'demain'
					: jours > 0
						? `dans ${jours} j`
						: `en retard de ${-jours} j`;
		return {
			date,
			jours,
			jour: date.toLocaleDateString('fr-FR', { weekday: 'short' }),
			num: String(d),
			mois: date.toLocaleDateString('fr-FR', { month: 'short' }),
			moisLong: date.toLocaleDateString('fr-FR', { month: 'long' }),
			annee: y,
			quand
		};
	}

	/** État d'une étape datée : confirmée, à confirmer, en retard ou à venir. */
	function etatEtape(
		iso: string | null | undefined,
		confirmeAt?: number | null
	): { label: string; tone: string } {
		const meta = dateMeta(iso);
		if (!iso || !meta) return { label: 'À planifier', tone: 'text-muted-foreground' };
		if (confirmeAt) return { label: 'Confirmé', tone: 'text-emerald-700 dark:text-emerald-300' };
		if (meta.jours < 0)
			return { label: `En retard · ${-meta.jours} j`, tone: 'text-destructive font-semibold' };
		if (meta.jours === 0)
			return { label: "Aujourd'hui", tone: 'text-amber-700 dark:text-amber-300 font-semibold' };
		return { label: `Dans ${meta.jours} j`, tone: 'text-muted-foreground' };
	}

	function echeanceTone(kind: 'rdv' | 'rappel' | 'metrage' | 'pose'): string {
		if (kind === 'rappel') return 'bg-amber-500/15 text-amber-700 dark:text-amber-300';
		if (kind === 'metrage') return 'bg-orange-500/15 text-orange-700 dark:text-orange-300';
		if (kind === 'pose') return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
		return 'bg-blue-500/15 text-blue-700 dark:text-blue-300';
	}

	function rdvMotifLabel(motif: string | null | undefined): string | null {
		if (motif === 'confortation') return 'Confortation';
		if (motif === 'gestion') return 'Gestion dossier';
		return null;
	}

	/** Minuit local d'une date ISO `AAAA-MM-JJ`, avec repli sur un horodatage. */
	function jourMs(iso: string | null | undefined, repli: number): number {
		const [y, m, d] = (iso ?? '').split('-').map(Number);
		if (!y || !m || !d) return repli;
		return new Date(y, m - 1, d).getTime();
	}

	/** Issue d'un RDV clos, telle qu'elle s'affiche dans l'historique. */
	function issueRdvEntry(
		status: string | null | undefined,
		at: number,
		nonVenteReason?: string | null,
		annulationReason?: string | null,
		annulationDate?: number | null,
		nonVenteCode?: string | null,
		annulationCode?: string | null
	): TimelineEntry | null {
		if (status === 'annulé')
			return {
				at: annulationDate ?? at,
				label: 'Annulé',
				detail:
					annulationReason?.trim() || reasonLabel(ANNULATION_REASONS, annulationCode) || undefined,
				icon: '❌',
				kind: 'statut',
				tone: 'bg-red-500/12 text-red-700 dark:text-red-300'
			};
		if (status === 'déballé')
			return {
				at,
				label: 'Déballé',
				detail: nonVenteReason?.trim() || reasonLabel(NON_VENTE_REASONS, nonVenteCode) || undefined,
				icon: '📦',
				kind: 'statut',
				tone: 'bg-violet-500/12 text-violet-700 dark:text-violet-300'
			};
		if (status === 'vendu')
			return {
				at,
				label: 'Vendu',
				icon: '✅',
				kind: 'statut',
				tone: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
			};
		if (status === 'à reprogrammer')
			return {
				at,
				label: 'À reprogrammer',
				icon: '🔁',
				kind: 'statut',
				tone: 'bg-orange-500/12 text-orange-700 dark:text-orange-300'
			};
		return null;
	}

	// ---------------------------------------------- Bandeau de gestion (fiche)
	// Une seule ligne pour lire l'essentiel d'un contact : son état, son prochain
	// pas et qui le suit. Les changements d'état se font directement ici.

	/**
	 * Prochaine échéance du client, toutes sources confondues : RDV ou rappel
	 * encore ouvert, puis métrage et pose non confirmés. La plus proche (ou la
	 * plus en retard) passe devant, pour être visible sans chercher.
	 */
	const prochaineEcheance = $derived.by(() => {
		if (!contact) return null;
		const echeances: {
			kind: 'rdv' | 'rappel' | 'metrage' | 'pose';
			label: string;
			iso: string;
			time?: string | null;
			meta: NonNullable<ReturnType<typeof dateMeta>>;
			commercial?: string | null;
			venteId?: string;
		}[] = [];

		const fu = contact.followUp;
		if (fu?.date && !fu.status) {
			const meta = dateMeta(fu.date);
			const motif = rdvMotifLabel(fu.motif);
			if (meta) {
				echeances.push({
					kind: fu.type,
					label: fu.type === 'rdv' ? (motif ? `RDV ${motif}` : 'Rendez-vous') : 'Rappel',
					iso: fu.date,
					time: fu.time,
					meta,
					commercial: fu.commercial
				});
			}
		}

		for (const vente of ventes.data ?? []) {
			if (vente.statut === 'annulée') continue;
			const metrage = dateMeta(vente.dateMetrage);
			if (vente.dateMetrage && !vente.metrageConfirmeAt && metrage) {
				echeances.push({
					kind: 'metrage',
					label: 'Métrage',
					iso: vente.dateMetrage,
					meta: metrage,
					venteId: vente._id
				});
			}
			const pose = dateMeta(vente.datePose);
			if (vente.datePose && !vente.poseConfirmeAt && pose) {
				echeances.push({
					kind: 'pose',
					label: 'Pose',
					iso: vente.datePose,
					meta: pose,
					venteId: vente._id
				});
			}
		}

		return echeances.sort((a, b) => a.iso.localeCompare(b.iso))[0] ?? null;
	});

	// RDV clos (déballé / annulé / à reprogrammer) : il n'y a plus d'échéance
	// à venir, mais la date du rendez-vous reste affichée au lieu du message
	// « aucune date planifiée ».
	const rdvClos = $derived.by(() => {
		const fu = contact?.followUp;
		if (!fu?.date || !fu.status) return null;
		const meta = dateMeta(fu.date);
		if (!meta) return null;
		const dateLongue = meta.date.toLocaleDateString('fr-FR', {
			weekday: 'long',
			day: 'numeric',
			month: 'long',
			...(meta.annee === new Date().getFullYear() ? {} : { year: 'numeric' })
		});
		const libelle =
			fu.status === 'déballé'
				? 'Rendez-vous déballé le'
				: fu.status === 'annulé'
					? 'Rendez-vous annulé le'
					: fu.status === 'vendu'
						? 'Rendez-vous vendu le'
						: 'Rendez-vous à reprogrammer, prévu le';
		return { status: fu.status, time: fu.time, dateLongue, libelle };
	});

	/** Date du contact corrigée, sinon date de création. */
	const dateContact = $derived(
		contact ? (contact.dateContact ?? contact._creationTime ?? null) : null
	);

	/** Menu des actions secondaires de la fiche. */
	let actionsOuvertes = $state(false);
	const itemAction =
		'flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12.5px] font-medium text-foreground transition-colors hover:bg-glass-2';

	async function copyValue(key: 'address' | 'phone' | 'date') {
		if (!contact) return;
		const value =
			key === 'address'
				? contact.address
				: key === 'phone'
					? contact.phone
					: (contact.followUp?.date ?? null);
		if (!value) return;
		try {
			await navigator.clipboard.writeText(value);
			copied = key;
			setTimeout(() => {
				if (copied === key) copied = '';
			}, 1500);
		} catch {
			// Presse-papiers indisponible.
		}
	}

	// Formattage de l'annonce du RDV à copier (même format que l'app mobile).
	function annonceDdMm(input: string | number | null | undefined): string {
		if (input == null) return '';
		const d =
			typeof input === 'number'
				? new Date(input)
				: (() => {
						const [y, m, day] = String(input).split('-').map(Number);
						return new Date(y, (m ?? 1) - 1, day ?? 1);
					})();
		return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
	}
	function annonceHeure(time: string | null | undefined): string {
		if (!time) return '';
		const [h, m] = time.split(':');
		const hour = Number(h);
		if (Number.isNaN(hour)) return '';
		return m && m !== '00' ? `${hour}h${m}` : `${hour}h`;
	}
	function annonceSourceEmoji(source: string | null | undefined): string {
		const s = (source ?? '').toUpperCase();
		if (s === 'TAP') return '🚪';
		if (s === 'GMS') return '🏬';
		if (s === 'INTERNET' || s === 'WEB') return '🌐';
		if (s === 'RÉSEAU' || s === 'RESEAU') return '🤝';
		if (s === 'STANDARD') return '📞';
		if (s === 'LEAD') return '🌐';
		return '📌';
	}
	function buildAnnonceRdv(c: ContactRow): string {
		const prenom = (c.followUp?.commercial ?? c.createdByName ?? '').trim().split(/\s+/)[0] ?? '';
		const lines: string[] = [];
		if (prenom) lines.push(`🔔 Contact: ${prenom.toUpperCase()}`);
		if (c.source) lines.push(`${annonceSourceEmoji(c.source)} Source : ${c.source.toUpperCase()}`);
		if (c.name) lines.push(`👤 Nom du client : ${c.name}`);
		const dateContact = c.dateContact ?? c._creationTime;
		if (dateContact) lines.push(`🕐 Date de prise du rdv : ${annonceDdMm(dateContact)}`);
		if (c.projet) lines.push(`💰 Produit : ${c.projet}`);
		if (c.followUp?.date) {
			const heure = annonceHeure(c.followUp.time);
			lines.push(`🕐 Rdv le : ${annonceDdMm(c.followUp.date)}${heure ? ` à ${heure}` : ''}`);
		}
		return lines.join('\n');
	}
	async function copyAnnonceRdv() {
		if (!contact) return;
		try {
			await navigator.clipboard.writeText(buildAnnonceRdv(contact));
			annonceCopied = true;
			setTimeout(() => (annonceCopied = false), 2000);
		} catch {
			// Presse-papiers indisponible.
		}
	}

	// Impression de la fiche : la feuille A4 est déjà rendue (masquée) dans le
	// dialogue. Après l'impression, le contact est marqué comme imprimé (bouton
	// vert, liste synchronisée).
	const isPrinted = $derived(!!contact?.printedAt);
	let printModel = $state<'moderne' | 'classique'>('moderne');

	async function printContactSheet(model: 'moderne' | 'classique' = 'moderne') {
		if (!contact) return;
		printModel = model;
		await tick();
		// Le logo doit être chargé avant que l'aperçu ne fige la feuille.
		await waitForPrintAssets();
		window.print();
		try {
			await markContactPrinted({ contactId: contact._id as Id<'contacts'> });
			contact = { ...contact, printedAt: Date.now() };
		} catch (e) {
			console.error(e);
		}
	}

	async function handleSave() {
		if (!contact) return;
		if (!editName.trim()) {
			editError = 'Le nom est requis.';
			return;
		}
		if (
			editFollowUpType === 'rappel' &&
			contact.followUp?.type === 'rdv' &&
			!editSwitchReason.trim()
		) {
			editError = 'Renseigne la raison du passage en rappel.';
			return;
		}
		if (
			editFollowUpType === 'rdv' &&
			isSunday(editFollowUpDate) &&
			!keepsLegacySunday(editFollowUpDate)
		) {
			editError = 'Les RDV ne peuvent pas être planifiés un dimanche.';
			return;
		}
		editBusy = true;
		editError = '';
		// Rôle en consultation seule : le statut du RDV n'est ni exposé ni envoyé
		// (le serveur refuse tout changement d'issue du RDV).
		const statusEnvoye =
			canWrite && editFollowUpType === 'rdv' && editRdvStatus !== NONE
				? (editRdvStatus as 'annulé' | 'déballé' | 'vendu' | 'à reprogrammer')
				: undefined;
		try {
			await updateContact({
				contactId: contact._id as Id<'contacts'>,
				name: editName.trim(),
				civilites: editCivilites as ('M.' | 'Mme' | 'Melle')[],
				address: editAddress.trim() || undefined,
				addressStreet: editAddressStreet || undefined,
				addressPostalCode: editAddressPostalCode || undefined,
				addressCity: editAddressCity || undefined,
				latitude: editLatitude,
				longitude: editLongitude,
				phone: editPhone.trim() || undefined,
				projet: editProjet || undefined,
				source: (editSource || undefined) as ContactSource | undefined,
				dateContact: dateInputToMs(editDateContact),
				...(canReassign && editCreatedBy && editCreatedBy !== contact.createdBy
					? { createdBy: editCreatedBy as Id<'users'> }
					: {}),
				// La note reste du texte libre ; les questions découverte partent dans
				// leur champ structuré `qualif`.
				note: editNote.trim() || undefined,
				qualif: qualifAnswered(editQualif) > 0 ? toQualifDoc(editQualif) : {},
				rdvSwitchReason:
					editFollowUpType === 'rappel' && contact.followUp?.type === 'rdv'
						? editSwitchReason.trim()
						: undefined,
				followUp: {
					type: editFollowUpType,
					date: editFollowUpDate.toString(),
					time: editFollowUpType === 'rdv' ? editFollowUpTime : undefined,
					// Type du RDV (confortation / gestion dossier) : uniquement pour un RDV.
					motif: editFollowUpType === 'rdv' ? editRdvMotif || undefined : undefined,
					...(editFollowUpType === 'rdv'
						? {
								commercial: editRdvCommercial !== NONE ? editRdvCommercial : undefined,
								status: statusEnvoye
							}
						: {})
				}
			});
			mode = 'view';
		} catch (e) {
			editError = e instanceof Error ? e.message : 'Enregistrement impossible.';
		} finally {
			editBusy = false;
		}
	}
</script>

{#snippet statutRdv()}
	{#if contact && contact.followUp?.type === 'rdv' && canWrite}
		<Select
			type="single"
			value={contact.followUp?.status ?? NONE}
			onValueChange={(v: string) => quickSetStatus(v)}
		>
			<SelectTrigger
				class={[
					'h-7 w-fit gap-1 rounded-full border-0 pr-2 pl-2.5 text-[11px] font-semibold shadow-none focus-visible:ring-2 focus-visible:ring-brand/40 data-[size=default]:h-7 [&>svg]:size-3 [&>svg]:text-current',
					rdvStatusClass(contact.followUp?.status, contact.followUp?.motif)
				].join(' ')}
				aria-label="Changer le statut du RDV"
			>
				<span data-slot="select-value">
					{rdvStatusLabel(contact.followUp?.status, contact.followUp?.motif)}
				</span>
			</SelectTrigger>
			<SelectContent>
				{#if contact.followUp?.status === 'vendu'}
					<SelectItem value="vendu" disabled>✅ Vendu</SelectItem>
				{/if}
				<SelectItem value={NONE}>📅 Programmé</SelectItem>
				<SelectItem value="déballé">📦 Déballé</SelectItem>
				<SelectItem value="à reprogrammer">🔁 À reprogrammer</SelectItem>
				<SelectItem value="annulé">❌ Annulé</SelectItem>
			</SelectContent>
		</Select>
	{/if}
{/snippet}

<Dialog bind:open>
	<DialogContent
		class="flex h-[90dvh] max-h-[90dvh] flex-col gap-0 overflow-hidden rounded-[22px] border border-line bg-card p-0 shadow-[var(--ombre-forte)] sm:max-w-lg md:max-w-4xl lg:max-w-5xl [&>[data-slot=dialog-close]]:top-3.5 [&>[data-slot=dialog-close]]:right-4 [&>[data-slot=dialog-close]]:rounded-full [&>[data-slot=dialog-close]]:bg-card2 [&>[data-slot=dialog-close]]:text-muted-foreground [&>[data-slot=dialog-close]]:hover:bg-ink [&>[data-slot=dialog-close]]:hover:text-background"
		showCloseButton={mode !== 'view' || !contact}
		onOpenAutoFocus={(event) => event.preventDefault()}
	>
		<DialogTitle class="sr-only">
			{mode === 'view' ? (contact?.name ?? 'Fiche contact') : `Modifier ${contact?.name}`}
		</DialogTitle>

		{#if contact}
			{#if mode === 'edit'}
				<div
					class="flex shrink-0 items-center gap-3 border-b border-line/80 bg-gradient-to-r from-brand/[0.06] via-transparent to-transparent px-5 py-3.5 pr-14"
				>
					<span class="grid size-9 shrink-0 place-items-center rounded-xl bg-brand/12 text-brand">
						<Pencil class="size-4" strokeWidth={1.9} />
					</span>
					<div class="min-w-0 flex-1">
						<h2 class="truncate text-[15px] leading-tight font-semibold text-foreground">
							Modifier {contact.name}
						</h2>
						<p class="mt-0.5 truncate text-[11.5px] text-muted-foreground">
							Mets à jour les coordonnées, le suivi commercial ou la découverte
						</p>
					</div>
				</div>
			{/if}
			<div
				class={[
					'min-h-0 flex-1 [scrollbar-width:thin] overflow-y-auto',
					mode === 'view' ? 'lg:overflow-hidden' : ''
				].join(' ')}
			>
				{#if mode === 'view'}
					<!-- Fiche consultable : contact à gauche, suivi et historique à droite. -->
					<div class="flex flex-col lg:h-full">
						<!-- Prochaine échéance : bandeau express, date et statut sur une ligne -->
						<div
							class="flex shrink-0 items-center gap-2.5 border-b border-line/80 bg-gradient-to-r from-brand/[0.05] via-transparent to-transparent px-5 py-3.5"
						>
							{#if prochaineEcheance}
								{@const ech = prochaineEcheance}
								{@const meta = ech.meta}
								{@const enRetard = meta.jours < 0}
								{@const aujourdhui = meta.jours === 0}
								{@const dateLongue = meta.date.toLocaleDateString('fr-FR', {
									weekday: 'long',
									day: 'numeric',
									month: 'long',
									...(meta.annee === new Date().getFullYear() ? {} : { year: 'numeric' })
								})}
								{@const libelle =
									ech.kind === 'rdv'
										? 'Rendez-vous programmé le'
										: ech.kind === 'rappel'
											? 'À rappeler le'
											: ech.kind === 'metrage'
												? 'Métrage prévu le'
												: 'Pose prévue le'}
								<div
									class={[
										'flex min-w-0 flex-1 flex-wrap items-center gap-2 rounded-xl border px-3 py-2',
										enRetard
											? 'border-destructive/25 bg-destructive/8'
											: aujourdhui
												? 'border-amber-500/25 bg-amber-500/10'
												: 'border-line/70 bg-card2/75'
									].join(' ')}
								>
									<span class="flex min-w-0 items-center gap-2">
										{#if ech.kind === 'rappel'}
											<BellRing
												class="size-3.5 shrink-0 text-amber-600 dark:text-amber-400"
												strokeWidth={1.9}
											/>
										{:else if ech.kind === 'metrage'}
											<CalendarClock
												class="size-3.5 shrink-0 text-orange-600 dark:text-orange-400"
												strokeWidth={1.9}
											/>
										{:else if ech.kind === 'pose'}
											<Check
												class="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
												strokeWidth={2.6}
											/>
										{:else}
											<CalendarDays class="size-3.5 shrink-0 text-brand" strokeWidth={1.9} />
										{/if}
										<span class="truncate text-[12.5px] text-foreground">
											<span class="text-muted-foreground">{libelle}</span>{' '}
											<span class="font-semibold"
												>{dateLongue}{ech.time ? ` à ${ech.time}` : ''}</span
											>
										</span>
									</span>
									{#if ech.kind === 'rdv' && contact.followUp?.motif}
										<span
											class="rounded-full border border-line/70 bg-card px-2 py-0.5 text-[10px] font-bold tracking-[0.08em] text-muted-foreground uppercase"
										>
											{rdvMotifLabel(contact.followUp.motif)}
										</span>
									{/if}

									<div class="ml-auto flex shrink-0 items-center gap-1.5">
										{#if ech.kind === 'rdv'}
											{@render statutRdv()}
											<button
												type="button"
												onclick={copyAnnonceRdv}
												class="grid size-7 place-items-center rounded-full border border-line/70 bg-card text-muted-foreground transition-colors hover:border-brand/50 hover:text-brand"
												title={annonceCopied ? 'Annonce copiée' : "Copier l'annonce du rendez-vous"}
												aria-label="Annoncer le rendez-vous"
											>
												{#if annonceCopied}
													<Check class="size-3.5 text-emerald-600 dark:text-emerald-400" />
												{:else}
													<Megaphone class="size-3.5" strokeWidth={1.8} />
												{/if}
											</button>
											<button
												type="button"
												onclick={() => (editAgendaOpen = true)}
												class="grid size-7 place-items-center rounded-full border border-line/70 bg-card text-muted-foreground transition-colors hover:border-brand/50 hover:text-brand"
												title="Ouvrir l'agenda"
												aria-label="Ouvrir l'agenda"
											>
												<CalendarDays class="size-3.5" strokeWidth={1.8} />
											</button>
										{/if}
									</div>
								</div>
							{:else if rdvClos}
								<div
									class="flex min-w-0 flex-1 flex-wrap items-center gap-2 rounded-xl border border-line/70 bg-card2/75 px-3 py-2"
								>
									<span class="flex min-w-0 items-center gap-2">
										{#if rdvClos.status === 'déballé'}
											<Package
												class="size-3.5 shrink-0 text-violet-600 dark:text-violet-400"
												strokeWidth={1.9}
											/>
										{:else if rdvClos.status === 'annulé'}
											<X class="size-3.5 shrink-0 text-destructive" strokeWidth={2.2} />
										{:else}
											<Undo2
												class="size-3.5 shrink-0 text-amber-600 dark:text-amber-400"
												strokeWidth={1.9}
											/>
										{/if}
										<span class="truncate text-[12.5px] text-foreground">
											<span class="text-muted-foreground">{rdvClos.libelle}</span>{' '}
											<span class="font-semibold"
												>{rdvClos.dateLongue}{rdvClos.time ? ` à ${rdvClos.time}` : ''}</span
											>
										</span>
									</span>
									<div class="ml-auto flex shrink-0 items-center gap-1.5">
										{@render statutRdv()}
									</div>
								</div>
							{:else if !estClient}
								<div
									class="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl border border-line/70 bg-card2/75 px-3 py-2"
								>
									<span
										class="grid size-7 shrink-0 place-items-center rounded-lg bg-card text-muted-foreground"
									>
										<CalendarClock class="size-3.5" strokeWidth={1.8} />
									</span>
									<p class="min-w-0 flex-1 text-[12px] text-muted-foreground">
										<span class="font-semibold text-foreground">Aucune date planifiée.</span>
										Aucun rendez-vous ni échéance à venir.
									</p>
								</div>
							{:else}
								<div
									class="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl border border-brand/20 bg-brand/[0.06] px-3 py-2"
								>
									<span
										class="grid size-7 shrink-0 place-items-center rounded-lg bg-brand/15 text-brand"
									>
										<ShoppingBag class="size-3.5" strokeWidth={1.8} />
									</span>
									<p class="min-w-0 flex-1 text-[12px] text-muted-foreground">
										<span class="font-semibold text-foreground">Dossier client actif.</span>
										{ventes.data?.length ?? 0} vente{(ventes.data?.length ?? 0) > 1 ? 's' : ''}
										<span class="mx-1 text-line-strong">·</span>
										<span class="font-semibold text-foreground tabular-nums"
											>{fmtMoney(totalVentesTTC)} € TTC</span
										>
									</p>
								</div>
							{/if}
							<button
								type="button"
								onclick={() => (open = false)}
								class="ml-auto grid size-8 shrink-0 place-items-center rounded-full bg-card2 text-muted-foreground transition-colors hover:bg-ink hover:text-background"
								title="Fermer"
								aria-label="Fermer"
							>
								<X class="size-3.5" strokeWidth={2.2} />
							</button>
						</div>

						<!-- Raisons d'issue : visibles juste sous l'échéance -->
						{#if contact.followUp?.status === 'déballé' && (contact.followUp?.nonVenteReason || contact.followUp?.nonVenteCode)}
							<div
								class="mx-5 mt-3 rounded-xl border border-violet-500/20 bg-violet-500/10 px-3.5 py-2"
							>
								{#if contact.followUp.nonVenteCode}
									<p class="text-[10.5px] font-bold text-violet-700 dark:text-violet-300">
										{reasonLabel(NON_VENTE_REASONS, contact.followUp.nonVenteCode)}
									</p>
								{/if}
								{#if contact.followUp.nonVenteReason}
									<p class="text-[12px] whitespace-pre-wrap text-foreground">
										{contact.followUp.nonVenteReason}
									</p>
								{/if}
							</div>
						{/if}

						{#if contact.followUp?.status === 'annulé' && (contact.followUp?.annulationReason || contact.followUp?.annulationCode)}
							<div class="mx-5 mt-3 rounded-xl border border-red-500/20 bg-red-500/10 px-3.5 py-2">
								{#if contact.followUp.annulationCode}
									<p class="text-[10.5px] font-bold text-red-700 dark:text-red-300">
										{reasonLabel(ANNULATION_REASONS, contact.followUp.annulationCode)}
									</p>
								{/if}
								{#if contact.followUp.annulationReason}
									<p class="text-[12px] whitespace-pre-wrap text-foreground">
										{contact.followUp.annulationReason}
									</p>
								{/if}
							</div>
						{/if}

						<div
							class="grid gap-4 px-5 py-4 lg:min-h-0 lg:flex-1 lg:grid-cols-12 lg:grid-rows-[minmax(0,1fr)]"
						>
							<!-- Colonne gauche : les informations du contact -->
							<div class="space-y-3.5 lg:col-span-6 lg:min-h-0 lg:overflow-y-auto lg:pr-1">
								<!-- Coordonnées -->
								<section class={CONTACT_VIEW_CARD_CLASS}>
									<div class="flex items-center gap-3">
										<Avatar
											photo={photoByName.get(contact.name.trim().toLowerCase())}
											label={initialsOf(contact.name)}
											alt={contact.name}
											class="size-10 shrink-0 border border-line/80 bg-card text-[12px] font-bold text-ink-soft"
										/>
										<div class="min-w-0 flex-1">
											<div class="flex flex-wrap items-center gap-2">
												<p
													class="truncate text-[17px] leading-tight font-bold tracking-[-0.02em] text-foreground"
												>
													{contact.name}
												</p>
												<span
													class={[
														'inline-flex h-5 items-center rounded-full px-2 text-[10px] font-bold tracking-[0.08em] uppercase',
														estClient
															? 'bg-brand/15 text-brand'
															: 'border border-line/70 bg-card text-muted-foreground'
													].join(' ')}
												>
													{estClient ? 'Client' : 'Contact'}
												</span>
											</div>
											{#if (contact.civilites?.length ?? 0) > 0 || contact.civilite}
												<p class="mt-0.5 text-[11px] font-medium text-muted-foreground">
													{(contact.civilites?.length
														? contact.civilites
														: [contact.civilite]
													).join(' · ')}
												</p>
											{/if}
										</div>
										{#if prochaineEcheance?.kind !== 'rdv'}
											<div class="shrink-0">
												{@render statutRdv()}
											</div>
										{/if}
									</div>
									<div class="mt-3 grid gap-2">
										<div
											class="relative flex min-h-10 items-center justify-start gap-2.5 rounded-xl border border-line/60 bg-card py-1.5 pr-9 pl-2.5"
										>
											<span
												class="grid size-7 shrink-0 place-items-center rounded-lg bg-brand/12 text-brand"
											>
												<PhoneCall class="size-3.5" strokeWidth={1.8} />
											</span>
											{#if contact.phone}
												<a
													href="tel:{contact.phone.replace(/\s/g, '')}"
													class="min-w-0 truncate rounded-sm py-0.5 font-mono text-[13px] leading-snug font-semibold text-foreground outline-none hover:text-brand focus:outline-none focus-visible:ring-1 focus-visible:ring-brand/40"
													>{formatPhone(contact.phone)}</a
												>
												<Button
													variant="ghost"
													size="icon-sm"
													onclick={() => copyValue('phone')}
													aria-label="Copier le téléphone"
													class="absolute top-1/2 right-1.5 size-7 -translate-y-1/2 text-muted-foreground hover:text-foreground"
												>
													{#if copied === 'phone'}
														<Check class="size-3.5 text-emerald-600 dark:text-emerald-400" />
													{:else}
														<Copy class="size-3.5" />
													{/if}
												</Button>
											{:else}
												<span class="text-[12px] text-muted-foreground">Aucun numéro</span>
											{/if}
										</div>
										<div
											class="relative flex min-h-10 items-center justify-start gap-2.5 rounded-xl border border-line/60 bg-card py-1.5 pr-9 pl-2.5"
										>
											<span
												class="grid size-7 shrink-0 place-items-center rounded-lg bg-card2 text-muted-foreground"
											>
												<MapPin class="size-3.5" strokeWidth={1.8} />
											</span>
											<p class="min-w-0 truncate py-0.5 text-[12px] leading-snug text-foreground">
												{contact.address ?? 'Adresse non renseignée'}
											</p>
											{#if contact.address}
												<Button
													variant="ghost"
													size="icon-sm"
													onclick={() => copyValue('address')}
													aria-label="Copier l'adresse"
													class="absolute top-1/2 right-1.5 size-7 -translate-y-1/2 text-muted-foreground hover:text-foreground"
												>
													{#if copied === 'address'}
														<Check class="size-3.5 text-emerald-600 dark:text-emerald-400" />
													{:else}
														<Copy class="size-3.5" />
													{/if}
												</Button>
											{/if}
										</div>
									</div>

									<dl class="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
										<div class="rounded-xl border border-line/60 bg-card px-2.5 py-2">
											<dt
												class="text-[9.5px] font-bold tracking-wider text-muted-foreground uppercase"
											>
												Projet
											</dt>
											<dd
												class="mt-0.5 text-[12px] leading-snug font-semibold break-words whitespace-normal text-foreground"
											>
												{projetCourt(contact.projet)}
											</dd>
										</div>
										<div class="rounded-xl border border-line/60 bg-card px-2.5 py-2">
											<dt
												class="text-[9.5px] font-bold tracking-wider text-muted-foreground uppercase"
											>
												Source
											</dt>
											<dd class="mt-0.5">
												{#if contact.source}
													<span
														class={[
															'inline-flex rounded-full px-2 py-px text-[10.5px] leading-snug font-semibold',
															sourceClass(contact.source)
														].join(' ')}>{sourceLabel(contact.source)}</span
													>
												{:else}
													<span class="text-[12px] text-muted-foreground">—</span>
												{/if}
											</dd>
										</div>
										<div class="rounded-xl border border-line/60 bg-card px-2.5 py-2">
											<dt
												class="text-[9.5px] font-bold tracking-wider text-muted-foreground uppercase"
											>
												Contact pris
											</dt>
											<dd class="mt-0.5 text-[12px] font-semibold text-foreground tabular-nums">
												{dateContact ? formatTsJour(dateContact) : '—'}
											</dd>
										</div>
										<div class="rounded-xl border border-line/60 bg-card px-2.5 py-2">
											<dt
												class="text-[9.5px] font-bold tracking-wider text-muted-foreground uppercase"
											>
												Pris par
											</dt>
											<dd class="mt-0.5 truncate text-[12px] font-semibold text-foreground">
												{contact.createdByName ? prenoms(contact.createdByName) : '—'}
											</dd>
										</div>
									</dl>

									<div
										class="mt-2 flex min-h-9 flex-wrap items-center gap-2 rounded-xl border border-line/60 bg-card px-3 py-1.5"
									>
										<span
											class="text-[9.5px] font-bold tracking-wider text-muted-foreground uppercase"
										>
											Binôme
										</span>
										{#if binome}
											<span class="flex items-center gap-1.5">
												<Avatar
													photo={photoByName.get(binome.trim().toLowerCase())}
													label={initialsOf(binome)}
													alt={binome}
													class="size-5 bg-muted text-[8px] font-bold text-muted-foreground"
												/>
												<span class="text-[12px] font-medium text-foreground">
													{prenoms(binome)}
												</span>
											</span>
										{:else}
											<span class="text-[12px] text-muted-foreground">Aucun binôme</span>
										{/if}
										{#if !estClient && contact.followUp?.type === 'rdv' && canWrite}
											<Select
												type="single"
												value={contact.followUp?.commercial ?? NONE}
												onValueChange={(v: string) => quickSetCommercial(v)}
											>
												<SelectTrigger
													size="xs"
													class="ml-auto h-7 gap-1 rounded-full border border-line bg-card2 px-2.5 py-0 text-[11px] font-semibold hover:border-line-strong data-[size=xs]:h-7 data-[size=xs]:gap-1 data-[size=xs]:px-2.5 data-[size=xs]:py-0 data-[size=xs]:text-[11px]"
												>
													{#if contact.followUp?.commercial}
														<Avatar
															photo={photoByName.get(
																contact.followUp.commercial.trim().toLowerCase()
															)}
															label={initialsOf(contact.followUp.commercial)}
															alt={contact.followUp.commercial}
															class="size-4 bg-muted text-[8px] font-bold text-muted-foreground"
														/>
													{:else}
														<UserRound class="size-3 text-muted-foreground" strokeWidth={1.8} />
													{/if}
													<span
														data-slot="select-value"
														class={contact.followUp?.commercial ? '' : 'text-muted-foreground'}
													>
														{contact.followUp?.commercial
															? prenoms(contact.followUp.commercial)
															: 'Attribuer'}
													</span>
												</SelectTrigger>
												<SelectContent>
													<SelectItem value={NONE}>Personne</SelectItem>
													{#each rattachables as c}
														<SelectItem value={commercialName(c)}>
															<span class="flex items-center gap-2">
																<Avatar
																	photo={photoByName.get(commercialName(c).trim().toLowerCase())}
																	label={initialsOf(commercialName(c))}
																	class="size-5 bg-muted text-[9px] font-bold text-muted-foreground"
																/>
																{commercialName(c)}
															</span>
														</SelectItem>
													{/each}
												</SelectContent>
											</Select>
										{/if}
									</div>
								</section>

								{#if viewQualifItems.length > 0}
									<section class={CONTACT_VIEW_CARD_CLASS}>
										<h3 class={CONTACT_SECTION_TITLE_CLASS}>
											<Sparkles class="size-3.5 text-brand" strokeWidth={1.9} />
											Questions découverte
										</h3>
										<div class="mt-2.5 flex flex-wrap gap-1.5">
											{#each viewQualifItems as item}
												<span
													class="inline-flex items-center rounded-full border border-line/60 bg-card px-2.5 py-1 text-[11px] font-medium text-foreground"
												>
													<span class="mr-1.5">{item.emoji}</span>{item.text}
												</span>
											{/each}
										</div>
									</section>
								{/if}

								<section class={CONTACT_VIEW_CARD_CLASS}>
									<h3 class={CONTACT_SECTION_TITLE_CLASS}>
										<FileText class="size-3.5 text-brand" strokeWidth={1.9} />
										Informations
									</h3>
									<p class="mt-2 text-[12px] leading-relaxed whitespace-pre-wrap text-foreground">
										{contact.note ? stripQualificationBlock(contact.note) || '—' : '—'}
									</p>
								</section>
							</div>

							<!-- Colonne droite : relances, historique et produits -->
							<div class="space-y-3.5 lg:col-span-6 lg:min-h-0 lg:overflow-y-auto lg:pr-1">
								<ContactJournal
									contactId={contact._id}
									recontacts={contact.recontacts}
									followUp={contact.followUp}
									onAdded={(entry) =>
										contact &&
										(contact = {
											...contact,
											recontacts: [...(contact.recontacts ?? []), entry]
										})}
									onRemoved={(date) =>
										contact &&
										(contact = {
											...contact,
											recontacts: (contact.recontacts ?? []).filter((r) => r.date !== date)
										})}
								/>

								<!-- Historique complet, groupé par mois -->
								<section class={[CONTACT_VIEW_CARD_CLASS, 'space-y-3'].join(' ')}>
									<div class="flex flex-wrap items-center justify-between gap-2">
										<h3 class={CONTACT_SECTION_TITLE_CLASS}>
											<History class="size-3.5 text-brand" strokeWidth={1.9} />
											Historique
										</h3>
										<span
											class="rounded-full border border-line/70 bg-card px-2.5 py-0.5 text-[10.5px] font-bold text-muted-foreground tabular-nums"
										>
											{timeline.length}
										</span>
									</div>

									{#if timelineGroupes.length > 0}
										<div class="space-y-3">
											{#each timelineGroupes as groupe (groupe.key)}
												<div>
													<p
														class="mb-1.5 text-[9.5px] font-bold tracking-[0.14em] text-muted-foreground uppercase"
													>
														{groupe.label}
													</p>
													<ol
														class="relative space-y-1.5 before:absolute before:top-1 before:bottom-1 before:left-[13px] before:w-px before:bg-line-strong/70"
													>
														{#each groupe.entries as entry, i (entry.at + '-' + entry.kind + '-' + i)}
															<li class="relative flex items-start gap-2.5">
																<span
																	class={[
																		'relative z-10 grid size-7 shrink-0 place-items-center rounded-lg text-[11px] ring-2 ring-card2',
																		entry.tone
																	].join(' ')}>{entry.icon}</span
																>
																<div
																	class="min-w-0 flex-1 rounded-xl border border-line/60 bg-card px-3 py-2"
																>
																	<div class="flex items-baseline justify-between gap-2">
																		<p
																			class="min-w-0 truncate text-[12px] font-semibold text-foreground"
																		>
																			{entry.label}
																		</p>
																		<span
																			class="shrink-0 text-[10px] text-muted-foreground tabular-nums"
																		>
																			{formatTsJour(entry.at)}
																		</span>
																	</div>
																	{#if entry.detail}
																		<p
																			class="mt-0.5 text-[11px] leading-snug whitespace-pre-wrap text-muted-foreground"
																		>
																			{entry.detail}
																		</p>
																	{/if}
																</div>
															</li>
														{/each}
													</ol>
												</div>
											{/each}
										</div>
									{:else}
										<p
											class="rounded-xl border border-dashed border-line-strong/80 bg-card/50 px-3 py-4 text-center text-[12px] text-muted-foreground"
										>
											Aucun événement pour l'instant.
										</p>
									{/if}
								</section>

								<!-- Ventes -->
								<section class={[CONTACT_VIEW_CARD_CLASS, 'space-y-3'].join(' ')}>
									<div class="space-y-1">
										<div class="flex items-center justify-between gap-2">
											<h3 class={CONTACT_SECTION_TITLE_CLASS}>
												<ShoppingBag class="size-3.5 text-foreground" strokeWidth={1.9} />
												Ventes
											</h3>
											{#if canWrite}
												<Button
													variant={(ventes.data?.length ?? 0) > 0 ? 'secondary' : 'default'}
													size="xs"
													class="h-8 shrink-0 rounded-[11px] px-3 text-[11.5px]"
													onclick={() => (saleOpen = true)}
												>
													<Plus class="size-3.5" />
													Ajouter une vente
												</Button>
											{/if}
										</div>
									</div>

									{#if ventesListe.length > 0}
										<div class="grid grid-cols-3 gap-2">
											<div class="rounded-[13px] border border-line/70 bg-card2/60 px-3 py-2.5">
												<p
													class="text-[9px] font-bold tracking-[0.08em] text-muted-foreground uppercase"
												>
													Dossiers
												</p>
												<p
													class="mt-1 text-[18px] leading-none font-extrabold text-foreground tabular-nums"
												>
													{ventesListe.length}
												</p>
											</div>
											<div class="rounded-[13px] border border-line/70 bg-card2/60 px-3 py-2.5">
												<p
													class="text-[9px] font-bold tracking-[0.08em] text-muted-foreground uppercase"
												>
													Total TTC
												</p>
												<p
													class="mt-1 truncate text-[16px] leading-none font-extrabold text-foreground tabular-nums"
												>
													{fmtMoney(totalVentesTTC)} €
												</p>
											</div>
											<div class="rounded-[13px] border border-line/70 bg-card2/60 px-3 py-2.5">
												<p
													class="text-[9px] font-bold tracking-[0.08em] text-muted-foreground uppercase"
												>
													Validées
												</p>
												<p
													class="mt-1 flex items-baseline gap-1.5 text-[18px] leading-none font-extrabold text-emerald-700 tabular-nums dark:text-emerald-300"
												>
													{ventesValides}{#if ventesATraiter > 0}<span
															class="text-[10px] font-bold text-orange-600 dark:text-orange-300"
															>· {ventesATraiter} à traiter</span
														>{/if}
												</p>
											</div>
										</div>
									{/if}

									{#if (ventes.data?.length ?? 0) > 0}
										<div class="space-y-1.5">
											{#each ventes.data ?? [] as vente (vente._id)}
												{@const dateMetrage = dateMeta(vente.dateMetrage)}
												{@const datePose = dateMeta(vente.datePose)}
												{@const etatMetrage = etatEtape(vente.dateMetrage, vente.metrageConfirmeAt)}
												{@const etatPose = etatEtape(vente.datePose, vente.poseConfirmeAt)}
												{@const dateSignature = new Date(vente.date)}
												{@const produits = [...new Set(vente.produits.map((p) => p.produit))]}
												{@const produitLabel = produits.join(' · ')}
												<article
													class={[
														'overflow-hidden rounded-[18px] border border-line/70 bg-card shadow-none',
														venteCardClass(vente.statut, suiviDeVente(vente))
													].join(' ')}
												>
													<!-- Ventes et montants : le cœur du dossier -->
													<div
														class="flex flex-wrap items-start justify-between gap-3 px-3.5 pt-3.5"
													>
														<div class="flex min-w-0 flex-1 items-start gap-2.5">
															<span
																class="grid size-8 shrink-0 place-items-center rounded-[10px] border border-line/60 bg-card2 text-foreground"
															>
																<Package class="size-4" strokeWidth={1.8} />
															</span>
															<div class="min-w-0 flex-1">
																<p
																	class="text-[13px] leading-snug font-semibold break-words text-foreground"
																>
																	{produitLabel || 'Vente'}
																</p>
																<div
																	class="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10.5px] text-muted-foreground"
																>
																	{#if vente.paiement}
																		<span class="text-line-strong">·</span>
																		<span>{paiementLabel(vente.paiement)}</span>
																	{/if}
																	<span class="text-line-strong">·</span>
																	<span
																		>Vendu par {prenoms(
																			vente.vendeurDisplay ?? vente.vendeurName
																		)}</span
																	>
																</div>
															</div>
														</div>
														<div
															class="shrink-0 rounded-[12px] border border-line/60 bg-card2 px-3 py-2 text-right"
														>
															<p
																class={[
																	'text-[18px] leading-none font-bold tracking-[-0.03em] tabular-nums',
																	venteTotalClass(vente.statut)
																].join(' ')}
															>
																{fmtMoney(vente.totalTTC)}
																<span class="text-[11px] font-bold">€</span>
															</p>
															<p
																class="mt-1 text-[9px] font-semibold tracking-wider text-muted-foreground uppercase"
															>
																TTC
															</p>
														</div>
													</div>

													<!-- Les trois dates du dossier -->
													<div class="mt-2.5 grid grid-cols-3 gap-1.5 px-2.5">
														<div
															class="rounded-[10px] border border-line/70 bg-card2/50 px-2.5 py-2"
														>
															<p
																class="text-[9.5px] font-bold tracking-wider text-muted-foreground uppercase"
															>
																Signature
															</p>
															<p class="mt-1 flex items-baseline gap-1">
																<span
																	class="text-[16px] leading-none font-bold text-foreground tabular-nums"
																	>{dateSignature.getDate()}</span
																>
																<span
																	class="text-[10px] font-semibold text-muted-foreground uppercase"
																	>{dateSignature.toLocaleDateString('fr-FR', {
																		month: 'short'
																	})}</span
																>
																<span class="text-[10px] text-muted-foreground"
																	>{dateSignature.getFullYear()}</span
																>
															</p>
															<p
																class="mt-1 text-[10px] font-medium text-emerald-700 dark:text-emerald-300"
															>
																Signée
															</p>
														</div>

														<Popover>
															<PopoverTrigger
																class="rounded-[10px] border border-line/70 bg-card2/50 px-2.5 py-2 text-left transition-colors hover:border-line-strong hover:bg-card2"
															>
																<div class="flex items-center justify-between gap-1">
																	<p
																		class="text-[9.5px] font-bold tracking-wider text-muted-foreground uppercase"
																	>
																		Métrage
																	</p>
																	<CalendarDays
																		class="size-2.5 shrink-0 text-muted-foreground/70"
																		strokeWidth={1.8}
																	/>
																</div>
																{#if dateMetrage}
																	<p class="mt-1 flex items-baseline gap-1">
																		<span
																			class="text-[16px] leading-none font-bold text-foreground tabular-nums"
																			>{dateMetrage.num}</span
																		>
																		<span
																			class="text-[10px] font-semibold text-muted-foreground uppercase"
																			>{dateMetrage.mois}</span
																		>
																		<span class="text-[10px] text-muted-foreground"
																			>{dateMetrage.annee}</span
																		>
																	</p>
																	<p
																		class={['mt-px text-[9px] font-medium', etatMetrage.tone].join(
																			' '
																		)}
																	>
																		{etatMetrage.label}
																	</p>
																{:else}
																	<p class="mt-px text-[10px] font-semibold text-muted-foreground">
																		À planifier
																	</p>
																{/if}
															</PopoverTrigger>
															<PopoverContent
																class="w-auto rounded-2xl border border-line bg-card p-0 shadow-[var(--ombre-forte)]"
																align="start"
															>
																<Calendar
																	locale="fr-FR"
																	type="single"
																	value={isoVersDate(vente.dateMetrage)}
																	onValueChange={(value: DateValue | undefined) => {
																		if (value)
																			changeDateVente(vente._id, 'dateMetrage', value.toString());
																	}}
																/>
																{#if vente.dateMetrage}
																	<button
																		type="button"
																		class="w-full px-3 py-2 text-[11.5px] font-medium text-muted-foreground transition-colors hover:bg-glass-1 hover:text-foreground"
																		onclick={() => changeDateVente(vente._id, 'dateMetrage', '')}
																	>
																		Effacer métrage
																	</button>
																{/if}
															</PopoverContent>
														</Popover>

														<Popover>
															<PopoverTrigger
																class="rounded-[10px] border border-line/70 bg-card2/50 px-2.5 py-2 text-left transition-colors hover:border-line-strong hover:bg-card2"
															>
																<div class="flex items-center justify-between gap-1">
																	<p
																		class="text-[9.5px] font-bold tracking-wider text-muted-foreground uppercase"
																	>
																		Pose
																	</p>
																	<CalendarDays
																		class="size-2.5 shrink-0 text-muted-foreground/70"
																		strokeWidth={1.8}
																	/>
																</div>
																{#if datePose}
																	<p class="mt-1 flex items-baseline gap-1">
																		<span
																			class="text-[16px] leading-none font-bold text-foreground tabular-nums"
																			>{datePose.num}</span
																		>
																		<span
																			class="text-[10px] font-semibold text-muted-foreground uppercase"
																			>{datePose.mois}</span
																		>
																		<span class="text-[10px] text-muted-foreground"
																			>{datePose.annee}</span
																		>
																	</p>
																	<p
																		class={['mt-px text-[9px] font-medium', etatPose.tone].join(
																			' '
																		)}
																	>
																		{etatPose.label}
																	</p>
																{:else}
																	<p class="mt-px text-[10px] font-semibold text-muted-foreground">
																		À planifier
																	</p>
																{/if}
															</PopoverTrigger>
															<PopoverContent
																class="w-auto rounded-2xl border border-line bg-card p-0 shadow-[var(--ombre-forte)]"
																align="start"
															>
																<Calendar
																	locale="fr-FR"
																	type="single"
																	value={isoVersDate(vente.datePose)}
																	onValueChange={(value: DateValue | undefined) => {
																		if (value)
																			changeDateVente(vente._id, 'datePose', value.toString());
																	}}
																/>
																{#if vente.datePose}
																	<button
																		type="button"
																		class="w-full px-3 py-2 text-[11.5px] font-medium text-muted-foreground transition-colors hover:bg-glass-1 hover:text-foreground"
																		onclick={() => changeDateVente(vente._id, 'datePose', '')}
																	>
																		Effacer pose
																	</button>
																{/if}
															</PopoverContent>
														</Popover>
													</div>

													<!-- Parcours du dossier et état de confortation -->
													<div
														class="mx-2.5 mt-2.5 flex flex-wrap items-center justify-between gap-1.5 rounded-[12px] border border-line/70 bg-card2/50 p-2.5"
													>
														<div class="min-w-0">
															<VenteParcours {vente} />
														</div>
														<div class="flex flex-wrap items-center gap-1.5">
															{#if canWrite}
																<Select
																	type="single"
																	value={vente.statut ?? 'valide'}
																	onValueChange={(v) => onVenteStatutChange(vente, v)}
																>
																	<SelectTrigger
																		size="xs"
																		style="background-color: transparent"
																		class="h-7 w-fit shrink-0 rounded-[9px] border border-line/70 bg-card2/60 px-2.5 text-[10.5px] font-bold shadow-none data-[size=xs]:h-7 data-[size=xs]:gap-1 data-[size=xs]:px-2.5 data-[size=xs]:py-0 data-[size=xs]:text-[10.5px] [&>svg]:opacity-60"
																	>
																		<span
																			data-slot="select-value"
																			class={[
																				'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-bold whitespace-nowrap',
																				venteStatutClass(vente.statut)
																			].join(' ')}
																		>
																			{venteEmoji(vente.statut)}
																			{venteStatutLabel(vente.statut)}
																		</span>
																	</SelectTrigger>
																	<SelectContent>
																		<SelectItem value="valide">Valide</SelectItem>
																		{#if isManager}
																			<SelectItem value="erreur">Erreur</SelectItem>
																		{/if}
																		<SelectItem value="annulée">Annulée</SelectItem>
																	</SelectContent>
																</Select>
															{/if}
															{#if vente.paiement === 'financement' && canWrite}
																{@const fi = fiStatutOf(vente.fiStatut, vente.fiAccepte)}
																<Select
																	type="single"
																	value={fi}
																	onValueChange={(value: string) =>
																		changeFiStatut(vente._id, value as FiStatut)}
																>
																	<SelectTrigger
																		size="xs"
																		class={[
																			'h-7 w-fit shrink-0 rounded-[9px] border border-line/70 bg-card2/60 px-2.5 text-[10.5px] font-bold shadow-none data-[size=xs]:h-7 data-[size=xs]:gap-0.5 data-[size=xs]:px-2.5 data-[size=xs]:py-0 data-[size=xs]:text-[10.5px] [&>svg]:size-2.5 [&>svg]:opacity-60',
																			paiementClass(vente.paiement, vente.fiStatut, vente.fiAccepte)
																		].join(' ')}
																		aria-label="Changer l'état du financement"
																	>
																		<span data-slot="select-value"
																			>FI · {fiLabel(vente.fiStatut, vente.fiAccepte)}</span
																		>
																	</SelectTrigger>
																	<SelectContent>
																		<SelectItem value="en attente">En attente</SelectItem>
																		<SelectItem value="accepté">Accepté</SelectItem>
																		<SelectItem value="refusé">Refusé</SelectItem>
																	</SelectContent>
																</Select>
															{/if}
															<button
																type="button"
																role="switch"
																aria-checked={!!vente.confortee}
																aria-label="Vente confortée"
																onclick={() => toggleConfortation(vente._id, !vente.confortee)}
																class="flex h-7 items-center gap-1 rounded-[9px] border border-line/70 bg-card2/60 px-2.5 text-[10.5px] font-bold transition-colors hover:bg-card2"
															>
																<span
																	class={[
																		'rounded-md px-1.5 py-0.5 text-[10px] font-bold',
																		confortationClass(vente.confortee)
																	].join(' ')}
																>
																	{confortationLabel(vente.confortee)}
																</span>
																<span
																	class={[
																		'relative h-3 w-5 shrink-0 rounded-full transition-colors',
																		vente.confortee ? 'bg-emerald-500' : 'bg-muted-foreground/30'
																	].join(' ')}
																>
																	<span
																		class={[
																			'absolute top-0.5 size-2 rounded-full bg-white shadow-xs transition-all',
																			vente.confortee ? 'left-2.5' : 'left-0.5'
																		].join(' ')}
																	></span>
																</span>
															</button>
															<span
																class="flex h-7 items-center gap-1 rounded-[9px] border border-line/70 bg-card2/60 px-2.5 text-[10.5px] font-bold"
																title="Une date passée ne vaut pas confirmation : valide l'étape pour la clôturer"
															>
																<span
																	class={[
																		'rounded-md px-1.5 py-0.5 text-[10px] font-bold',
																		suiviClass(suiviDeVente(vente))
																	].join(' ')}
																>
																	{suiviLabel(suiviDeVente(vente))}
																</span>
																{#if canWrite && etapeAConfirmer(vente)}
																	<button
																		type="button"
																		class="inline-flex h-5 items-center gap-1 rounded-md bg-emerald-500/15 px-1.5 text-[9.5px] font-bold text-emerald-700 transition-colors hover:bg-emerald-500/25 dark:text-emerald-300"
																		onclick={() =>
																			confirmerEtapeVente(
																				vente._id,
																				etapeAConfirmer(vente) ?? 'pose'
																			)}
																		title="Confirmer que l'étape a bien eu lieu"
																	>
																		<Check class="size-2.5" />
																		Confirmer
																	</button>
																{/if}
															</span>
														</div>
													</div>
													{#if suiviError?.venteId === vente._id}
														<p class="mt-1 px-3 text-[10.5px] font-medium text-destructive">
															{suiviError.message}
														</p>
													{/if}

													<!-- Actions séparées des indicateurs de suivi regroupés juste au-dessus. -->
													<div
														class="mt-2 flex justify-end gap-0.5 border-t border-line/50 px-3 py-1.5"
													>
														<div class="flex shrink-0 items-center gap-0.5">
															{#if canWrite}
																<button
																	type="button"
																	onclick={() => openEditVente(vente)}
																	class="rounded-md p-1 text-muted-foreground transition-colors hover:bg-glass-2 hover:text-foreground"
																	aria-label="Modifier la vente"
																>
																	<Pencil class="size-3" strokeWidth={1.7} />
																</button>
															{/if}
															{#if isManager}
																<button
																	type="button"
																	onclick={() => handleRemoveVente(vente)}
																	class="rounded-md p-1 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
																	aria-label="Supprimer la vente"
																>
																	<Trash2 class="size-3" strokeWidth={1.7} />
																</button>
															{/if}
														</div>
													</div>

													{#if venteStatutError?.venteId === vente._id}
														<p class="px-3 pb-1 text-[10.5px] font-medium text-destructive">
															{venteStatutError.message}
														</p>
													{/if}

													{#if vente.statut === 'erreur' && vente.erreur}
														<div class="mx-3 mb-1.5 rounded-lg bg-orange-500/10 px-2 py-1.5">
															<div class="flex flex-wrap items-center justify-between gap-2">
																<p
																	class="flex items-center gap-1.5 text-[10px] font-semibold tracking-wider text-orange-700 uppercase dark:text-orange-300"
																>
																	<AlertTriangle class="size-3" />
																	Dossier en erreur
																	{#if vente.erreur.par}
																		<span class="font-medium normal-case">— {vente.erreur.par}</span
																		>
																	{/if}
																</p>
																{#if isManager}
																	<button
																		type="button"
																		onclick={() => handleRemoveErreur(vente._id)}
																		class="flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium text-orange-700 transition-colors hover:bg-orange-500/10 dark:text-orange-300"
																	>
																		<X class="size-3" />
																		Supprimer l'erreur
																	</button>
																{/if}
															</div>
															{#if (vente.erreur.manquants?.length ?? 0) > 0}
																<div class="mt-1 flex flex-wrap gap-1">
																	{#each vente.erreur.manquants ?? [] as manquant}
																		<span
																			class="rounded-full bg-orange-500/15 px-2 py-0.5 text-[9.5px] font-medium text-orange-700 dark:text-orange-300"
																		>
																			{manquant}
																		</span>
																	{/each}
																</div>
															{/if}
															{#if vente.erreur.note}
																<p class="mt-1 text-[11px] whitespace-pre-wrap text-foreground/80">
																	{vente.erreur.note}
																</p>
															{/if}
														</div>
													{/if}
												</article>
											{/each}
										</div>
									{/if}
								</section>
							</div>
						</div>
					</div>
				{:else if mode === 'edit'}
					<!-- Édition : même structure, mêmes hauteurs et mêmes blocs que Nouveau Contact -->
					<form
						id="editContactForm"
						onsubmit={handleSave}
						class="mx-auto max-w-3xl space-y-4 px-5 py-4"
					>
						<section class={[CONTACT_SECTION_CLASS, 'space-y-3.5'].join(' ')}>
							<h3 class={CONTACT_SECTION_TITLE_CLASS}>
								<UserRound class="size-3.5 text-brand" strokeWidth={1.9} />
								Coordonnées & projet
							</h3>

							<div class="grid grid-cols-1 gap-3.5 md:grid-cols-2">
								<div class="space-y-1.5">
									<div class="flex min-h-7 flex-wrap items-center justify-between gap-2">
										<Label for="editContactName" class={CONTACT_LABEL_CLASS}>Nom</Label>
										<div class="flex flex-wrap gap-1">
											{#each CIVILITES as c}
												<button
													type="button"
													onclick={() => toggleEditCivilite(c)}
													class={civiliteChipClass(editCivilites.includes(c))}
												>
													{c}
												</button>
											{/each}
										</div>
									</div>
									<Input
										id="editContactName"
										required
										bind:value={editName}
										class={CONTACT_FIELD_CLASS}
									/>
								</div>

								<div class="space-y-1.5">
									<div class="flex min-h-7 items-center justify-between gap-2">
										<Label for="editContactAddress" class={CONTACT_LABEL_CLASS}>Adresse</Label>
									</div>
									<AddressInput
										id="editContactAddress"
										inputClass={CONTACT_FIELD_CLASS}
										bind:value={editAddress}
										onPickDetails={(d) => {
											editAddressStreet = d.street ?? '';
											editAddressPostalCode = d.postalCode ?? '';
											editAddressCity = d.city ?? '';
											editLatitude = d.latitude;
											editLongitude = d.longitude;
										}}
									/>
								</div>

								<div class="space-y-1.5">
									<Label for="editContactPhone" class={CONTACT_LABEL_CLASS}>Téléphone</Label>
									<Input
										id="editContactPhone"
										type="tel"
										value={formatPhone(editPhone)}
										oninput={(e) => {
											editPhone = formatPhone(e.currentTarget.value);
											onPhoneInput(e);
										}}
										class={CONTACT_FIELD_CLASS}
									/>
								</div>

								<div class="space-y-1.5">
									<Label for="editContactSource" class={CONTACT_LABEL_CLASS}>Source</Label>
									<Select type="single" bind:value={editSource}>
										<SelectTrigger id="editContactSource" class={CONTACT_FIELD_CLASS}>
											<span data-slot="select-value" class={editSource ? '' : 'text-ink-mute'}>
												{editSource ? sourceLabel(editSource) : 'Choisir une source'}
											</span>
										</SelectTrigger>
										<SelectContent>
											{#each contactSources as item}
												<SelectItem value={item}>{sourceLabel(item)}</SelectItem>
											{/each}
										</SelectContent>
									</Select>
								</div>

								<div class="space-y-1.5">
									<Label for="editContactDate" class={CONTACT_LABEL_CLASS}>Date du contact</Label>
									<Input
										id="editContactDate"
										type="date"
										bind:value={editDateContact}
										class={CONTACT_FIELD_CLASS}
									/>
								</div>

								<div class="space-y-1.5">
									<Label for="editContactProjet" class={CONTACT_LABEL_CLASS}>Projet</Label>
									<Select type="single" bind:value={editProjet}>
										<SelectTrigger id="editContactProjet" class={CONTACT_FIELD_CLASS}>
											<span data-slot="select-value" class={editProjet ? '' : 'text-ink-mute'}>
												{editProjet ? editProjet : 'Choisir une famille'}
											</span>
										</SelectTrigger>
										<SelectContent>
											{#each FAMILLES as item}
												<SelectItem value={item}>{item}</SelectItem>
											{/each}
										</SelectContent>
									</Select>
								</div>

								{#if canReassign}
									<div class="space-y-1.5 md:col-span-2">
										<Label for="editContactCreatedBy" class={CONTACT_LABEL_CLASS}>Pris par</Label>
										<Select type="single" bind:value={editCreatedBy}>
											<SelectTrigger id="editContactCreatedBy" class={CONTACT_FIELD_CLASS}>
												<span data-slot="select-value">
													{preneurOptions.find((o) => o._id === editCreatedBy)?.name ??
														'Choisir qui a pris le contact'}
												</span>
											</SelectTrigger>
											<SelectContent>
												{#each preneurOptions as o (o._id)}
													<SelectItem value={o._id}>{o.name}{o.isMe ? ' (moi)' : ''}</SelectItem>
												{/each}
											</SelectContent>
										</Select>
										<p class="text-[11.5px] text-muted-foreground">
											Réservé à l'administrateur, au directeur de zone et au directeur d'agence. Le
											contact est ensuite rattaché à cette personne (technicien conseil de la
											fiche).
										</p>
									</div>
								{/if}
							</div>
						</section>

						<!-- Suivi commercial (RDV / rappel) -->
						<section class={[CONTACT_SECTION_CLASS, 'space-y-3.5'].join(' ')}>
							<div class="flex flex-wrap items-center justify-between gap-2">
								<h3 class={CONTACT_SECTION_TITLE_CLASS}>
									<CalendarClock class="size-3.5 text-brand" strokeWidth={1.9} />
									Suivi commercial
								</h3>
								{#if editFollowUpType === 'rdv'}
									<button
										type="button"
										onclick={() => (editAgendaOpen = true)}
										class="inline-flex h-7 items-center gap-1.5 rounded-full border border-line bg-card px-3 text-[11px] font-semibold text-foreground transition-colors hover:border-brand hover:text-brand"
									>
										<CalendarDays class="size-3.5 text-brand" strokeWidth={1.8} />
										Voir l'agenda
									</button>
								{/if}
							</div>

							<div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
								<button
									type="button"
									onclick={() => (editFollowUpType = 'rdv')}
									aria-pressed={editFollowUpType === 'rdv'}
									class={suiviTileClass(editFollowUpType === 'rdv', 'rdv')}
								>
									<span class={suiviTileIconClass(editFollowUpType === 'rdv', 'rdv')}>
										<CalendarPlus class="size-3.5" strokeWidth={1.8} />
									</span>
									<span class="text-[12.5px] leading-tight font-semibold">
										Placer un rendez-vous
									</span>
								</button>
								<button
									type="button"
									onclick={() => (editFollowUpType = 'rappel')}
									aria-pressed={editFollowUpType === 'rappel'}
									class={suiviTileClass(editFollowUpType === 'rappel', 'rappel')}
								>
									<span class={suiviTileIconClass(editFollowUpType === 'rappel', 'rappel')}>
										<BellRing class="size-3.5" strokeWidth={1.8} />
									</span>
									<span class="text-[12.5px] leading-tight font-semibold">
										Placer une date de rappel
									</span>
								</button>
							</div>

							{#if editFollowUpType === 'rappel' && contact?.followUp?.type === 'rdv'}
								<div class="space-y-1.5">
									<Label for="editSwitchReason" class={CONTACT_LABEL_CLASS}>
										Raison du passage en rappel
									</Label>
									<Input
										id="editSwitchReason"
										placeholder="Ex : client injoignable, reporté…"
										bind:value={editSwitchReason}
										class={CONTACT_FIELD_CLASS}
									/>
								</div>
							{/if}

							<div class="flex flex-wrap gap-3">
								<div class="min-w-[12rem] flex-1 space-y-1.5">
									<Label class={CONTACT_LABEL_CLASS}>Date</Label>
									<Popover>
										<PopoverTrigger
											class={[
												CONTACT_FIELD_CLASS,
												'flex items-center justify-start gap-2 font-medium'
											].join(' ')}
										>
											<CalendarDays class="size-3.5 shrink-0 text-brand" strokeWidth={1.8} />
											{formattedDate}
										</PopoverTrigger>
										<PopoverContent
											class="w-auto rounded-2xl border border-line bg-card p-0 shadow-[var(--ombre-forte)]"
											align="start"
										>
											<Calendar
												locale="fr-FR"
												type="single"
												value={editFollowUpDate}
												isDateDisabled={(date) =>
													editFollowUpType === 'rdv' &&
													isSunday(date) &&
													!keepsLegacySunday(date as CalendarDate)}
												onValueChange={(value: DateValue | undefined) => {
													if (value) editFollowUpDate = value as CalendarDate;
												}}
											/>
										</PopoverContent>
									</Popover>
								</div>
								{#if editFollowUpType === 'rdv'}
									<div class="w-32 space-y-1.5">
										<Label class={CONTACT_LABEL_CLASS}>Heure</Label>
										<Select type="single" bind:value={editFollowUpTime}>
											<SelectTrigger class={CONTACT_FIELD_CLASS}>
												<span data-slot="select-value" class="tabular-nums">
													{editFollowUpTime}
												</span>
											</SelectTrigger>
											<SelectContent>
												{#each SUIVI_TIMES as time}
													<SelectItem value={time}>{time}</SelectItem>
												{/each}
											</SelectContent>
										</Select>
									</div>
								{/if}
							</div>

							{#if editFollowUpType === 'rdv'}
								<div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
									<div class="space-y-1.5">
										<Label class={CONTACT_LABEL_CLASS}>Commercial rattaché</Label>
										<Select type="single" bind:value={editRdvCommercial}>
											<SelectTrigger class={CONTACT_FIELD_CLASS}>
												{#if editRdvCommercial !== NONE}
													<Avatar
														photo={photoByName.get(editRdvCommercial.trim().toLowerCase())}
														label={initialsOf(editRdvCommercial)}
														alt={editRdvCommercial}
														class="size-5 bg-muted text-[9px] font-bold text-muted-foreground"
													/>
												{/if}
												<span data-slot="select-value">
													{editRdvCommercial !== NONE ? editRdvCommercial : 'Aucun'}
												</span>
											</SelectTrigger>
											<SelectContent>
												<SelectItem value={NONE}>Aucun</SelectItem>
												{#each rattachables as c}
													<SelectItem value={commercialName(c)}>
														<span class="flex items-center gap-2">
															<Avatar
																photo={photoByName.get(commercialName(c).trim().toLowerCase())}
																label={initialsOf(commercialName(c))}
																class="size-5 bg-muted text-[9px] font-bold text-muted-foreground"
															/>
															{commercialName(c)}
														</span>
													</SelectItem>
												{/each}
											</SelectContent>
										</Select>
									</div>
									{#if canWrite}
										<div class="space-y-1.5">
											<Label class={CONTACT_LABEL_CLASS}>Statut</Label>
											<Select type="single" bind:value={editRdvStatus}>
												<SelectTrigger class={CONTACT_FIELD_CLASS}>
													<span data-slot="select-value">
														{editRdvStatus !== NONE ? rdvStatusLabel(editRdvStatus) : 'Programmé'}
													</span>
												</SelectTrigger>
												<SelectContent>
													<SelectItem value={NONE}>Programmé</SelectItem>
													<SelectItem value="déballé">Déballé</SelectItem>
													<SelectItem value="à reprogrammer">À reprogrammer</SelectItem>
													<SelectItem value="annulé">Annulé</SelectItem>
												</SelectContent>
											</Select>
										</div>
									{/if}
								</div>
							{/if}
						</section>

						<QualificationQuestions bind:answers={editQualif} />

						<!-- Informations sur le contact : la note, sous le questionnaire -->
						<section class={[CONTACT_SECTION_CLASS, 'space-y-3'].join(' ')}>
							<h3 class={CONTACT_SECTION_TITLE_CLASS}>
								<FileText class="size-3.5 text-brand" strokeWidth={1.9} />
								Informations sur le contact
							</h3>
							<Textarea
								id="editContactNote"
								rows={4}
								aria-label="Informations sur le contact"
								placeholder="Notes libres sur le contact…"
								bind:value={editNote}
								class="min-h-24 rounded-xl border-line bg-card shadow-none"
							/>
						</section>

						{#if editError}
							<p
								class="rounded-xl bg-destructive/10 px-3.5 py-2 text-[12px] font-medium text-destructive"
							>
								{editError}
							</p>
						{/if}
					</form>
				{/if}
			</div>
		{/if}

		<!-- Barre d'actions : le reste est rangé dans « Plus ». -->
		<!-- Refus du serveur (ex. marquage « traité » non autorisé) : visible au pied de la fiche. -->
		{#if traiteError}
			<p
				class="mx-5 mb-2 rounded-xl bg-destructive/10 px-3 py-2 text-[12px] font-medium text-destructive"
			>
				{traiteError}
			</p>
		{/if}
		<DialogFooter
			class="flex shrink-0 flex-col gap-2 border-t border-line/80 bg-card px-5 py-3.5 sm:flex-row sm:items-center"
		>
			{#if mode === 'view'}
				<Popover bind:open={actionsOuvertes}>
					<PopoverTrigger
						class="order-1 inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-full border border-line bg-card2/80 px-4 text-[12px] font-bold tracking-[0.06em] text-foreground uppercase transition-colors hover:border-line-strong hover:bg-card2 sm:order-none sm:mr-auto"
					>
						<Ellipsis class="size-4" />
						Plus
					</PopoverTrigger>
					<PopoverContent align="start" class="w-60 gap-0.5 p-1.5">
						{#if !estClient && contact?.followUp?.type === 'rdv'}
							<button
								type="button"
								class={itemAction}
								onclick={() => {
									actionsOuvertes = false;
									copyAnnonceRdv();
								}}
							>
								<Megaphone class="size-3.5 text-muted-foreground" />
								{annonceCopied ? 'Annonce copiée !' : 'Annoncer le rendez-vous'}
							</button>
						{/if}
						<button
							type="button"
							class={itemAction}
							onclick={() => {
								actionsOuvertes = false;
								printContactSheet('moderne');
							}}
						>
							{#if isPrinted}
								<Check class="size-3.5 text-emerald-700 dark:text-emerald-300" />
								Fiche imprimée
							{:else}
								<Printer class="size-3.5 text-muted-foreground" />
								Imprimer la fiche
							{/if}
						</button>
						{#if canDelete}
							<div class="my-1 h-px bg-line"></div>
							{#if estClient && contact?.followUp?.date}
								<button
									type="button"
									class="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[12.5px] font-medium text-destructive transition-colors hover:bg-destructive/10"
									onclick={() => {
										actionsOuvertes = false;
										deleteSuiviError = '';
										deleteSuiviOpen = true;
									}}
								>
									<CalendarX class="size-3.5" />
									Supprimer le rendez-vous
								</button>
							{/if}
							<button
								type="button"
								class="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[12.5px] font-medium text-destructive transition-colors hover:bg-destructive/10"
								onclick={() => {
									actionsOuvertes = false;
									deleteOpen = true;
								}}
							>
								<Trash2 class="size-3.5" />
								{estClient ? 'Supprimer la fiche client' : 'Supprimer'}
							</button>
						{/if}
					</PopoverContent>
				</Popover>

				{#if contact?.followUp?.date && (suiviKind === 'rdv' || suiviKind === 'rappel')}
					<Popover
						bind:open={reportOpen}
						onOpenChange={(o: boolean) => {
							if (o) ouvrirReport(contact?.followUp?.date, contact?.followUp?.time);
						}}
					>
						<PopoverTrigger>
							{#snippet child({ props })}
								<Button
									variant="outline"
									size="sm"
									{...props}
									class="order-3 h-10 gap-1.5 px-4 sm:order-none"
									title={suiviKind === 'rappel'
										? 'Reporter ou transformer le rappel'
										: 'Reporter ou transformer le rendez-vous'}
								>
									<CalendarClock class="size-4" strokeWidth={1.7} />
									{suiviKind === 'rappel' ? 'Rappel' : 'RDV'}
								</Button>
							{/snippet}
						</PopoverTrigger>
						<PopoverContent
							side="top"
							class="w-auto rounded-[24px] border border-line bg-card p-0 shadow-[var(--ombre-forte)]"
							align="end"
						>
							<div class="w-[min(22rem,95vw)] space-y-3 p-3">
								<div class="flex items-start gap-3 px-1 pt-0.5">
									<span
										class="grid size-9 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand"
									>
										<CalendarClock class="size-[18px]" strokeWidth={1.8} />
									</span>
									<div class="min-w-0 pt-0.5">
										<p class="text-[13px] leading-snug font-semibold text-foreground">
											{reportMode === 'rappel'
												? 'Transformer le rendez-vous en rappel'
												: reportMode === 'nouveau'
													? suiviKind === 'rappel'
														? 'Transformer le rappel en rendez-vous'
														: 'Nouveau rendez-vous'
													: 'Reporter ' + (suiviKind === 'rdv' ? 'le rendez-vous' : 'le rappel')}
										</p>
										<p class="mt-0.5 text-[11px] leading-snug text-muted-foreground">
											Choisissez une action et une nouvelle date.
										</p>
									</div>
								</div>
								{#if suiviKind === 'rdv' || suiviKind === 'rappel'}
									<div class="space-y-1.5 rounded-2xl bg-card2 p-2">
										<label
											class={[
												'flex cursor-pointer items-start gap-2.5 rounded-xl border px-2.5 py-2 transition-colors',
												reportMode === 'reporter'
													? 'border-brand/25 bg-card shadow-sm'
													: 'border-transparent hover:bg-glass-2'
											]}
										>
											<input
												type="radio"
												bind:group={reportMode}
												value="reporter"
												class="mt-0.5 size-4 shrink-0 accent-[var(--brand)]"
											/>
											<span class="min-w-0">
												<span class="block text-[12px] font-semibold text-foreground"
													>Reporter {suiviKind === 'rdv' ? "l'échéance" : 'le rappel'}</span
												>
												<span class="mt-0.5 block text-[10.5px] leading-snug text-muted-foreground"
													>Déplace l'échéance en cours.</span
												>
											</span>
										</label>
										<label
											class={[
												'flex cursor-pointer items-start gap-2.5 rounded-xl border px-2.5 py-2 transition-colors',
												reportMode === 'nouveau'
													? 'border-brand/25 bg-card shadow-sm'
													: 'border-transparent hover:bg-glass-2'
											]}
										>
											<input
												type="radio"
												bind:group={reportMode}
												value="nouveau"
												class="mt-0.5 size-4 shrink-0 accent-[var(--brand)]"
											/>
											<span class="min-w-0">
												<span class="block text-[12px] font-semibold text-foreground"
													>{suiviKind === 'rappel'
														? 'Transformer en rendez-vous'
														: 'Nouveau rendez-vous'}</span
												>
												<span class="mt-0.5 block text-[10.5px] leading-snug text-muted-foreground"
													>{suiviKind === 'rappel'
														? 'Le rappel redevient un rendez-vous, sans double comptage.'
														: "L'ancien reste dans l'historique et reste compté."}</span
												>
											</span>
										</label>
										{#if suiviKind === 'rdv'}
											<label
												class={[
													'flex cursor-pointer items-start gap-2.5 rounded-xl border px-2.5 py-2 transition-colors',
													reportMode === 'rappel'
														? 'border-brand/25 bg-card shadow-sm'
														: 'border-transparent hover:bg-glass-2'
												]}
											>
												<input
													type="radio"
													bind:group={reportMode}
													value="rappel"
													class="mt-0.5 size-4 shrink-0 accent-[var(--brand)]"
												/>
												<span class="min-w-0">
													<span class="block text-[12px] font-semibold text-foreground"
														>Transformer en rappel</span
													>
													<span
														class="mt-0.5 block text-[10.5px] leading-snug text-muted-foreground"
														>Le rendez-vous d'origine reste compté dans les statistiques.</span
													>
												</span>
											</label>
										{/if}
									</div>
								{/if}
								<Calendar
									locale="fr-FR"
									type="single"
									value={reportDate}
									isDateDisabled={(date) =>
										reportVersRdv && isSunday(date) && !keepsLegacySunday(date as CalendarDate)}
									onValueChange={(value: DateValue | undefined) => {
										if (value) reportDate = value as CalendarDate;
									}}
								/>
								{#if reportVersRdv}
									<div class="flex items-center justify-between gap-2 px-1">
										<span
											class="text-[9px] font-bold tracking-wider text-muted-foreground uppercase"
										>
											Heure
										</span>
										<Select type="single" bind:value={reportTime}>
											<SelectTrigger size="xs" class="w-24 border border-line bg-card2 shadow-none">
												<span data-slot="select-value">{reportTime}</span>
											</SelectTrigger>
											<SelectContent>
												{#each SUIVI_TIMES as time}
													<SelectItem value={time}>{time}</SelectItem>
												{/each}
											</SelectContent>
										</Select>
									</div>
								{/if}
								{#if echeanceAncienne && reportMode === 'reporter'}
									<p
										class="rounded-lg bg-amber-500/12 px-2 py-1.5 text-[10.5px] leading-snug text-amber-700 dark:text-amber-300"
									>
										Échéance de plus de 30 jours : elle reste dans l'historique et le report compte
										comme
										{suiviKind === 'rdv' ? 'un nouveau rendez-vous' : 'un nouveau rappel'}.
									</p>
								{/if}
								{#if reportError}
									<p class="px-1 text-[10.5px] text-destructive">{reportError}</p>
								{/if}
								<Button
									size="sm"
									class="w-full rounded-full"
									onclick={reporterSuivi}
									disabled={reportBusy || !reportDate}
								>
									{#if reportBusy}
										<LoaderCircle class="size-3.5 animate-spin" />
									{/if}
									{reportMode === 'rappel'
										? 'Transformer en rappel'
										: reportMode === 'nouveau'
											? suiviKind === 'rappel'
												? 'Transformer en rendez-vous'
												: 'Créer le rendez-vous'
											: 'Reporter'}
								</Button>
							</div>
						</PopoverContent>
					</Popover>
				{:else if estClient && canWrite}
					<!-- Plus d'échéance en place (RDV supprimé) : on peut en replanifier une. -->
					<Popover
						bind:open={planifierOpen}
						onOpenChange={(o: boolean) => {
							if (o) ouvrirPlanifier();
						}}
					>
						<PopoverTrigger>
							{#snippet child({ props })}
								<Button
									variant="outline"
									size="sm"
									{...props}
									class="order-3 h-10 gap-1.5 px-4 sm:order-none"
									title="Planifier un rendez-vous ou un rappel"
								>
									<CalendarPlus class="size-4" strokeWidth={1.7} />
									Planifier
								</Button>
							{/snippet}
						</PopoverTrigger>
						<PopoverContent
							side="top"
							class="w-auto rounded-2xl border border-line bg-card p-0 shadow-[var(--ombre-forte)]"
							align="end"
						>
							<div class="w-[16.5rem] space-y-2 p-2">
								<p class="px-1 text-[11px] font-semibold text-foreground">
									{planifierType === 'rappel' ? 'Planifier un rappel' : 'Planifier un rendez-vous'}
								</p>
								<div class="grid grid-cols-2 gap-1 rounded-full bg-card2 p-0.5">
									<button
										type="button"
										onclick={() => (planifierType = 'rdv')}
										class={[
											'flex h-8 items-center justify-center gap-1.5 rounded-full text-[11.5px] font-medium transition-all',
											planifierType === 'rdv'
												? 'bg-primary text-primary-foreground shadow-sm shadow-primary/25'
												: 'text-muted-foreground hover:bg-brand/10 hover:text-foreground'
										].join(' ')}
									>
										📅 Rendez-vous
									</button>
									<button
										type="button"
										onclick={() => (planifierType = 'rappel')}
										class={[
											'flex h-8 items-center justify-center gap-1.5 rounded-full text-[11.5px] font-medium transition-all',
											planifierType === 'rappel'
												? 'bg-primary text-primary-foreground shadow-sm shadow-primary/25'
												: 'text-muted-foreground hover:bg-brand/10 hover:text-foreground'
										].join(' ')}
									>
										🔔 Rappel
									</button>
								</div>
								<Calendar
									locale="fr-FR"
									type="single"
									value={planifierDate}
									isDateDisabled={(date) =>
										planifierType === 'rdv' &&
										isSunday(date) &&
										!keepsLegacySunday(date as CalendarDate)}
									onValueChange={(value: DateValue | undefined) => {
										if (value) planifierDate = value as CalendarDate;
									}}
								/>
								{#if planifierType === 'rdv'}
									<div class="flex items-center justify-between gap-2 px-1">
										<span
											class="text-[9px] font-bold tracking-wider text-muted-foreground uppercase"
										>
											Heure
										</span>
										<Select type="single" bind:value={planifierTime}>
											<SelectTrigger size="xs" class="w-24 border border-line bg-card2 shadow-none">
												<span data-slot="select-value">{planifierTime}</span>
											</SelectTrigger>
											<SelectContent>
												{#each SUIVI_TIMES as time}
													<SelectItem value={time}>{time}</SelectItem>
												{/each}
											</SelectContent>
										</Select>
									</div>
								{/if}
								{#if planifierError}
									<p class="px-1 text-[10.5px] text-destructive">{planifierError}</p>
								{/if}
								<Button
									size="sm"
									class="w-full rounded-full"
									onclick={creerSuivi}
									disabled={planifierBusy || !planifierDate}
								>
									{#if planifierBusy}
										<LoaderCircle class="size-3.5 animate-spin" />
									{/if}
									{planifierType === 'rappel' ? 'Créer le rappel' : 'Créer le rendez-vous'}
								</Button>
							</div>
						</PopoverContent>
					</Popover>
				{/if}

				{#if !estClient && canWrite}
					<Button
						variant={contact?.statut === 'traité' ? 'default' : 'outline'}
						size="sm"
						onclick={() => {
							if (contact?.statut === 'traité') handleMarkTreated(false);
							else handleMarkTreated(true);
						}}
						class="order-4 h-10 gap-1.5 px-4 sm:order-none"
						title={contact?.statut === 'traité'
							? 'Retirer le marquage traité'
							: 'Marquer ce contact comme traité'}
					>
						{#if contact?.statut === 'traité'}
							<Undo2 class="size-4" strokeWidth={1.7} />
						{:else}
							<CheckCircle2 class="size-4" strokeWidth={1.7} />
						{/if}
						Traité
					</Button>
				{/if}

				<Button
					variant="outline"
					size="sm"
					onclick={() => (mode = 'edit')}
					class="order-2 h-10 px-4 sm:order-none"
				>
					<Pencil class="size-4" strokeWidth={1.7} />
					Modifier
				</Button>
			{:else if mode === 'edit'}
				<Button
					variant="ghost"
					size="sm"
					class="h-10 px-4"
					onclick={() => (mode = 'view')}
					disabled={editBusy}
				>
					Annuler
				</Button>
				<div class="flex-1"></div>
				<Button size="sm" class="h-10 px-5" onclick={handleSave} disabled={editBusy}>
					{#if editBusy}
						<LoaderCircle class="size-4 animate-spin" />
					{/if}
					Enregistrer
				</Button>
			{/if}
		</DialogFooter>
	</DialogContent>

	<SaleDialog
		bind:open={saleOpen}
		contactId={contact?._id}
		commercialName={contact?.followUp?.commercial ?? undefined}
		contactCreatedById={contact?.createdBy ?? undefined}
		contactCreatedByName={contact?.createdByName ?? undefined}
	/>

	<SaleDialog
		bind:open={saleEditOpen}
		contactId={contact?._id}
		venteId={editingVente?._id}
		initialVente={editingVente}
	/>

	<ErreurVenteDialog bind:open={erreurOpen} vente={erreurVente} />

	<!-- Confirmation de suppression du contact / client -->
	<Dialog bind:open={deleteOpen}>
		<DialogContent
			class="max-w-sm rounded-[22px] border border-line bg-card p-5 shadow-[var(--ombre-forte)]"
		>
			<DialogHeader>
				<DialogTitle class="flex items-center gap-2.5 text-[14.5px] font-semibold">
					<span
						class="grid size-9 shrink-0 place-items-center rounded-xl bg-destructive/10 text-destructive"
					>
						<Trash2 class="size-4" strokeWidth={1.8} />
					</span>
					Supprimer {estClient ? 'le client' : 'le contact'}
				</DialogTitle>
			</DialogHeader>

			<p class="text-[13px] leading-relaxed text-muted-foreground">
				Supprimer <strong class="text-foreground">{contact?.name}</strong> ?
				{#if estClient}
					La fiche client sera archivée : elle disparaît des listes et des statistiques. Ses ventes
					restent rattachées et un manager pourra la restaurer.
				{:else}
					Le RDV / rappel lié sera supprimé.
				{/if}
				Cette action est irréversible.
			</p>

			{#if deleteError}
				<p class="text-[12px] text-destructive">{deleteError}</p>
			{/if}

			<DialogFooter class="gap-2">
				<Button
					variant="ghost"
					size="sm"
					class="h-10 px-4"
					onclick={() => (deleteOpen = false)}
					disabled={deleteBusy}
				>
					Annuler
				</Button>
				<Button
					variant="destructive"
					size="sm"
					class="h-10 px-4"
					onclick={handleDeleteContact}
					disabled={deleteBusy}
				>
					{#if deleteBusy}
						<LoaderCircle class="size-4 animate-spin" />
					{/if}
					Supprimer définitivement
				</Button>
			</DialogFooter>
		</DialogContent>
	</Dialog>

	<!-- Suppression du seul rendez-vous : la fiche client et ses ventes restent intactes. -->
	<Dialog bind:open={deleteSuiviOpen}>
		<DialogContent
			class="max-w-sm rounded-[22px] border border-line bg-card p-5 shadow-[var(--ombre-forte)]"
		>
			<DialogHeader>
				<DialogTitle class="flex items-center gap-2.5 text-[14.5px] font-semibold">
					<span
						class="grid size-9 shrink-0 place-items-center rounded-xl bg-destructive/10 text-destructive"
					>
						<CalendarX class="size-4" strokeWidth={1.8} />
					</span>
					Supprimer le rendez-vous
				</DialogTitle>
			</DialogHeader>

			<p class="text-[13px] leading-relaxed text-muted-foreground">
				Retirer le rendez-vous de <strong class="text-foreground">{contact?.name}</strong> ? Il disparaît
				de l'agenda et de la fiche. La fiche client, ses ventes et son historique sont conservés.
			</p>

			{#if deleteSuiviError}
				<p class="text-[12px] text-destructive">{deleteSuiviError}</p>
			{/if}

			<DialogFooter class="gap-2">
				<Button
					variant="ghost"
					size="sm"
					class="h-10 px-4"
					onclick={() => (deleteSuiviOpen = false)}
					disabled={deleteSuiviBusy}
				>
					Annuler
				</Button>
				<Button
					variant="destructive"
					size="sm"
					class="h-10 px-4"
					onclick={handleDeleteSuivi}
					disabled={deleteSuiviBusy}
				>
					{#if deleteSuiviBusy}
						<LoaderCircle class="size-4 animate-spin" />
					{/if}
					Supprimer le rendez-vous
				</Button>
			</DialogFooter>
		</DialogContent>
	</Dialog>

	<!-- Motif de non-vente (RDV passé en déballé) -->
	<Dialog bind:open={nonVenteOpen}>
		<DialogContent
			class="max-w-sm rounded-[22px] border border-line bg-card p-5 shadow-[var(--ombre-forte)]"
		>
			<DialogHeader>
				<DialogTitle class="flex items-center gap-2.5 text-[14.5px] font-semibold">
					<span
						class="grid size-9 shrink-0 place-items-center rounded-xl bg-violet-500/12 text-violet-600 dark:text-violet-400"
					>
						<Package class="size-4" strokeWidth={1.8} />
					</span>
					Raison de la non-vente
				</DialogTitle>
			</DialogHeader>

			<div class="space-y-1.5">
				<Label for="nonVenteCode" class={CONTACT_LABEL_CLASS}>Motif principal</Label>
				<Select type="single" bind:value={nonVenteCode}>
					<SelectTrigger id="nonVenteCode" class={CONTACT_FIELD_CLASS}>
						<span data-slot="select-value" class={nonVenteCode ? '' : 'text-ink-mute'}>
							{nonVenteCode ? reasonLabel(NON_VENTE_REASONS, nonVenteCode) : 'Choisir un motif…'}
						</span>
					</SelectTrigger>
					<SelectContent>
						{#each NON_VENTE_REASONS as r (r.key)}
							<SelectItem value={r.key}>{r.label}</SelectItem>
						{/each}
					</SelectContent>
				</Select>
			</div>

			<DialogFooter class="gap-2">
				<Button variant="ghost" size="sm" class="h-10 px-4" onclick={() => (nonVenteOpen = false)}>
					Annuler
				</Button>
				<Button
					size="sm"
					class="h-10 px-5"
					onclick={confirmNonVente}
					disabled={quickBusy || !nonVenteCode}
				>
					{#if quickBusy}
						<LoaderCircle class="size-4 animate-spin" />
					{/if}
					Valider
				</Button>
			</DialogFooter>
		</DialogContent>
	</Dialog>

	<!-- Motif d'annulation (RDV passé en annulé) -->
	<Dialog bind:open={annulationOpen}>
		<DialogContent
			class="max-w-sm rounded-[22px] border border-line bg-card p-5 shadow-[var(--ombre-forte)]"
		>
			<DialogHeader>
				<DialogTitle class="flex items-center gap-2.5 text-[14.5px] font-semibold">
					<span
						class="grid size-9 shrink-0 place-items-center rounded-xl bg-destructive/10 text-destructive"
					>
						<X class="size-4" strokeWidth={2} />
					</span>
					Raison d'annulation
				</DialogTitle>
			</DialogHeader>

			<div class="space-y-1.5">
				<Label for="annulationCode" class={CONTACT_LABEL_CLASS}>Motif principal</Label>
				<Select type="single" bind:value={annulationCode}>
					<SelectTrigger id="annulationCode" class={CONTACT_FIELD_CLASS}>
						<span data-slot="select-value" class={annulationCode ? '' : 'text-ink-mute'}>
							{annulationCode
								? reasonLabel(ANNULATION_REASONS, annulationCode)
								: 'Choisir un motif…'}
						</span>
					</SelectTrigger>
					<SelectContent>
						{#each ANNULATION_REASONS as r (r.key)}
							<SelectItem value={r.key}>{r.label}</SelectItem>
						{/each}
					</SelectContent>
				</Select>
			</div>

			<DialogFooter class="gap-2">
				<Button
					variant="ghost"
					size="sm"
					class="h-10 px-4"
					onclick={() => (annulationOpen = false)}
				>
					Annuler
				</Button>
				<Button
					size="sm"
					class="h-10 px-5"
					onclick={confirmAnnulation}
					disabled={quickBusy || !annulationCode}
				>
					{#if quickBusy}
						<LoaderCircle class="size-4 animate-spin" />
					{/if}
					Valider
				</Button>
			</DialogFooter>
		</DialogContent>
	</Dialog>

	<AgendaApercuDialog bind:open={editAgendaOpen} />

	{#if contact}
		{#if printModel === 'classique'}
			<ContactPrintSheetClassic {contact} answers={viewQualif} />
		{:else}
			<ContactPrintSheet {contact} answers={viewQualif} />
		{/if}
	{/if}
</Dialog>
