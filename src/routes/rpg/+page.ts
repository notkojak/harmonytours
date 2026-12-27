import { redirect } from '@sveltejs/kit';

// L'ancien QG gamifié est remplacé par le nouveau QG carrière & avantages.
export const load = () => {
	throw redirect(307, '/qg');
};
