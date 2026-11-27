import { atom } from 'nanostores';

export const isDrawerOpen = atom(false);
export const isSearchOpen = atom(false);

export function openDrawer(): void {
	isSearchOpen.set(false);
	isDrawerOpen.set(true);
}

export function closeDrawer(): void {
	isDrawerOpen.set(false);
}

export function openSearch(): void {
	isDrawerOpen.set(false);
	isSearchOpen.set(true);
}

export function closeSearch(): void {
	isSearchOpen.set(false);
}
