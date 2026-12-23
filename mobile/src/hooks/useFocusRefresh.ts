import { useCallback } from 'react';
import { useFocusEffect } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';

/** Tabs stay mounted, so their data would go stale: refetches the given query keys each time the screen gets focus. */
export function useFocusRefresh(...keys: string[]) {
  const qc = useQueryClient();
  const joined = keys.join();
  useFocusEffect(
    useCallback(() => {
      for (const key of joined.split(',')) qc.refetchQueries({ queryKey: [key], type: 'active' });
    }, [qc, joined]),
  );
}
