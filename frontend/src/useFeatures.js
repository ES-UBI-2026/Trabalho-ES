import { useCallback, useEffect, useState } from 'react';

// Carrega a lista de pedidos. items é null enquanto carrega; setItems serve para atualizações locais (voto, priorização).
export function useFeatures(api) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState(false);

  const reload = useCallback(async () => {
    setItems(null);
    setError(false);
    try {
      const { status, body } = await api.listFeatures();
      if (status === 200) setItems(body);
      else setError(true);
    } catch {
      setError(true);
    }
  }, [api]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { items, setItems, error, reload };
}
