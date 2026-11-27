import { atom, computed } from 'nanostores';
import type { GarimpoItem, Product } from '../lib/catalog';
import { getDisplayCategory, parsePrice } from '../lib/catalog';

const STORAGE_KEY = 'agaragem_garimpo_list';

function loadInitialItems(): GarimpoItem[] {
	if (typeof window === 'undefined') return [];
	try {
		const raw = window.localStorage.getItem(STORAGE_KEY);
		if (!raw) return [];
		const parsed = JSON.parse(raw);
		return Array.isArray(parsed) ? parsed : [];
	} catch {
		return [];
	}
}

export const garimpoItems = atom<GarimpoItem[]>(loadInitialItems());

if (typeof window !== 'undefined') {
	garimpoItems.subscribe((items) => {
		try {
			window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
		} catch {
			// Ignore storage quota errors
		}
	});
}

export const garimpoCount = computed(garimpoItems, (items) =>
	items.reduce((sum, item) => sum + item.qty, 0)
);

export const garimpoTotal = computed(garimpoItems, (items) =>
	items.reduce((sum, item) => sum + parsePrice(item.price) * item.qty, 0)
);

export function isInGarimpoList(productId: number, items: readonly GarimpoItem[]): boolean {
	return items.some((i) => i.id === productId);
}

export function addToGarimpo(product: Product): void {
	const current = garimpoItems.get();
	const maxQty = product.quantity && product.quantity > 0 ? product.quantity : 1;
	const existing = current.find((i) => i.id === product.id);

	if (existing) {
		const nextQty = Math.min(existing.qty + 1, maxQty);
		garimpoItems.set(
			current.map((i) => (i.id === product.id ? { ...i, qty: nextQty } : i))
		);
		return;
	}

	garimpoItems.set([
		...current,
		{
			id: product.id,
			title: product.title,
			price: product.price,
			category: getDisplayCategory(product.category),
			size: product.size ?? null,
			image_1: product.image_1,
			quantity: maxQty,
			buy_link: product.buy_link,
			qty: 1
		}
	]);
}

export function removeFromGarimpo(productId: number): void {
	garimpoItems.set(garimpoItems.get().filter((i) => i.id !== productId));
}

export function updateGarimpoQty(productId: number, qty: number): void {
	if (qty <= 0) {
		removeFromGarimpo(productId);
		return;
	}
	garimpoItems.set(
		garimpoItems.get().map((i) => {
			if (i.id !== productId) return i;
			const maxQty = i.quantity && i.quantity > 0 ? i.quantity : 1;
			return { ...i, qty: Math.min(qty, maxQty) };
		})
	);
}

export function clearGarimpo(): void {
	garimpoItems.set([]);
	if (typeof window !== 'undefined') {
		try {
			window.localStorage.removeItem(STORAGE_KEY);
		} catch {
			// Ignore
		}
	}
}
