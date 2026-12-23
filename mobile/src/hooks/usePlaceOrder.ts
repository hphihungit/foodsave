import { Alert } from 'react-native';
import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { api, errorCode, errorMessage } from '@/api/client';
import type { Order } from '@/api/types';
import { useCart } from '@/context/cart';
import { exitFlow } from '@/utils/nav';

const KEY = ['place-order'];

/**
 * mutate(total) → POST /orders from the cart + checkout choices. On success clears the cart and opens B-33;
 * on error tells the buyer why and refreshes the cart, prices and vouchers behind the current screen.
 */
export function usePlaceOrder() {
  const cart = useCart();
  const qc = useQueryClient();
  // True while any screen is placing an order, so another one can't send a second order.
  const busy = useIsMutating({ mutationKey: KEY }) > 0;
  const mutation = useMutation({
    mutationKey: KEY,
    /** `expectedTotal` is the total shown on the button the buyer pressed; the server refuses the order if prices changed since. */
    mutationFn: async (expectedTotal: number) => {
      // A cart refresh in flight could report the bags being ordered as sold out.
      await qc.cancelQueries({ queryKey: ['cart-bags'] });
      const { note, slot, payment, voucherId, donate } = cart.checkout;
      const items = cart.items.map((i) => ({ bagId: i.bag._id, qty: i.qty }));
      const body = {
        items,
        pickupSlot: slot,
        paymentMethod: payment,
        voucherId,
        donate,
        note: note.trim() || undefined,
        expectedTotal,
      };
      return (await api.post<Order>('/orders', body)).data;
    },
    onSuccess: (order) => {
      cart.clear();
      // Stock, vouchers, notifications and order lists all changed.
      for (const key of ['bags', 'stores', 'store', 'bag', 'orders', 'vouchers', 'notifications']) qc.invalidateQueries({ queryKey: [key] });
      exitFlow({ pathname: '/buyer/order-success', params: { id: order._id } }); // Back must not reopen the empty checkout
    },
    onError: (e) => {
      for (const key of ['cart-bags', 'quote', 'vouchers', 'orders']) qc.invalidateQueries({ queryKey: [key] });
      const code = errorCode(e);
      if (code === 'SLOT') cart.setCheckout({ slot: undefined });
      if (code === 'VOUCHER') return; // B-27 re-quotes, explains and drops the voucher
      const noAnswer = isAxiosError(e) && !e.response;
      Alert.alert('Không đặt được đơn', noAnswer ? 'Mất kết nối khi đang đặt. Hãy kiểm tra mục Đơn hàng trước khi thử lại, vì đơn có thể đã được tạo.' : errorMessage(e));
    },
  });
  return { ...mutation, busy };
}
