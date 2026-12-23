import { useRef } from 'react';
import { Alert } from 'react-native';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, errorMessage } from '@/api/client';
import { useAuth } from '@/context/auth';

/**
 * Favorite stores (B-13, B-19, B-20, B-22): optimistic toggle on the user object,
 * one request in flight per store, rollback + alert on error.
 */
export function useFavorite() {
  const { user, setUser } = useAuth();
  const qc = useQueryClient();

  /** Sets one store's flag on the latest user, so out-of-order responses can't overwrite other stores. */
  const setFavorite = (storeId: string, on: boolean) =>
    setUser((u) => {
      if (!u) return u;
      const rest = u.favorites.filter((f) => f !== storeId);
      return { ...u, favorites: on ? [...rest, storeId] : rest };
    });

  const pending = useRef(new Set<string>());
  const mutation = useMutation({
    // Send the wanted state (not "toggle"), so the request is idempotent on the server.
    mutationFn: async ({ storeId, favorite }: { storeId: string; favorite: boolean; was: boolean }) =>
      (await api.post<{ favorite: boolean }>(`/users/me/favorites/${storeId}`, { favorite })).data,
    onMutate: ({ storeId, favorite }) => setFavorite(storeId, favorite),
    onSuccess: ({ favorite }, { storeId }) => setFavorite(storeId, favorite),
    onError: (e, { storeId, was }) => {
      setFavorite(storeId, was);
      Alert.alert('Không lưu được yêu thích', errorMessage(e));
    },
    onSettled: (_d, _e, { storeId }) => {
      pending.current.delete(storeId);
      qc.invalidateQueries({ queryKey: ['favorites'] });
    },
  });

  const isFavorite = (storeId?: string) => !!storeId && !!user?.favorites.includes(storeId);
  const toggle = (storeId?: string) => {
    if (!storeId || pending.current.has(storeId)) return;
    pending.current.add(storeId);
    const was = isFavorite(storeId);
    mutation.mutate({ storeId, favorite: !was, was });
  };

  return { isFavorite, toggle };
}
