import { useEffect } from 'react';
import { Alert } from 'react-native';
import { isAxiosError } from 'axios';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/client';
import type { Bag } from '@/api/types';
import { useCart } from '@/context/cart';

/** Refreshes price and stock of the bags in the cart when B-25 or B-27 opens, and tells the buyer what changed. */
export function useCartSync() {
  const { items, sync } = useCart();
  const qc = useQueryClient();
  const ids = items.map((i) => i.bag._id);

  const { data, isFetchedAfterMount } = useQuery({
    queryKey: ['cart-bags', ids],
    queryFn: () =>
      Promise.all(
        ids.map(async (id) => {
          try {
            return { id, bag: (await api.get<Bag>(`/bags/${id}`)).data };
          } catch (e) {
            if (isAxiosError(e) && e.response?.status === 404) return { id, bag: null };
            throw e;
          }
        }),
      ),
    enabled: ids.length > 0,
    staleTime: 0,
    gcTime: 0,
  });

  useEffect(() => {
    // Skip data cached by another mounted screen: it can be older than the bag just added.
    if (!data || !isFetchedAfterMount) return;
    const notes = sync(data);
    if (!notes.length) return;
    qc.invalidateQueries({ queryKey: ['quote'] });
    Alert.alert('Giỏ hàng vừa được cập nhật', notes.join('\n'));
  }, [data, isFetchedAfterMount, sync, qc]);
}
