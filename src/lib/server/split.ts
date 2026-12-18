/**
 * STANDBY MODULE — Do not transmit split fields to AbacatePay while store_settings.split_enabled === false.
 * Ready for future partner consignment + developer commission allocation.
 */

export interface SplitItemInput {
	productId: number;
	ownerType: 'store' | 'partner';
	partnerId: string | null;
	partnerAbacatepayAccountId?: string | null;
	partnerCommissionRateBps?: number;
	priceCents: number;
	quantity: number;
}

export interface SplitRecipientShare {
	role: 'store' | 'partner' | 'developer';
	partnerId: string | null;
	abacatepayAccountId: string | null;
	amountCents: number;
}

export interface SplitAllocation {
	devFeeCents: number;
	shippingStoreCents: number;
	recipients: SplitRecipientShare[];
}

export function buildSplitAllocation(params: {
	items: SplitItemInput[];
	shippingAmountCents: number;
	devFeeBps?: number;
}): SplitAllocation {
	const devFeeBps = params.devFeeBps ?? 500; // 5% over product subtotal only
	let devFeeCents = 0;
	let storeItemsCents = 0;
	const partnerTotals = new Map<
		string,
		{ partnerId: string; abacatepayAccountId: string | null; amountCents: number }
	>();

	for (const item of params.items) {
		const lineCents = Math.max(0, Math.round(item.priceCents * item.quantity));
		const lineDevFee = Math.round((lineCents * devFeeBps) / 10000);
		devFeeCents += lineDevFee;
		const netAfterDev = lineCents - lineDevFee;

		if (item.ownerType === 'partner' && item.partnerId) {
			const partnerRateBps = item.partnerCommissionRateBps ?? 8000;
			const partnerShare = Math.round((netAfterDev * partnerRateBps) / 10000);
			const storeRemainder = netAfterDev - partnerShare;
			storeItemsCents += storeRemainder;

			const existing = partnerTotals.get(item.partnerId);
			if (existing) {
				existing.amountCents += partnerShare;
			} else {
				partnerTotals.set(item.partnerId, {
					partnerId: item.partnerId,
					abacatepayAccountId: item.partnerAbacatepayAccountId ?? null,
					amountCents: partnerShare
				});
			}
		} else {
			storeItemsCents += netAfterDev;
		}
	}

	const recipients: SplitRecipientShare[] = [
		{
			role: 'store',
			partnerId: null,
			abacatepayAccountId: null,
			amountCents: storeItemsCents + Math.max(0, params.shippingAmountCents)
		},
		...Array.from(partnerTotals.values()).map((p) => ({
			role: 'partner' as const,
			partnerId: p.partnerId,
			abacatepayAccountId: p.abacatepayAccountId,
			amountCents: p.amountCents
		})),
		{
			role: 'developer',
			partnerId: null,
			abacatepayAccountId: null,
			amountCents: devFeeCents
		}
	];

	return {
		devFeeCents,
		shippingStoreCents: Math.max(0, params.shippingAmountCents),
		recipients
	};
}
