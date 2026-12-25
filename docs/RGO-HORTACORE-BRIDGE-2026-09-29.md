# RGO → HortaCore N01

Capacidade: `rgo.hortacore.store@1.0.0`.

O N01 permanece dono do HortaCore existente. O RGO não cria outra memória nem outro store de autoridade.

## Estado real do armazenamento

A implementação atual grava a etapa no `Map` process-local do `src/core/hortaCore.ts`. Isso confirma armazenamento na memória do processo atual, mas **não** confirma persistência em disco, banco, navegador, nem recuperação após reinício.

O recibo Mesh informa explicitamente:
- `persisted: false`;
- `durable: false`;
- `storedInMemory: true`;
- `storage_scope: PROCESS_LOCAL`;
- `storage_authority: N01.HortaCore`;
- sequência e timestamp da mudança local.

O nome da capacidade descreve a gravação na autoridade HortaCore, não uma garantia de durabilidade. Não usar “persistido” como sinônimo de “durável”.

## Contrato de etapa

Campos atualmente requeridos: `finding_id`, `cycle_id`, `stage`, `scale`, `parent_stage`, `parent_hash`, `input_hash`, `output_hash`, `status` e `data`.

Campos opcionais preservados quando fornecidos: `sequence_index`, `correlation_id`, `trace_id`, `source`, `identity`, `eru_snapshot_hash` e `evidence_chain_hash`. A ausência de um desses campos não pode ser interpretada como evidência de que ele foi capturado.

A chave usa ciclo, finding, etapa e hash de saída para preservar versões distintas e evitar sobrescrita destrutiva. A sequência retornada pelo HortaCore é local ao processo e reinicia com uma nova instância; não é ainda uma sequência global durável.

## Limites de recuperação

- `HortaCore.snapshot()` atualmente cobre o mapa de dados, não todos os mapas vasculares, pulsos, links ou sequências.
- O changelog é limitado e não é um event store durável.
- Não existe `restore/hydrate` de checkpoint nesta implementação.
- O bridge de continuidade e o HortaCore Mesh bridge atualizam estado em memória; não são adaptadores de persistência.
- `localStorage` do `memoryStore` é um store separado do navegador e não deve ser confundido com a autoridade HortaCore.
- A memória vetorial Supabase é outro domínio de memória; a tabela/RPC usada por seu código ainda precisa de confirmação no schema remoto e não substitui o estado/event log do HortaCore.

## Próxima etapa segura

Antes de adicionar um adapter:
1. confirmar schema e RLS do projeto Supabase (atualmente INACTIVE, portanto não verificado);
2. escolher escopo de identidade para eventos HortaCore sem misturar estado global e estado de usuário;
3. definir append-only, idempotência, ordenação, retenção, checkpoint e replay;
4. incluir alterações de `set/delete/clear` e de estado vascular no contrato de eventos;
5. testar reinício de processo real, replay, integridade e falha de backend.

Nenhuma tabela ou segundo store foi criado nesta etapa. Até que os critérios sejam demonstrados, o estado permanece **PROCESS_LOCAL_ONLY**.
