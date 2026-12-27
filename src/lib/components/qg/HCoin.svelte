<script lang="ts">
	let { size = 16, class: className = '' }: { size?: number; class?: string } = $props();
</script>

<span
	class={['hcoin', className].join(' ')}
	style={`width:${size}px;height:${size}px;`}
	aria-hidden="true"
>
	<svg viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg">
		<defs>
			<linearGradient id="hcoinRim" x1="0" y1="0" x2="1" y2="1">
				<stop offset="0" stop-color="#FFF9D4" />
				<stop offset="0.28" stop-color="#FFE066" />
				<stop offset="0.62" stop-color="#FFC21A" />
				<stop offset="1" stop-color="#C98600" />
			</linearGradient>
			<radialGradient id="hcoinFace" cx="0.34" cy="0.28" r="0.9">
				<stop offset="0" stop-color="#FFF8C7" />
				<stop offset="0.42" stop-color="#FFE167" />
				<stop offset="0.78" stop-color="#FFC51F" />
				<stop offset="1" stop-color="#E59B00" />
			</radialGradient>
			<linearGradient id="hcoinH" x1="0" y1="0" x2="0" y2="1">
				<stop offset="0" stop-color="#FFF4A8" />
				<stop offset="0.48" stop-color="#FFD23F" />
				<stop offset="1" stop-color="#C78200" />
			</linearGradient>
		</defs>
		<!-- tranche extérieure -->
		<circle cx="24" cy="24" r="21.6" fill="url(#hcoinRim)" stroke="#A66A00" stroke-width="1.3" />
		<!-- stries de tranche -->
		<circle
			cx="24"
			cy="24"
			r="20.1"
			fill="none"
			stroke="#FFF6BF"
			stroke-width="1.1"
			stroke-dasharray="1.3 2.1"
			opacity="0.72"
		/>
		<circle
			cx="24"
			cy="24"
			r="19.1"
			fill="none"
			stroke="#9E6500"
			stroke-width="0.8"
			opacity="0.55"
		/>
		<!-- face intérieure -->
		<circle cx="24" cy="24" r="17.4" fill="url(#hcoinFace)" stroke="#C78600" stroke-width="0.9" />
		<!-- liseré de lumière en haut à gauche -->
		<path
			d="M10.4 17.7A14.3 14.3 0 0 1 29.8 10.7"
			fill="none"
			stroke="#FFFDF0"
			stroke-width="1.5"
			stroke-linecap="round"
			opacity="0.72"
		/>
		<path
			d="M37.6 30.4A14.2 14.2 0 0 1 22.8 37.7"
			fill="none"
			stroke="#B97900"
			stroke-width="1.4"
			stroke-linecap="round"
			opacity="0.45"
		/>
		<!-- H gravé en relief -->
		<path
			d="M16 14.5v19M32 14.5v19M16 24h16"
			fill="none"
			stroke="#A56A00"
			stroke-width="5.2"
			stroke-linecap="round"
			stroke-linejoin="round"
			opacity="0.78"
			transform="translate(0 0.9)"
		/>
		<path
			d="M16 14.5v19M32 14.5v19M16 24h16"
			fill="none"
			stroke="url(#hcoinH)"
			stroke-width="4.5"
			stroke-linecap="round"
			stroke-linejoin="round"
		/>
		<path
			d="M15.1 15v17.5M31.1 15v17.5M16 23.1h15"
			fill="none"
			stroke="#FFFBE0"
			stroke-width="0.9"
			stroke-linecap="round"
			opacity="0.62"
		/>
		<!-- reflet -->
		<ellipse
			cx="17.4"
			cy="14.2"
			rx="4.4"
			ry="2.2"
			fill="#FFFFFF"
			opacity="0.28"
			transform="rotate(-28 17.4 14.2)"
		/>
	</svg>
</span>

<style>
	.hcoin {
		display: inline-grid;
		place-items: center;
		flex-shrink: 0;
		filter: drop-shadow(0 1px 1.5px rgba(120, 70, 0, 0.38));
	}
	.hcoin svg {
		display: block;
		width: 100%;
		height: 100%;
	}
</style>
