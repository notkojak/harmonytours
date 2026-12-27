<script lang="ts">
	// Le pin de porte de BeastDoor, repris de l'appli mobile : un écusson
	// hexagonal légèrement incliné, de la couleur du statut, un médaillon blanc
	// en relief et l'icône vectorielle colorée du statut au centre. Le dessin,
	// ses teintes, son contour et ses glyphes vivent dans `$lib/door-pin`.
	import {
		normalizePinStatus,
		PIN_CONTOUR,
		pinIconColor,
		pinIconPath,
		pinPalette
	} from '$lib/door-pin.js';

	type Props = {
		/** Statut BeastDoor (refus, refus_question, rdv, contact, etude…). */
		status?: string | null;
		/** Côté du pin en pixels. */
		size?: number;
		class?: string;
	};

	let { status = null, size = 28, class: className = '' }: Props = $props();

	const key = $derived(normalizePinStatus(status));
	const palette = $derived(pinPalette(status));
	const iconPath = $derived(pinIconPath(status));
	const iconColor = $derived(pinIconColor(status));
	// L'identifiant du dégradé est stable (même statut = mêmes teintes) : pas de
	// décalage entre le rendu serveur et l'hydratation.
	const gid = $derived(`pin-${key}`);
</script>

<svg
	class={['block shrink-0', className].join(' ')}
	width={size}
	height={size}
	viewBox="0 0 44 44"
	role="img"
	aria-hidden="true"
	focusable="false"
	style="filter: drop-shadow(0 2px 3px rgba(17, 26, 44, 0.18))"
>
	<defs>
		<linearGradient id="{gid}-corps" x1="0" y1="0" x2="1" y2="1">
			<stop offset="0%" stop-color={palette.haut} />
			<stop offset="100%" stop-color={palette.corps} />
		</linearGradient>
		<linearGradient id="{gid}-bord" x1="0" y1="0" x2="0" y2="1">
			<stop offset="0%" stop-color={palette.bordHaut} />
			<stop offset="100%" stop-color={palette.bordBas} />
		</linearGradient>
	</defs>

	<g transform="rotate(-4.3 22 22)">
		<!-- Corps du badge, puis son contour plus dense. -->
		<path d={PIN_CONTOUR} fill="url(#{gid}-corps)" />
		<path
			d={PIN_CONTOUR}
			fill="none"
			stroke="url(#{gid}-bord)"
			stroke-width="1.4"
			stroke-linejoin="round"
		/>
		<!-- Reflet du haut, pour le bombé. -->
		<ellipse cx="22" cy="9" rx="12" ry="6" fill="#ffffff" opacity="0.22" />
		<!-- Médaillon blanc en relief. -->
		<circle cx="22" cy="21.56" r="9.02" fill="#ffffff" />
		<circle cx="22" cy="21.56" r="8.8" fill="none" stroke="#e3e6ec" stroke-width="0.5" />
		<!-- Icône vectorielle colorée du statut, centrée dans le médaillon. -->
		<path d={iconPath} transform="translate(13.6 13.16) scale(0.7)" fill={iconColor} />
	</g>
</svg>
