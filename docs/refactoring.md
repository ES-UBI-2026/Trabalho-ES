# Refactoring (Sprint 4)

Dois refactorings, seguindo os slides T09: identificar o *code smell*, aplicar a técnica e **provar com testes que o comportamento não mudou**. Os testes correram antes e depois, com os mesmos comandos.

## 1. Backend: `PrioritizeBacklogAI.execute`

- **Code smell:** *Long Method*. Um só método filtrava, estimava, pontuava, ordenava e guardava, com a regra "respeitar o impacto e o esforço que a PO já definiu" metida a meio do ciclo.
- **Técnicas:** *Extract Method* (`#score` e `#estimatesFor`), funções pequenas com nome (`isPending`, `hasEstimates`, `byScoreDesc`, `toScoreUpdate`) em vez de expressões soltas, e *Rename Variable* (`counts` → `votesByFeature`, `scored` → `ranked`).

**Antes**

```js
async execute() {
  const pending = (await this.repo.list()).filter((f) => PENDING.includes(f.status));
  if (!pending.length) {
    return { message: 'Sem dados suficientes para análise', features: [] }; // US1 CA2
  }

  const counts = await this.repo.countVotesByFeature();
  const scored = [];
  for (const feature of pending) {
    // Respeita o impacto/esforço que a PO já tenha definido; senão pede a estimativa.
    const { effort, impact } =
      feature.effort != null && feature.impact != null ? feature : await this.estimator.estimate(feature);
    const votes = counts.get(feature.id) ?? 0;
    scored.push({ ...feature, effort, impact, votes, priorityScore: calculatePriorityScore({ impact, effort, votes }) });
  }
  scored.sort((a, b) => b.priorityScore - a.priorityScore); // US1 CA1

  await this.repo.updateScores(scored.map(({ id, effort, impact, priorityScore }) => ({ id, effort, impact, priorityScore })));
  return { message: 'Backlog reordenado por IA', features: scored };
}
```

**Depois**

```js
const isPending = (feature) => PENDING.includes(feature.status);
const hasEstimates = ({ effort, impact }) => effort != null && impact != null;
const byScoreDesc = (a, b) => b.priorityScore - a.priorityScore;
const toScoreUpdate = ({ id, effort, impact, priorityScore }) => ({ id, effort, impact, priorityScore });

async execute() {
  const pending = (await this.repo.list()).filter(isPending);
  if (!pending.length) {
    return { message: 'Sem dados suficientes para análise', features: [] }; // US1 CA2
  }

  const votesByFeature = await this.repo.countVotesByFeature();
  const ranked = [];
  for (const feature of pending) {
    ranked.push(await this.#score(feature, votesByFeature.get(feature.id) ?? 0));
  }
  ranked.sort(byScoreDesc); // US1 CA1

  await this.repo.updateScores(ranked.map(toScoreUpdate));
  return { message: 'Backlog reordenado por IA', features: ranked };
}

async #score(feature, votes) {
  const { effort, impact } = await this.#estimatesFor(feature);
  return { ...feature, effort, impact, votes, priorityScore: calculatePriorityScore({ impact, effort, votes }) };
}

// Respeita o impacto e o esforço que a PO já tenha definido; senão pede a estimativa.
#estimatesFor(feature) {
  return hasEstimates(feature) ? feature : this.estimator.estimate(feature);
}
```

O ciclo continua **sequencial** de propósito: quando a estimativa passar a ser uma chamada à LLM, não queremos disparar um pedido por funcionalidade em paralelo.

## 2. Frontend: lógica de carregamento duplicada

- **Code smell:** *Duplicated Code*. O `FeatureList` (US5) e o `ProductBacklog` (US1) repetiam o mesmo bloco: o estado `items` e `error`, a função que chama a API e o efeito que a corre ao montar o componente (17 linhas em cada um).
- **Técnica:** *Extract Method* (em React, extrair para uma função reutilizável: o hook `useFeatures`).

**Antes** (igual nos dois componentes)

```jsx
const [items, setItems] = useState(null); // null = a carregar
const [error, setError] = useState(false);

const load = useCallback(async () => {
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
  load();
}, [load]);
```

**Depois** (`useFeatures.js`, usado pelos dois)

```js
export function useFeatures(api) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState(false);

  const reload = useCallback(async () => { /* o mesmo corpo */ }, [api]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { items, setItems, error, reload };
}

// em cada componente:
const { items, setItems, error, reload } = useFeatures(api);
```

## Testes antes e depois

| | Antes | Depois |
|---|---|---|
| Backend, com PostgreSQL | 50 de 50 | 50 de 50 (exatamente os mesmos testes) |
| Frontend | 17 de 17 | 17 de 17 |
| Build do frontend | | compila |

Comandos: `TEST_DATABASE_URL=... npm test` na pasta `backend`, e `npm test` na pasta `frontend`.

**Não feito:** não corremos ESLint nem SonarQube (os slides T09 referem-nos como ferramentas de deteção de *code smells*).

## Sprint 5

A segunda ronda (dez code smells no backend, com as técnicas, os nomes das variáveis e o código antes e depois) está em [refactoring_sprint5.pdf](refactoring_sprint5.pdf).
