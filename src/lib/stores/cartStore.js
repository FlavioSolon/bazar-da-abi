import { writable, derived } from 'svelte/store';

function createCartStore() {
    const { subscribe, set, update } = writable({
        items: [],
        deliveryOption: 'pickup' // 'pickup' | 'delivery'
    });

    return {
        subscribe,
        addItem: (product) =>
            update((state) => {
                const exists = state.items.find((i) => i.id === product.id);
                if (exists) {
                    return {
                        ...state,
                        items: state.items.map((i) =>
                            i.id === product.id ? { ...i, qty: i.qty + 1 } : i
                        )
                    };
                }
                return { ...state, items: [...state.items, { ...product, qty: 1 }] };
            }),
        removeItem: (productId) =>
            update((state) => ({
                ...state,
                items: state.items.filter((i) => i.id !== productId)
            })),
        updateQty: (productId, qty) =>
            update((state) => ({
                ...state,
                items: qty <= 0
                    ? state.items.filter((i) => i.id !== productId)
                    : state.items.map((i) => (i.id === productId ? { ...i, qty } : i))
            })),
        setDelivery: (option) =>
            update((state) => ({ ...state, deliveryOption: option })),
        clear: () => set({ items: [], deliveryOption: 'pickup' })
    };
}

export const cart = createCartStore();

export const cartTotal = derived(cart, ($cart) => {
    const itemsTotal = $cart.items.reduce((sum, item) => {
        const price = parseFloat(
            String(item.price).replace('R$', '').replace(',', '.').trim()
        );
        return sum + (isNaN(price) ? 0 : price * item.qty);
    }, 0);
    const deliveryFee = $cart.deliveryOption === 'delivery' ? 10 : 0;
    return { itemsTotal, deliveryFee, total: itemsTotal + deliveryFee };
});

export const cartCount = derived(cart, ($cart) =>
    $cart.items.reduce((sum, item) => sum + item.qty, 0)
);
