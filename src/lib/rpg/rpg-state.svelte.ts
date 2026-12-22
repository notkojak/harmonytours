// État RPG persistant côté navigateur (localStorage, par utilisateur).
// Les récompenses sont conservées : XP bonus, pièces, coffres, objets, titres,
// compétences et historique d’exploits. Aucune donnée métier n’est modifiée.
import {
	type ChestId,
	type ChestReward,
	type LootItem,
	type RpgQuestDef,
	type TalentBranch,
	levelChest,
	lootById,
	rollLoot
} from './engine';

export type RpgHistoryEntry = {
	id: string;
	ts: number;
	emoji: string;
	title: string;
	detail: string;
};

export type RpgStateData = {
	version: 1;
	bonusXp: number;
	gold: number;
	chests: Record<ChestId, number>;
	inventory: string[];
	claimed: string[];
	opened: string[];
	talents: string[];
	avatar: string | null;
	title: string | null;
	frame: string | null;
	theme: string | null;
	history: RpgHistoryEntry[];
};

function defaultState(): RpgStateData {
	return {
		version: 1,
		bonusXp: 0,
		gold: 0,
		// Coffre de bienvenue : une première ouverture pour découvrir le butin.
		chests: { bronze: 1, silver: 0, gold: 0, epic: 0, legendary: 0 },
		inventory: [],
		claimed: [],
		opened: [],
		talents: [],
		avatar: null,
		title: null,
		frame: null,
		theme: null,
		history: []
	};
}

function uid(): string {
	try {
		return crypto.randomUUID();
	} catch {
		return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
	}
}

export class RpgStore {
	state = $state<RpgStateData>(defaultState());
	userId = $state<string | null>(null);
	loaded = $state(false);
	private storageKey = 'harmonyweb_rpg_v1_guest';

	load(userId: string | null | undefined) {
		if (!userId) return;
		if (this.userId === userId && this.loaded) return;
		this.userId = userId;
		this.storageKey = `harmonyweb_rpg_v1_${userId}`;
		const base = defaultState();
		if (typeof localStorage !== 'undefined') {
			try {
				const raw = localStorage.getItem(this.storageKey);
				if (raw) {
					const parsed = JSON.parse(raw) as Partial<RpgStateData>;
					this.state = {
						...base,
						...parsed,
						chests: { ...base.chests, ...(parsed.chests ?? {}) },
						inventory: Array.isArray(parsed.inventory) ? parsed.inventory : [],
						claimed: Array.isArray(parsed.claimed) ? parsed.claimed : [],
						opened: Array.isArray(parsed.opened) ? parsed.opened : [],
						talents: Array.isArray(parsed.talents) ? parsed.talents : [],
						history: Array.isArray(parsed.history) ? parsed.history : []
					};
				}
			} catch {
				this.state = base;
			}
		}
		this.loaded = true;
	}

	persist() {
		if (typeof localStorage === 'undefined') return;
		try {
			localStorage.setItem(this.storageKey, JSON.stringify(this.state));
		} catch {
			// stockage indisponible : l’état reste en mémoire pour la session.
		}
	}

	private log(emoji: string, title: string, detail: string) {
		this.state.history = [
			{ id: uid(), ts: Date.now(), emoji, title, detail },
			...this.state.history
		].slice(0, 80);
	}

	private addItem(itemId: string): boolean {
		if (this.state.inventory.includes(itemId)) return false;
		this.state.inventory = [...this.state.inventory, itemId];
		return true;
	}

	claimQuest(
		quest: RpgQuestDef,
		levelBefore: number,
		levelAfter: number
	): { ok: boolean; levelUp: boolean; chests: ChestId[] } {
		if (this.state.claimed.includes(quest.id)) {
			return { ok: false, levelUp: false, chests: [] };
		}
		this.state.claimed = [...this.state.claimed, quest.id];
		this.state.bonusXp += quest.xp;
		this.state.gold += quest.gold;
		if (quest.chest) {
			this.state.chests[quest.chest] = (this.state.chests[quest.chest] ?? 0) + 1;
		}
		this.log(
			quest.emoji,
			`Quête récupérée : ${quest.name}`,
			`+${quest.xp} XP · +${quest.gold} pièces`
		);
		const chests: ChestId[] = quest.chest ? [quest.chest] : [];
		let levelUp = false;
		if (levelAfter > levelBefore) {
			levelUp = true;
			for (let level = levelBefore + 1; level <= levelAfter; level++) {
				const chest = levelChest(level);
				this.state.chests[chest] = (this.state.chests[chest] ?? 0) + 1;
				chests.push(chest);
				this.log('👑', `Niveau ${level} atteint`, `Butin de montée : ${chest}`);
			}
		}
		this.persist();
		return { ok: true, levelUp, chests };
	}

	openChest(chest: ChestId): ChestReward | null {
		if ((this.state.chests[chest] ?? 0) <= 0) return null;
		this.state.chests[chest] = (this.state.chests[chest] ?? 0) - 1;
		const item = rollLoot(chest);
		let isNew = false;
		if (item.type === 'gold') {
			this.state.gold += item.value ?? 0;
			isNew = true;
		} else {
			isNew = this.addItem(item.id);
			if (isNew) {
				this.log(item.emoji, `Butin débloqué : ${item.name}`, `${chest} · ${item.description}`);
			} else {
				const bonus = 40;
				this.state.gold += bonus;
				this.log(item.emoji, `Doublon transformé : ${item.name}`, `+${bonus} pièces`);
			}
		}
		this.state.opened = [...this.state.opened, item.id];
		if (!isNew && item.type !== 'gold') {
			// doublon : déjà consigné ci-dessus
		}
		this.persist();
		return { item, isNew, chest };
	}

	allocateTalent(
		branch: TalentBranch,
		index: number,
		totalPoints: number
	): { ok: boolean; unlocked?: LootItem } {
		const node = branch.nodes[index];
		if (!node) return { ok: false };
		if (this.state.talents.includes(node.id)) return { ok: false };
		if (this.state.talents.length >= totalPoints) return { ok: false };
		if (index > 0 && !this.state.talents.includes(branch.nodes[index - 1].id)) {
			return { ok: false };
		}
		this.state.talents = [...this.state.talents, node.id];
		let unlocked: LootItem | undefined;
		if (node.unlockItem) {
			const item = lootById(node.unlockItem);
			if (item) {
				this.addItem(item.id);
				unlocked = item;
			}
		}
		this.log(
			node.emoji,
			`Talent débloqué : ${node.label}`,
			unlocked ? `Objet obtenu : ${unlocked.name}` : branch.label
		);
		this.persist();
		return { ok: true, unlocked };
	}

	equip(itemId: string): boolean {
		const item = lootById(itemId);
		if (!item || !this.state.inventory.includes(itemId)) return false;
		if (item.type === 'title') this.state.title = item.id;
		else if (item.type === 'avatar') this.state.avatar = item.id;
		else if (item.type === 'frame') this.state.frame = item.id;
		else if (item.type === 'theme') this.state.theme = item.id;
		else return false;
		this.persist();
		return true;
	}

	ownedCount(): number {
		return this.state.inventory.length;
	}

	totalChests(): number {
		return Object.values(this.state.chests).reduce((a, b) => a + b, 0);
	}
}

export const rpgStore = new RpgStore();
