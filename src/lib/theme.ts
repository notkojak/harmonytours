export type Theme = 'dark' | 'light';

// L'identité « Flat Noir » (#0D0D0F + bleu doux) est le thème par défaut ; le
// mode clair neutre reste disponible via le bouton de la barre du haut.
export const DEFAULT_THEME: Theme = 'dark';

export function getTheme(): Theme {
	if (typeof document === 'undefined') return DEFAULT_THEME;
	return document.documentElement.classList.contains('dark') ? 'dark' : DEFAULT_THEME;
}

export function setTheme(theme: Theme) {
	const root = document.documentElement;
	root.classList.toggle('dark', theme === 'dark');
	root.classList.toggle('light', theme === 'light');
	try {
		localStorage.setItem('theme', theme);
	} catch {
		// stockage indisponible (navigation privée) : on ignore
	}
}
