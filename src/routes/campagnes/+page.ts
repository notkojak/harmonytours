import { redirect } from '@sveltejs/kit';

// Les campagnes sont désormais intégrées à la carte Territoire.
export const load = () => {
	throw redirect(307, '/zones');
};
