import { useCallback, useEffect, useState } from 'react';

// Carrega uma lista da API. items é null enquanto carrega; setItems serve para atualizações locais (voto, decisão, priorização).
// fetchList tem de ter identidade estável (método de uma api memorizada, ou useCallback).
export function useList(fetchList) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState(false);

  const reload = useCallback(async () => {
    setItems(null);
    setError(false);
    try {
      const { status, body } = await fetchList();
      if (status === 200) setItems(body);
      else setError(true);
    } catch {
      setError(true);
    }
  }, [fetchList]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { items, setItems, error, reload };
}

export const useFeatures = (api) => useList(api.listFeatures);
