import { writable, derived } from 'svelte/store';

function createCartStore() {
    const isBrowser = typeof window !== 'undefined';
    const saved = isBrowser ? localStorage.getItem('cart_data') : null;
    const initial = saved ? JSON.parse(saved) : {
        items: [],
        customer: {
            name: '', cpf: '', email: '', phone: '', zip: '', address: '', number: '', complement: '', neighborhood: '', city: '', state: ''
        }
    };

    const { subscribe, set, update } = writable(initial);

    if (isBrowser) {
        subscribe(state => {
            localStorage.setItem('cart_data', JSON.stringify(state));
        });
    }

    return {
        subscribe,
        addItem: (product) =>
            update((state) => {
                const maxQty = product.quantity || 1;
                // Unique key: id + selectedDelivery
                const exists = state.items.find((i) => i.id === product.id && i.selectedDelivery === product.selectedDelivery);
                if (exists) {
                    const newQty = Math.min(exists.qty + 1, maxQty);
                    return {
                        ...state,
                        items: state.items.map((i) =>
                            (i.id === product.id && i.selectedDelivery === product.selectedDelivery) ? { ...i, qty: newQty } : i
                        )
                    };
                }
                return { ...state, items: [...state.items, { ...product, qty: 1 }] };
            }),
        removeItem: (productId, selectedDelivery) =>
            update((state) => ({
                ...state,
                items: state.items.filter((i) => !(i.id === productId && i.selectedDelivery === selectedDelivery))
            })),
        updateQty: (productId, selectedDelivery, qty) =>
            update((state) => {
                const item = state.items.find(i => i.id === productId && i.selectedDelivery === selectedDelivery);
                const maxQty = item?.quantity || 1;
                const safeQty = Math.min(qty, maxQty);

                return {
                    ...state,
                    items: safeQty <= 0
                        ? state.items.filter((i) => !(i.id === productId && i.selectedDelivery === selectedDelivery))
                        : state.items.map((i) => (i.id === productId && i.selectedDelivery === selectedDelivery ? { ...i, qty: safeQty } : i))
                };
            }),
        updateCustomer: (field, value) =>
            update((state) => ({
                ...state,
                customer: { ...state.customer, [field]: value }
            })),
        clear: () => {
            const empty = {
                items: [], customer: {
                    name: '', cpf: '', email: '', phone: '', zip: '', address: '', number: '', complement: '', neighborhood: '', city: '', state: ''
                }
            };
            set(empty);
            if (isBrowser) localStorage.removeItem('cart_data');
        }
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

    let deliveryFee = 0;
    let hasExternalDelivery = false;
    const customerZipPrefix = ($cart.customer.zip || '').substring(0, 5).replace(/\D/g, '');

    $cart.items.forEach(item => {
        if (item.selectedDelivery === 'delivery') {
            const itemZipPrefix = (item.origin_zip || '69000-000').substring(0, 5).replace(/\D/g, '');
            // If same region (first 5 digits), R$7. Else correios (standby)
            if (customerZipPrefix && customerZipPrefix === itemZipPrefix) {
                deliveryFee += 7;
            } else if (customerZipPrefix) {
                hasExternalDelivery = true;
            }
        }
    });

    return { itemsTotal, deliveryFee, total: itemsTotal + deliveryFee, hasExternalDelivery };
});

export const cartCount = derived(cart, ($cart) =>
    $cart.items.reduce((sum, item) => sum + item.qty, 0)
);
