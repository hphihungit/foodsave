import { useState } from 'react';

/** Pull-to-refresh state: the spinner shows only for the user's own pull, not for background refetches. */
export function usePull(refetch: () => Promise<unknown>) {
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = () => {
    setRefreshing(true);
    refetch().finally(() => setRefreshing(false));
  };
  return { refreshing, onRefresh };
}
