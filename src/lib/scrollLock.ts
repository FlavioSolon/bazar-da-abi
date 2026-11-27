let lockCount = 0;
let savedScrollY = 0;

/**
 * Reference-counted iOS-safe scroll lock.
 * Prevents Safari rubber-band background scrolling when overlays/sheets are open
 * while preserving the user's exact vertical scroll position.
 */
export function lockPageScroll(): void {
	if (typeof window === 'undefined' || typeof document === 'undefined') return;
	lockCount += 1;
	if (lockCount > 1) return;

	savedScrollY = window.scrollY || window.pageYOffset || document.documentElement.scrollTop || 0;
	const scrollbarWidth = Math.max(0, window.innerWidth - document.documentElement.clientWidth);

	document.documentElement.style.overflow = 'hidden';
	document.body.style.position = 'fixed';
	document.body.style.top = `-${savedScrollY}px`;
	document.body.style.left = '0';
	document.body.style.right = '0';
	document.body.style.width = '100%';
	document.body.style.overflow = 'hidden';
	if (scrollbarWidth > 0) {
		document.body.style.paddingRight = `${scrollbarWidth}px`;
	}
}

export function unlockPageScroll(): void {
	if (typeof window === 'undefined' || typeof document === 'undefined') return;
	if (lockCount === 0) return;
	lockCount -= 1;
	if (lockCount > 0) return;

	const restoreY = savedScrollY;
	document.documentElement.style.overflow = '';
	document.body.style.position = '';
	document.body.style.top = '';
	document.body.style.left = '';
	document.body.style.right = '';
	document.body.style.width = '';
	document.body.style.overflow = '';
	document.body.style.paddingRight = '';

	window.scrollTo({ top: restoreY, behavior: 'instant' as ScrollBehavior });
}
