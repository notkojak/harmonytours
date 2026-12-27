<script lang="ts">
	import PageGlyph from '$lib/components/brand/PageGlyph.svelte';
	import { Card, CardContent, CardHeader, CardTitle } from '$lib/components/ui/card/index.js';

	// Page /books : la trame de prospection terrain Bravaux, avec les points de
	// qualification et les points de découverte en onglets séparés.

	type Block =
		| { kind: 'variants'; tag: 'GMS' | 'Porte-à-porte'; items: string[] }
		| {
				kind: 'lines';
				tag?: 'GMS' | 'Porte-à-porte';
				lines: { who: 'vendeur' | 'client' | 'note'; text: string }[];
		  }
		| {
				kind: 'pairs';
				title?: string;
				pairs: { react: string; reply: string; tag?: 'GMS' | 'Porte-à-porte' }[];
		  }
		| { kind: 'args'; items: { label: string; text: string }[] }
		| { kind: 'note'; text: string; tag?: 'GMS' | 'Porte-à-porte' };

	type Step = { code: string; name: string; goal: string; blocks: Block[] };

	const steps: Step[] = [
		{
			code: '00',
			name: 'Attitude, posture et espace',
			goal: 'Se placer et occuper l’espace sans oppresser la personne.',
			blocks: [
				{
					kind: 'variants',
					tag: 'GMS',
					items: [
						'Se tenir à 1 mètre de distance devant le stand. Ne jamais rester figé derrière la table.',
						'Prendre le volume de l’espace, se balader dans l’allée et rester en mouvement pour capter naturellement le regard.',
						'Faire des gestes de main ouverts et tendre le bras avec le flyer en allant vers les gens, pour prendre le dessus dans l’échange.'
					]
				},
				{
					kind: 'variants',
					tag: 'Porte-à-porte',
					items: [
						'À la porte : se placer à 1,50 m à 2 m. Jamais collé à la porte, pour ne pas oppresser l’habitant.',
						'Retour au portail, position de trois-quarts : se placer de profil vers la route, jamais complètement de dos, pour garder la porte dans le champ de vision tout en restant détaché.',
						'Retour au portail, occupation naturelle : regarder son téléphone ou simuler un appel.'
					]
				}
			]
		},
		{
			code: '01',
			name: 'Ambiance',
			goal: 'Briser la glace et créer le contact.',
			blocks: [
				{
					kind: 'variants',
					tag: 'GMS',
					items: [
						'« Vous inquiétez pas, je monte pas dans le caddie ! »',
						'« Vous allez tellement vite que vous allez vous faire flasher ! »',
						'« Vous avez tout acheté pour l’apéro, mais vous m’avez même pas encore invité ! »',
						'« Je vous vois tous les jours, mais vous vous arrêtez jamais ! »',
						'« Je suis sûr que vous mourez d’envie de prendre la documentation. »',
						'« Elles sont gratuites aujourd’hui, profitez-en ! »',
						'« Il y a même plus de place dans le caddie pour que je monte avec vous ! »'
					]
				},
				{
					kind: 'variants',
					tag: 'Porte-à-porte',
					items: [
						'A. « Il est super votre jardin ! Je recherche des idées parce que je viens d’acheter une maison. »',
						'B. « Je vois que vous avez mis du photovoltaïque, vous en êtes satisfait ? Ça fait combien de temps ? »',
						'C. « Elle est vraiment propre votre façade / toiture, vous l’avez fait refaire récemment ? »',
						'D. « C’est calme et agréable par ici, vous habitez dans le quartier depuis longtemps ? »'
					]
				},
				{
					kind: 'note',
					tag: 'Porte-à-porte',
					text: 'Le faux départ : amorcer un demi-tour et dire dès que la porte s’ouvre : « Ah bah j’allais partir ! »'
				}
			]
		},
		{
			code: '02',
			name: 'Présentation et prise de contact',
			goal: 'Se légitimer dans le quartier et enchaîner sur la question.',
			blocks: [
				{
					kind: 'variants',
					tag: 'GMS',
					items: [
						'A. « Bonjour monsieur, tenez une petite documentation, on sait jamais. »',
						'B. « Tenez monsieur, une petite documentation. »',
						'C. « On vous l’a pas donné ça en caisse ? Tenez. »',
						'D. « Bonjour, j’ai une question rapide pour vous. »',
						'E. « Bonjour, une petite question rapide ! »',
						'F. « Bonjour, vous connaissez Bravaux ? »'
					]
				},
				{
					kind: 'lines',
					tag: 'Porte-à-porte',
					lines: [
						{
							who: 'vendeur',
							text: 'Bonjour monsieur, vous allez peut-être pouvoir me renseigner : j’ai réalisé une installation sur la commune de [X] et je voulais savoir si vous avez bien reçu la documentation que j’ai fait parvenir pour l’occasion, qui a été distribuée il y a une dizaine de jours ? Car je n’ai eu aucun retour du prestataire sur la distribution.'
						},
						{ who: 'client', text: 'Non, je n’ai pas reçu, c’était quoi exactement ?' },
						{
							who: 'vendeur',
							text: 'C’était un catalogue d’informations avec un coupon-réponse et en général on a toujours des retours, mais là on n’a eu aucun retour. Donc on se demande si ça a bien été distribué : le patron nous a demandé d’aller vérifier sur place car ce n’est pas normal — le prestataire, on ne va pas le payer si ça n’a pas été distribué, et en attendant on doit se taper toute la rue pour vérifier !'
						},
						{
							who: 'vendeur',
							text: 'Bah écoutez, ce que je vais faire, c’est que je vais au moins vous laisser cette documentation en main propre. Et on posait une petite question…'
						}
					]
				},
				{
					kind: 'pairs',
					title: 'Cas fréquents et rebonds immédiats',
					pairs: [
						{
							react: 'Non, ça ne m’intéresse pas',
							reply: '« On pose juste une question rapide. »'
						},
						{
							react: 'J’ai déjà tout fait à la maison',
							reply:
								'« Tant mieux, c’est génial si vous avez déjà fait le nécessaire et que vous m’avez pas attendu. On pose justement une question par rapport à ça. »'
						},
						{
							react: 'Justement, je suis en plein dedans / j’y réfléchis',
							reply:
								'« Ah bah ça tombe super bien alors ! Justement, on pose une petite question par rapport à ça, vous êtes sur quel type de projet en ce moment ? »'
						},
						{
							react: 'Je suis locataire',
							reply:
								'« D’accord, merci de me le préciser ! Du coup ça concerne uniquement les propriétaires pour les travaux de la maison, mais si vous avez des proches propriétaires dans le coin, n’hésitez pas. Sinon je vous souhaite de bonnes courses ! [GMS] »',
							tag: 'GMS'
						}
					]
				}
			]
		},
		{
			code: '03',
			name: 'Découverte',
			goal: 'Faire parler le client de son projet, sans interrogatoire.',
			blocks: [
				{
					kind: 'lines',
					lines: [
						{
							who: 'vendeur',
							text: 'Ni aujourd’hui ni demain, évidemment. [blanc] Mais à l’avenir [blanc] si vous étiez amené à faire quelque chose de plus à la maison, vous commenceriez plutôt par quoi ?'
						},
						{
							who: 'vendeur',
							text: 'Bon, je me doute bien que vous ne vous êtes pas réveillé ce matin avec des projets, mais dans l’idée, si vous aviez une baguette magique, sans parler forcément de notion de prix, ce serait plutôt quoi ? Réduire les factures ou améliorer votre confort ? Plutôt menuiserie, plutôt énergies nouvelles ?'
						}
					]
				},
				{
					kind: 'variants',
					tag: 'Porte-à-porte',
					items: [
						'A. « Justement, on pose une petite question par rapport à ça. Bon, ça va pas forcément vous intéresser, mais on sait jamais. »',
						'B. « On pose une question par rapport à ça, ça va certainement pas vous intéresser, mais on sait jamais. »',
						'Puis : « Vous êtes chauffé comment à la maison ? »',
						'« On est spécialisé dans tout ce qui va être énergies nouvelles et réduction de facture. Donc par exemple la climatisation, c’est ce qui a été le plus en vogue cette année. »'
					]
				},
				{
					kind: 'args',
					items: [
						{
							label: 'Le photovoltaïque / l’électricité',
							text: '« D’accord, parce qu’actuellement vous êtes totalement à l’électrique, le but ce serait de passer à l’autoconsommation. Quand on fait du photovoltaïque, l’intérêt c’est de faire un transfert de charge, c’est-à-dire prendre ce que vous payez déjà chez votre fournisseur d’énergie et le transformer en mensualité qui vous finance votre projet, des fois même moins cher que ce que vous payez déjà actuellement en facture. »'
						},
						{
							label: 'La climatisation Air/Air',
							text: '« D’accord, vous êtes chauffé comment actuellement ? L’avantage d’une climatisation réversible Air/Air, c’est que vous gagnez un vrai confort été comme hiver tout en divisant votre consommation de chauffage par trois par rapport à des radiateurs électriques classiques. »'
						},
						{
							label: 'La pompe à chaleur Air/Eau',
							text: '« D’accord, vous êtes au fioul, au gaz ou vous avez déjà un circuit de radiateurs à eau ? L’intérêt de la pompe à chaleur Air/Eau, c’est qu’elle se raccorde directement sur votre installation existante sans gros œuvre, en puisant 70 % d’énergie gratuite dans l’air extérieur pour alléger fortement vos factures. »'
						},
						{
							label: 'Le ballon thermodynamique',
							text: '« D’accord, vous avez un ballon électrique classique qui a déjà quelques années ? Le ballon thermodynamique fonctionne comme une petite pompe à chaleur dédiée à l’eau chaude : il divise votre consommation électrique d’eau chaude par trois, c’est l’un des équipements les plus rapides à rentabiliser. »'
						},
						{
							label: 'Les menuiseries / volets / porte',
							text: '« D’accord, vous avez encore d’anciennes menuiseries ou c’est pour gagner en isolation et en sécurité ? Souvent, rien qu’en supprimant les déperditions sur les ouvertures, vous ressentez tout de suite la différence sur le confort thermique et phonique. En plus, on est fabricant-poseur et on a notre usine de fabrication en Normandie qui s’appelle Normabaie. Il n’y a pas les tarifs dans le catalogue car chaque maison est différente et qu’on fait exclusivement du sur-mesure, donc ce serait une encyclopédie ! »'
						},
						{
							label: 'L’isolation / la toiture / la façade',
							text: '« D’accord, vous avez remarqué un peu de mousse ou vous sentez que la chaleur s’échappe par le haut ? Quand on sait que 30 % des pertes passent par la toiture, traiter l’enveloppe permet de protéger la maison et de garder la chaleur à l’intérieur. »'
						}
					]
				},
				{
					kind: 'note',
					text: 'Glissez les 11 points de découverte au fil de la conversation, avant la prise d’adresse. Ils sont dans l’onglet Découverte.'
				}
			]
		},
		{
			code: '04',
			name: 'Prise d’adresse',
			goal: 'Créer un premier lien concret : l’adresse, pas encore le rendez-vous.',
			blocks: [
				{
					kind: 'variants',
					tag: 'GMS',
					items: [
						'Étape 05 — « À la rigueur, vu que vous allez faire vos courses et que vous êtes un peu pressé, ce que je vais faire, c’est que je vais vous envoyer un catalogue gratuit sur ce produit. Comme ça, ça vous permet de vous renseigner et vous penserez peut-être à moi le jour où vous avez envie de le faire. »',
						'Étape 06 — « Venez avec moi, je vais prendre vos coordonnées. »'
					]
				},
				{
					kind: 'variants',
					tag: 'Porte-à-porte',
					items: [
						'Étape 05 bis — « À la rigueur, ce que je vais faire, c’est que je vais vous envoyer un catalogue gratuit sur ce produit. Comme ça, ça vous permet de vous renseigner et vous penserez peut-être à moi le jour où vous avez envie de le faire. »'
					]
				},
				{
					kind: 'lines',
					lines: [{ who: 'vendeur', text: 'Alors, vous êtes monsieur… et vous habitez au…' }]
				}
			]
		},
		{
			code: '05',
			name: 'Notion de prix',
			goal: 'Ouvrir le sujet budget, sans le traiter directement.',
			blocks: [
				{
					kind: 'lines',
					lines: [
						{
							who: 'vendeur',
							text: 'Écoutez, je vous fais partir ça, comme ça, ça vous permet de regarder un peu. Par contre, je suppose que si vous êtes amené à faire le projet, ce qui va vous intéresser le plus, c’est la notion de prix et les aides ?'
						}
					]
				},
				{
					kind: 'variants',
					tag: 'Porte-à-porte',
					items: [
						'Étape 09 — « Je vous demande ça car dans nos catalogues, il y a pas les tarifs et chaque maison est différente, donc forcément ce serait une encyclopédie, quoi. Mais à la rigueur, ce que je vais faire, c’est que je vous fais partir le catalogue et quand je suis dans votre secteur, je vous laisserai une notion de prix de prise en main propre, comme ça, ça vous permet d’avoir vraiment toutes les informations sur le projet. »'
					]
				},
				{
					kind: 'variants',
					tag: 'GMS',
					items: [
						'Étape 09 — « Je vous demande ça car dans nos catalogues, il y a pas les tarifs et chaque maison est différente, donc forcément ce serait une encyclopédie, quoi. Mais à la rigueur, étant donné qu’on est dans la galerie toute la semaine et la semaine prochaine, ce que je vais faire, c’est que je viendrai vous laisser le catalogue et une notion de prix directement en main propre, comme ça, ça vous permet d’avoir vraiment toutes les informations sur le projet. »'
					]
				},
				{
					kind: 'pairs',
					title: 'Objections après l’étape 09',
					pairs: [
						{
							react:
								'Non mais moi déjà juste le catalogue ça m’intéresse, ça me suffit, il y a votre numéro',
							reply:
								'« Bon après vous n’êtes pas contre l’information, mon intérêt c’est pas forcément de vous dire de faire quoi que ce soit mais c’est déjà de vous donner tous les tenants et aboutissants sur le projet. J’ai bien compris que c’est pas pour tout de suite et comme ça, ça vous permet vraiment d’avoir une étude complète sur le projet. »'
						},
						{
							react: 'Je n’ai pas envie qu’on vienne me démarcher ou me forcer la main',
							reply:
								'« Justement, je comprends tout à fait, personne n’aime ça. L’idée n’est pas de vous vendre quoi que ce soit aujourd’hui, mais simplement de vous laisser un chiffrage précis et sans engagement pour que vous ayez toutes les cartes en main le jour où vous déciderez. »'
						},
						{
							react: 'Envoyez-moi juste une estimation par mail ou par SMS',
							reply:
								'« Le souci, c’est que sans voir la configuration de votre maison, je vous donnerais un chiffre au hasard qui ne voudrait rien dire. En passant voir sur place, je vous laisse une vraie notion de prix adaptée à chez vous et aux aides auxquelles vous avez droit. »'
						}
					]
				}
			]
		},
		{
			code: '06',
			name: 'Prise de rendez-vous',
			goal: 'Obtenir le rendez-vous, avec tous les décisionnaires.',
			blocks: [
				{
					kind: 'lines',
					lines: [
						{
							who: 'vendeur',
							text: 'Ce que je fais, c’est que j’ai été bien élevé, je vais prendre un numéro de téléphone comme ça je passerai pas à l’improviste. Je vous laisserai un petit message avant de venir.'
						},
						{
							who: 'vendeur',
							text: 'Vous, en général, vous êtes plutôt disponible fin de semaine ou début de semaine, plutôt début d’après-midi ou fin de journée ?'
						}
					]
				},
				{
					kind: 'variants',
					tag: 'Porte-à-porte',
					items: [
						'A. « Je vais essayer de revenir voir mon client en fin de semaine. Si je vous dis par exemple que je fais un crochet vers chez vous vendredi sur les coups de 17 heures. »'
					]
				},
				{
					kind: 'variants',
					tag: 'GMS',
					items: [
						'B. « Je vais être sur votre secteur en fin de semaine (ou en début de semaine, selon la réponse du client). Si je vous dis par exemple que je fais un crochet vers chez vous vendredi sur les coups de 17 heures. »'
					]
				},
				{
					kind: 'variants',
					tag: 'Porte-à-porte',
					items: [
						'Annonce de l’accompagnant — A. « Ce sera avec mon conjoint qui a plus d’expérience, car moi je viens de rentrer dans l’entreprise. »',
						'Annonce de l’accompagnant — B. « Je viendrai avec un technicien qui a plus d’expérience, ce sera mieux pour vous. »'
					]
				},
				{
					kind: 'lines',
					lines: [
						{
							who: 'vendeur',
							text: 'Après, vous vous doutez bien que ça prendra pas 10 minutes le temps de prendre les mesures. J’aime bien aussi présenter l’entreprise, c’est important de savoir qui est chez vous.'
						},
						{
							who: 'vendeur',
							text: 'Comptez quand même une heure, mais la bonne nouvelle, c’est que je coûte pas très cher. À la rigueur, un verre d’eau.'
						}
					]
				}
			]
		},
		{
			code: '07',
			name: 'Confirmation',
			goal: 'Sécuriser le rendez-vous en le reformulant.',
			blocks: [
				{
					kind: 'lines',
					lines: [
						{
							who: 'vendeur',
							text: 'Bah écoutez, on fait comme ça. Je vous renverrai un petit SMS de confirmation. On se dit vendredi à 17h avec le verre d’eau.'
						}
					]
				}
			]
		},
		{
			code: '08',
			name: 'Confortation',
			goal: 'Partir en laissant une impression chaleureuse.',
			blocks: [
				{
					kind: 'variants',
					tag: 'Porte-à-porte',
					items: [
						'A. « Quoi de prévu cet après-midi ? »',
						'B. « N’hésitez pas si vous connaissez du monde qui voudrait réaliser aussi une étude personnalisée. »'
					]
				}
			]
		}
	];

	const qualif = [
		{
			q: 'Le ou les prospects doivent être propriétaires.',
			detail:
				'Les locataires, usufruitiers, acheteurs sous compromis, personnes sous tutelle ou curatelle ne sont pas décisionnaires.'
		},
		{
			q: 'Le RV doit être positionné sous 48 heures maximum.',
			detail:
				'Avec le temps tout s’oublie. La concurrence peut passer entre-temps. Plus le délai est long, plus la motivation baisse.'
		},
		{
			q: 'Tous les décisionnaires doivent être présents.',
			detail:
				'Ex : couple présent, ou personnes âgées avec leurs enfants si nécessaire. Évite l’objection « je dois en parler à mon mari ».'
		},
		{
			q: 'Au moins 1h30 à vous accorder.',
			detail:
				'Une étude complète et personnalisée dure au minimum 1h30. Notre métier est d’apporter un ensemble de renseignements qui ne peut pas être fait en moins d’1 heure.'
		},
		{
			q: 'Un produit inscrit dans la gamme Bravaux.',
			detail:
				'Connaître par cœur la gamme de produits pour ne pas proposer un produit non commercialisé.'
		},
		{
			q: 'Si le RV est pris avec Madame, le confirmer le jour même avec Monsieur.',
			detail:
				'Si le RV est pris avec Mme sans que Mr soit au courant, vous pouvez être certain qu’il ne l’acceptera pas.'
		}
	];

	const decouverte = [
		{
			point: 'Nombre de personnes dans le foyer',
			objectif: 'Identifier tous les décisionnaires et évaluer le pouvoir d’achat.',
			formule:
				'« Vous êtes combien actuellement à la maison ? C’est important pour dimensionner nos équipements. » · « Vous avez encore les enfants à la maison ou vous êtes tous les deux avec votre conjoint(e) ? »'
		},
		{
			point: 'Ancienneté dans la maison',
			objectif: 'Crédit maison (~20 ans) et ciblage du parrainage.',
			formule:
				'« Ça fait longtemps que vous êtes installés ici ? » · « Vous êtes dans le quartier depuis combien d’années ? Vous devez bien connaître les voisins ! »'
		},
		{
			point: 'Attachement au logement',
			objectif: 'Écarter l’objection « je vais déménager / vendre ».',
			formule:
				'« Vous vous plaisez bien ici, c’est un coin tranquille pour se projeter sur la durée ? » · « C’est la maison de famille où vous comptez rester un bon moment ? »'
		},
		{
			point: 'Dernier gros investissement',
			objectif: 'Repérer le profil acheteur : comptant ou crédit.',
			formule:
				'« Vous avez déjà fait quelques améliorations récemment sur la maison (toiture, fenêtres, voiture…) ? » · « Vous avez déjà engagé de gros travaux depuis que vous êtes arrivés ? »'
		},
		{
			point: 'Métier / ancien métier',
			objectif: 'Évaluer le niveau de revenus pour cibler la proposition.',
			formule:
				'« Vous êtes dans quel secteur d’activité tous les deux, si ce n’est pas indiscret ? » · « Vous profitez de la retraite maintenant ou vous êtes encore en activité ? Vous faisiez quoi comme métier ? »'
		},
		{
			point: 'Situation fiscale (imposable ou non)',
			objectif: 'Apprécier la solidité financière et l’éligibilité aux aides.',
			formule:
				'« Comme certaines aides de l’État et crédits d’impôt dépendent du revenu fiscal, vous êtes plutôt dans la tranche imposable ou non imposable ? »'
		},
		{
			point: 'Mode de chauffage et coût',
			objectif: 'Calculer les économies d’énergie potentielles.',
			formule:
				'« Aujourd’hui vous tournez à quoi pour chauffer, tout électrique, gaz, fioul ? Ça vous revient à combien à peu près par mois ou à l’année ? Avez-vous déjà réalisé un bilan thermique ? »'
		},
		{
			point: 'Connaissance du produit / renseignements',
			objectif: 'Savoir s’ils ont vu la concurrence pour adapter le discours.',
			formule:
				'« Vous connaissez un peu le fonctionnement ou vous avez déjà commencé à regarder ce qui se fait sur le marché ? » · « Vous avez déjà eu l’occasion de faire faire une première estimation ailleurs ? »'
		},
		{
			point: 'Fourchette tarifaire de la concurrence',
			objectif: 'Uniquement si le client a répondu oui à la question 8.',
			formule:
				'« Sans indiscrétion, sur ce qu’on vous a présenté, ils vous ont annoncé quelle fourchette de prix pour un projet comme le vôtre ? »'
		},
		{
			point: 'Âge du foyer',
			objectif: 'Financement accordé jusqu’à 80 ans + 11 mois au terme.',
			formule:
				'« Vous êtes jeunes retraités ou vous avez encore quelques années devant vous avant la retraite ? » · « Vous êtes de quelle génération, sans indiscrétion ? »'
		},
		{
			point: 'Priorités et échéance du projet',
			objectif: 'Identifier ce qu’ils veulent changer et le degré de motivation.',
			formule:
				'« Si vous deviez prioriser une chose à changer en premier, ce serait quoi ? Et dans l’idéal, ce serait pour quand ? »'
		}
	];

	type Tab = 'trame' | 'qualification' | 'decouverte';
	type ModeTrame = 'GMS' | 'Porte-à-porte';
	let tab = $state<Tab>('trame');
	let modeTrame = $state<ModeTrame>('GMS');
	const etapesDuMode = $derived.by(() =>
		steps
			.map((step) => ({
				...step,
				blocks: step.blocks.filter(
					(block) => !('tag' in block) || block.tag === undefined || block.tag === modeTrame
				)
			}))
			.filter((step) => step.blocks.length > 0)
	);

	const tabs: { key: Tab; label: string; count: string }[] = [
		{ key: 'trame', label: 'Trame', count: '9 étapes' },
		{ key: 'qualification', label: 'Points de qualification', count: '6 critères' },
		{ key: 'decouverte', label: 'Points de découverte', count: '11 points' }
	];

	// Une couleur par canal, bien tranchée : GMS en violet, porte-à-porte en ambre.
	const canal = {
		GMS: {
			carte: 'border border-violet-500/20 bg-violet-500/[0.04]',
			chip: 'bg-violet-600 text-white'
		},
		'Porte-à-porte': {
			carte: 'border border-amber-500/20 bg-amber-500/[0.04]',
			chip: 'bg-amber-600 text-white'
		}
	};
	let etapeVue = $state('A');
	function allerEtape(code: string) {
		etapeVue = code;
		document
			.getElementById(`etape-${code}`)
			?.scrollIntoView({ behavior: 'smooth', block: 'start' });
	}
</script>

<div class="mx-auto max-w-6xl">
	<Card class="gap-0 rounded-[22px] border border-line/70 bg-card py-0 shadow-none">
		<CardHeader class="flex flex-wrap items-start justify-between gap-3 px-5 pt-5 pb-0">
			<div class="min-w-0">
				<CardTitle class="flex items-center gap-2.5 text-[15px] font-semibold">
					<PageGlyph href="/books" />
					Trame de prospection
				</CardTitle>
				<p class="mt-1 pl-6 text-[12px] font-medium text-muted-foreground">
					Guide terrain Bravaux · porte-à-porte et galerie marchande
				</p>
			</div>
		</CardHeader>

		<CardContent class="px-5 pt-4 pb-5">
			<!-- Les références de qualification et la trame terrain. -->
			<div
				class="flex max-w-full flex-wrap items-center gap-1 rounded-[12px] border border-line/70 bg-card2 p-1"
			>
				{#each tabs as t (t.key)}
					<button
						type="button"
						onclick={() => (tab = t.key)}
						class={[
							'qg-tab-btn flex items-center gap-2 px-3.5 py-2 text-[12px] transition-colors',
							tab === t.key
								? 'qg-tab-active'
								: 'text-muted-foreground hover:bg-card hover:text-foreground'
						].join(' ')}
					>
						{t.label}
						<span
							class={[
								'rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums',
								tab === t.key ? 'bg-white/20 text-white' : 'bg-card text-muted-foreground'
							].join(' ')}
						>
							{t.count}
						</span>
					</button>
				{/each}
			</div>

			{#if tab === 'trame'}
				<div
					class="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-line/70 bg-card2/60 p-3.5"
				>
					<div>
						<p class="text-[12px] font-semibold text-foreground">Mode de prospection</p>
						<p class="mt-0.5 text-[11px] text-muted-foreground">
							Affiche les étapes du canal et les éléments communs.
						</p>
					</div>
					<div
						class="inline-flex items-center gap-1 rounded-[10px] border border-line/70 bg-card p-1"
						role="group"
						aria-label="Mode de prospection"
					>
						{#each ['GMS', 'Porte-à-porte'] as mode (mode)}
							<button
								type="button"
								aria-pressed={modeTrame === mode}
								onclick={() => (modeTrame = mode as ModeTrame)}
								class={[
									'qg-tab-btn px-3 py-1.5 text-[11.5px] font-bold transition-colors',
									modeTrame === mode
										? mode === 'GMS'
											? 'books-mode-gms'
											: 'books-mode-pap'
										: 'text-muted-foreground hover:bg-card2 hover:text-foreground'
								].join(' ')}
							>
								{mode}
							</button>
						{/each}
					</div>
				</div>
				<p
					class="mt-3 rounded-[12px] border border-line/70 bg-card2/60 px-3.5 py-2.5 text-[12px] leading-relaxed text-muted-foreground"
				>
					A / B / C = formulations au choix. {modeTrame === 'GMS'
						? 'GMS = galerie marchande.'
						: 'Porte-à-porte = au domicile.'} Les blancs marquent une pause.
				</p>

				<div class="mt-4 overflow-x-auto pb-1">
					<ol class="flex min-w-max items-center gap-1.5" aria-label="Étapes de la trame">
						{#each etapesDuMode as step, index (step.code)}
							<li class="flex items-center gap-1.5">
								<button
									type="button"
									onclick={() => allerEtape(step.code)}
									class={[
										'flex items-center gap-2 rounded-[10px] border px-2.5 py-1.5 text-[11px] font-bold transition-colors',
										etapeVue === step.code
											? 'books-step-active'
											: 'border-line/70 bg-card2/60 text-muted-foreground hover:bg-card hover:text-foreground'
									].join(' ')}
									title={step.name}
								>
									<span
										class={[
											'grid size-5 place-items-center rounded-[7px] text-[9.5px] font-extrabold',
											etapeVue === step.code ? 'bg-[#2563eb] text-white' : 'bg-card text-foreground'
										].join(' ')}>{step.code}</span
									>
									<span class="max-w-[9rem] truncate">{step.name}</span>
								</button>
								{#if index < etapesDuMode.length - 1}
									<span class="h-px w-4 bg-line-strong/70" aria-hidden="true"></span>
								{/if}
							</li>
						{/each}
					</ol>
				</div>

				<div class="mt-4 space-y-3.5">
					{#each etapesDuMode as step (step.code)}
						<section
							id={`etape-${step.code}`}
							class={[
								'scroll-mt-24 rounded-[18px] border bg-card p-4 transition-colors sm:p-5',
								etapeVue === step.code ? 'border-foreground/25' : 'border-line/70'
							].join(' ')}
						>
							<header class="flex items-start gap-3">
								<span
									class="grid size-10 shrink-0 place-items-center rounded-[12px] border border-line/70 bg-card2 text-[13px] font-extrabold text-foreground tabular-nums"
								>
									{step.code}
								</span>
								<div class="min-w-0">
									<h2
										class="text-[15.5px] leading-tight font-bold tracking-[-0.01em] text-foreground"
									>
										{step.name}
									</h2>
									<p class="mt-0.5 text-[12px] leading-snug text-muted-foreground italic">
										{step.goal}
									</p>
								</div>
							</header>

							<div class="mt-3.5 space-y-3">
								{#each step.blocks as block}
									{#if block.kind === 'variants'}
										<div
											class={['rounded-xl bg-card p-3.5 dark:bg-card', canal[block.tag].carte].join(
												' '
											)}
										>
											<span
												class={[
													'inline-flex rounded-full px-2 py-0.5 text-[9.5px] font-bold tracking-[0.08em] uppercase',
													canal[block.tag].chip
												].join(' ')}
											>
												{block.tag}
											</span>
											<ul class="mt-2.5 space-y-2">
												{#each block.items as item}
													<li class="flex items-start gap-2.5">
														<span class="mt-[7px] size-1.5 shrink-0 rounded-full bg-line-strong"
														></span>
														<p class="text-[13px] leading-relaxed text-foreground">{item}</p>
													</li>
												{/each}
											</ul>
										</div>
									{:else if block.kind === 'lines'}
										<div class="space-y-2 rounded-[13px] border border-line/60 bg-card2/50 p-3.5">
											{#each block.lines as line}
												<div class="flex items-start gap-2.5">
													<span
														class={[
															'mt-0.5 w-16 shrink-0 rounded-full px-1.5 py-0.5 text-center text-[9.5px] font-bold tracking-[0.06em] uppercase',
															line.who === 'vendeur'
																? 'bg-foreground text-background'
																: line.who === 'client'
																	? 'bg-card2 text-muted-foreground'
																	: 'bg-brand/10 text-brand'
														].join(' ')}
													>
														{line.who === 'vendeur'
															? 'Vous'
															: line.who === 'client'
																? 'Client'
																: 'Note'}
													</span>
													<p
														class={[
															'text-[13px] leading-relaxed',
															line.who === 'note' ? 'text-muted-foreground' : 'text-foreground'
														].join(' ')}
													>
														{line.who === 'note' ? line.text : `« ${line.text} »`}
													</p>
												</div>
											{/each}
										</div>
									{:else if block.kind === 'pairs'}
										<div class="rounded-[13px] border border-line/60 bg-card2/50 p-3.5">
											{#if block.title}
												<p class="text-[12.5px] font-semibold text-foreground">{block.title}</p>
											{/if}
											<div class="mt-2 space-y-2.5">
												{#each block.pairs.filter((pair) => !pair.tag || pair.tag === modeTrame) as pair}
													<div class="rounded-[10px] border border-line/50 bg-card p-2.5">
														<p class="text-[12.5px] font-semibold text-foreground">
															« {pair.react} »
														</p>
														<p class="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">
															→ {pair.reply}
														</p>
													</div>
												{/each}
											</div>
										</div>
									{:else if block.kind === 'args'}
										<div class="rounded-[13px] border border-line/60 bg-card2/50 p-3.5">
											<div class="space-y-3">
												{#each block.items as item}
													<div>
														<p class="text-[12.5px] font-bold text-foreground">{item.label}</p>
														<p class="mt-0.5 text-[13px] leading-relaxed text-muted-foreground">
															{item.text}
														</p>
													</div>
												{/each}
											</div>
										</div>
									{:else}
										<p
											class="rounded-[12px] border border-line/70 bg-card2/60 px-3.5 py-3 text-[12px] leading-relaxed font-medium text-muted-foreground"
										>
											{block.text}
										</p>
									{/if}
								{/each}
							</div>
						</section>
					{/each}
				</div>
			{:else if tab === 'qualification'}
				<div class="mt-4 space-y-3">
					<p
						class="rounded-[13px] border border-line/70 bg-card2/60 px-3.5 py-3 text-[12.5px] leading-relaxed text-muted-foreground"
					>
						Optimiser son temps est une des clés de la réussite. Mieux vaut qualifier un rendez-vous
						que perdre une soirée. Les 6 critères sont obligatoires : s’il en manque un seul, il est
						inutile de se déplacer.
					</p>
					{#each qualif as critere, i}
						<div class="rounded-[16px] border border-line/70 bg-card2/50 p-4">
							<div class="flex items-start gap-3">
								<span
									class="grid size-7 shrink-0 place-items-center rounded-[9px] border border-line/70 bg-card text-[11.5px] font-extrabold text-foreground"
								>
									{i + 1}
								</span>
								<div class="min-w-0">
									<p class="text-[13.5px] font-semibold text-foreground">{critere.q}</p>
									<p class="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">
										{critere.detail}
									</p>
								</div>
							</div>
						</div>
					{/each}
				</div>
			{:else}
				<div class="mt-4 space-y-3">
					<p
						class="rounded-[13px] border border-line/70 bg-card2/60 px-3.5 py-3 text-[12.5px] leading-relaxed text-muted-foreground"
					>
						Objectif : glisser ces questions au fil de l’échange, sans effet interrogatoire, pour
						qualifier le projet et le foyer. À poser avant la prise d’adresse.
					</p>
					{#each decouverte as point, i}
						<div class="rounded-[16px] border border-line/70 bg-card2/50 p-4">
							<div class="flex items-start gap-3">
								<span
									class="grid size-7 shrink-0 place-items-center rounded-[9px] border border-line/70 bg-card text-[11.5px] font-extrabold text-foreground tabular-nums"
								>
									{i + 1}
								</span>
								<div class="min-w-0">
									<p class="text-[13.5px] font-semibold text-foreground">{point.point}</p>
									<p class="mt-0.5 text-[11.5px] font-bold text-foreground">{point.objectif}</p>
									<p class="mt-1.5 text-[12.5px] leading-relaxed text-muted-foreground">
										{point.formule}
									</p>
								</div>
							</div>
						</div>
					{/each}
				</div>
			{/if}
		</CardContent>
	</Card>
</div>
