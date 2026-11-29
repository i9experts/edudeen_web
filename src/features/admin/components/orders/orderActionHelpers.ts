import type { AdminFlagKind, AdminOrderDetail, AdminSellerOrder } from '@/api/services/adminOrders';

export const FLAG_LABEL: Record<AdminFlagKind, string> = { suspicious: 'Suspicious', fraud: 'Fraud', cod_risk: 'COD risk', other: 'Flagged' };

/** Packages a delivery problem / RTO applies to: physical and shipped (out for delivery). */
export const shippedPhysical = (so: AdminSellerOrder) => so.fulfillmentType !== 'digital' && so.status === 'shipped';

/** Packages with something left that could be refunded. */
export const refundablePackages = (o: AdminOrderDetail) =>
  o.sellerOrders.filter(so => so.status !== 'cancelled' && so.items.some(it => it.status !== 'cancelled' && (it.refundedQuantity ?? 0) < it.quantity && (it.refundedAmount ?? 0) < it.totalPrice));
