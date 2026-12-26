# SOUL — Arquitetura de Capacidades Relacionais CC–RO
## Contrato transversal para ambiente, federação e autorregulação

**Documento:** SOUL-CCRO-RELATIONAL-CAPABILITY-ARCHITECTURE  
**Versão proposta:** 0.1.0  
**Data:** 2026-12-26  
**Estado:** DESIGN / PROPOSTA PARA REVISÃO — NÃO É IMPLEMENTAÇÃO EXECUTÁVEL  
**Repositório de integração:** `divibisoul/aeternum-core-29` (N01 / Mesh)  
**Branch:** `ccro/relational-capability-integration-20261226`

---

## 0. Resumo executivo

Este documento transforma o estudo CC–RO sobre relacionamento, comunicação, autorregulação e fruto em uma arquitetura incorporável ao SOUL. Não cria um novo núcleo, um segundo Mesh, um barramento vagal paralelo, nem uma autoridade central que substitua os owners existentes. Define um contrato transversal que permite aos núcleos e serviços:

1. relacionarem-se com o ambiente por adapters com proveniência e limites explícitos;
2. relacionarem-se entre si por contratos tipados, versionados e rastreáveis;
3. relacionarem-se consigo mesmos por introspecção operacional, auditoria, saúde, consistência e recuperação;
4. distinguir recepção, aceitação, enfileiramento, processamento, execução e verificação;
5. devolver resultados e evidências ao contexto que originou a relação;
6. propor melhorias sem promover automaticamente qualquer resultado a regra ou capacidade canônica.

A tese de arquitetura é: **SOUL não deve apenas conectar componentes; deve conseguir demonstrar a qualidade, a finalidade, a autorização e o efeito de cada relação relevante.**

"Consigo mesmo" significa introspecção operacional verificável (estado, invariantes, filas, recursos, falhas, proveniência e resultados), não uma afirmação de consciência subjetiva da máquina.

## 1. Fundamentos CC–RO convertidos em requisitos

### 1.1 Relação como unidade de integração

A unidade primária não é somente o módulo nem somente a mensagem. É a **relação identificável** entre uma origem e um destino, dentro de um contexto e com uma finalidade. Uma relação pode transportar várias mensagens e produzir vários eventos; cada mensagem deve, contudo, conservar a identidade da relação e a correlação da operação.

Toda relação relevante precisa responder:

- Quem inicia e quem recebe?
- Qual capacidade e owner estão envolvidos?
- Qual finalidade justifica a relação?
- Qual contexto e quais limites se aplicam?
- Que informação entra e que informação sai?
- Qual mecanismo transporta a informação?
- O que significa receber, aceitar, executar e confirmar?
- Que evidência demonstra o efeito?
- Como a falha é detectada e contida?
- Como o resultado retorna à origem e aos componentes afetados?

Uma conexão técnica sem propósito, contrato ou verificação é apenas conectividade; não é integração funcional demonstrada.

### 1.2 Princípio 3×1: três orientações simultâneas

Cada relação é avaliada por três orientações complementares. Elas não são fases sucessivas nem três módulos independentes.

**A. Sistema ↔ ambiente**
- Entradas externas: Android, sensores, sistema operacional, rede, APIs, armazenamento, utilizador, energia e condições físicas.
- Saídas externas: comandos, notificações, escrita, rede, alterações de estado e ações autorizadas.
- Requisitos: adapter identificado, permissão mínima, origem, unidade, relógio, frescor, confiança, disponibilidade e limites físicos.
- Regra: telemetria simulada ou interna nunca deve ser apresentada como medição física.

**B. Sistema ↔ sistema**
- Relações entre núcleos, serviços, agentes, bridges, filas e provedores.
- Requisitos: owner único por capacidade-folha, contrato/versionamento, identidade, autenticação, autorização, correlação, semântica de entrega, backpressure, timeout, idempotência, telemetria e resposta.
- Regra: uma cópia de interface com o mesmo nome não prova equivalência semântica ou compatibilidade.

**C. Sistema ↔ si mesmo**
- Relação entre o componente e sua própria descrição, estado, memória operacional, saúde, invariantes, filas, decisões, falhas e histórico.
- Requisitos: inventário de capacidades, estado observado, auditoria, rastreabilidade, consistência, detecção de divergência, recuperação e avaliação pós-ação.
- Regra: introspecção precisa apontar fonte e instante; declarar uma capacidade não prova que ela está executável.

### 1.3 Ciclo de relação e fruto

Ciclo proposto:

`identificar → contextualizar → autorizar → observar → comunicar → decidir → executar → verificar → registrar fruto → retornar`

Nem toda relação executa uma ação externa. Uma relação de consulta pode terminar após resposta verificada; uma relação de observação pode apenas registrar estado; uma relação de decisão pode produzir plano sem executá-lo.

O fruto é tipado: observação, resposta, decisão, plano, ação, evidência, finding, adaptação ou proposta. Um fruto não se torna automaticamente regra, memória durável, capability ou novo owner. A Regra de Ouro revisa sua qualidade, proveniência, impacto, repetibilidade, reversibilidade e compatibilidade antes de qualquer promoção.

## 2. Princípios não negociáveis de arquitetura

1. **Owner canônico único:** cada capacidade-folha mantém exatamente um owner. Consumidores usam Mesh/Capability Router; não copiam a implementação.
2. **Adição não destrutiva:** não apagar, substituir, simplificar, renomear ou descontinuar contratos legados sem migração demonstrada e aprovação do owner.
3. **Evidência antes de status:** declared ≠ implemented ≠ configured ≠ reachable ≠ executed ≠ verified.
4. **Identidade preservada:** IDs de origem, relação, mensagem, correlação, causa e trace acompanham o fluxo.
5. **Autorização separada de transporte:** o fato de uma mensagem chegar não concede permissão para executar uma ação.
6. **Falha explícita:** estados desconhecidos, atrasados, não mensuráveis e não executados não podem ser convertidos em sucesso.
7. **Feedback com proveniência:** resultados retornam com a fonte, o método, o instante e a confiança.
8. **Reversibilidade proporcional:** ações com efeitos externos precisam de pré-condições, limites, compensação ou rollback quando tecnicamente possível.
9. **Semântica antes de velocidade:** otimização de latência não pode quebrar integridade, autorização, identidade ou contabilização.
10. **Evolução cumulativa:** uma melhoria acrescenta capacidades preservando fundamentos, histórico e contratos válidos.

## 3. Mapa de autoridade existente e fronteiras

A fonte de autoridade consultada é `divibisoul/Orquestrador-/soul-capability-authority.json` (main). Ela declara `oneCanonicalOwnerPerLeafCapability: true`, preservação de aliases, distinção entre declaração e execução e exigência de evidência.

| Domínio | Owner / fonte | Responsabilidade no desenho |
|---|---|---|
| Android nativo, device info, bateria, memória, rede, eventos, Shizuku, brightness | N01 | Adapter/execução Android e fronteira de ingestão/metrics Clareira |
| `clareira.ingest`, `clareira.metrics` | N01 | Entrada e observabilidade da Clareira |
| Descoberta, roteamento, federação e orquestração | N01 / Mesh e N07 conforme capability manifest | Encaminhar e compor sem absorver implementação especializada |
| Auditoria, ciclo, estado, capabilities e trace SARA | SARA | Governança regenerativa e evidência do ciclo SARA |
| SoulETR Omega | SARA | Meta-análise de métricas/contexto e ciclo Omega, respeitando dependências |
| Nervo Vago / VagusBus | SARA | Barramento interno do runtime SARA |
| Capacidades especializadas | N02–N06 conforme manifesto | Permanecem nos respectivos owners |

**Fronteira do Nervo Vago:** `NervoVago` é o nome arquitetural canônico; `VagusBus` é alias de compatibilidade; ambos apontam para a mesma implementação `VagusNerveBus`. O transporte auditado é in-process/best-effort. Não é um broker federado, não garante entrega durável e não deve ser usado como substituto do Soul Mesh.

**Fronteira N01/SARA:** N01 transporta, autentica, resolve e encaminha. SARA fornece operações próprias de auditoria, ciclo, estado, regeneração e trace via contrato de federação. SARA não se torna owner das capacidades Android. N01 não deve copiar o ciclo interno de SARA.

## 4. Topologia proposta — sem novo núcleo

```text
                 AMBIENTE / ANDROID / UTILIZADOR / APIs
                                |
                       N01 Android adapters
                                |
                    Clareira ingest + metrics
                                |
                  N01 Soul Mesh / Capability Router
                                |
             +------------------+------------------+
             |                  |                  |
          N02–N06             N07                SARA
       owners próprios     federação          audit/cycle/
       de capacidades     e orquestração     state/trace/Omega
             |                  |                  |
             +------------------+------------------+
                                |
                   resultados e evidências tipados
                                |
                observabilidade / proveniência / memória
                                |
                feedback aos owners e relações afetadas
```

A topologia é lógica. Não declara que todos os caminhos estão ligados em runtime nem que todos os endpoints estão disponíveis. A conectividade E2E exige probe real com identidade, correlação e validação de resposta.

## 5. Contrato relacional proposto

### 5.1 Envelope de relação

O envelope Soul Mesh existente continua sendo o envelope de transporte. O objeto abaixo é um **payload de aplicação proposto**, não uma substituição de `SoulMeshMessage` nem de `SoulMeshEnvelope`.

```ts
type RelationKind =
  | "observe"
  | "query"
  | "publish"
  | "delegate"
  | "decide"
  | "act"
  | "verify"
  | "feedback";

type RelationState =
  | "created"
  | "contextualized"
  | "authorized"
  | "sent"
  | "received"
  | "accepted"
  | "queued"
  | "dispatched"
  | "processing"
  | "executed"
  | "verified"
  | "rejected"
  | "failed"
  | "expired"
  | "compensated"
  | "unknown";

interface SoulRelationContext {
  relationId: string;
  relationKind: RelationKind;
  source: string;
  target: string;
  owner: string;
  capability: string;
  contractVersion: string;
  purpose: string;
  correlationId: string;
  traceId: string;
  causationId?: string;
  parentRelationId?: string;
  createdAt: number;
  expiresAt?: number;
  state: RelationState;
  provenance: {
    repository?: string;
    path?: string;
    revision?: string;
    adapter?: string;
    observedAt?: number;
    sourceKind: "device" | "runtime" | "user" | "external_api" | "derived" | "simulated";
  };
  context: Record<string, unknown>;
  constraints: {
    permissions: string[];
    idempotencyKey?: string;
    maxAttempts?: number;
    timeoutMs?: number;
    dataClassification?: "public" | "internal" | "sensitive";
  };
}
```

O contrato é um ponto de partida para revisão. Antes de ser publicado como interface canônica, deve ser reconciliado com `SoulMeshProtocol`, `SoulMeshEnvelope`, `FusionEnvelope`, o contrato Clareira e SARA federation. Não introduzir segundo conjunto de IDs ou assinaturas se o envelope existente já fornece o campo com a mesma semântica.

### 5.2 Contrato de evento e resultado

Cada transição relevante produz um evento imutável ou registro equivalente:

- `relation.created`
- `relation.contextualized`
- `relation.authorization.checked`
- `relation.sent`
- `relation.received`
- `relation.accepted`
- `relation.queued`
- `relation.dispatched`
- `relation.processing`
- `relation.executed`
- `relation.verified`
- `relation.rejected`
- `relation.failed`
- `relation.expired`
- `relation.compensated`
- `relation.feedback.recorded`

Cada evento deve carregar `relationId`, `correlationId`, `traceId`, `causationId`, owner, origem, destino, timestamp, versão de contrato, transição anterior/nova, resultado e referência à evidência.

A semântica de ACK deve ser explícita:
- **transport ACK:** bytes/envelope recebidos;
- **application ACK:** payload validado e aceito;
- **queue ACK:** item persistido/enfileirado segundo garantia declarada;
- **execution result:** handler terminou e retornou resultado;
- **verification result:** pós-condição conferida por evidência independente ou método definido.

Nunca converter um ACK de transporte em prova de execução.

### 5.3 Unidade, tempo e confiança

Toda métrica física ou operacional deve declarar:
- unidade (bytes, %, °C, ms, volts etc.);
- origem/adaptador;
- instante da observação e, se aplicável, instante de coleta;
- janela de agregação;
- validade/frescor;
- se é medida, estimada, inferida ou simulada;
- confiança e limitações conhecidas.

Exemplo: um valor normalizado de carga térmica não é temperatura em °C. Um valor gerado por simulação não é sensor Android. A Clareira só pode publicar métricas físicas quando o adapter de N01 as obtiver e identificar.

## 6. Máquina de estados e semântica operacional

| Estado | Significado | Evidência mínima |
|---|---|---|
| created | Relação identificada | relationId e finalidade |
| contextualized | Contexto e constraints anexados | provenance/context |
| authorized | Política permitiu a operação | decisão de autorização auditável |
| sent | Emissão iniciada | registro do transporte |
| received | Destino recebeu envelope | ACK de transporte |
| accepted | Payload passou validação e foi admitido | resultado de validação |
| queued | Persistido numa fila segundo sua garantia | queue id/offset ou prova equivalente |
| dispatched | Handler recebeu o item | registro do dispatcher |
| processing | Execução em andamento | heartbeat/progresso ou span |
| executed | Handler concluiu | resultado do handler |
| verified | Pós-condição foi comprovada | evidência e verificador |
| rejected | Política/contrato recusou | código de rejeição |
| failed | Operação falhou | erro tipado |
| expired | TTL venceu | timestamp e política |
| compensated | Ação compensatória concluída | evidência da compensação |
| unknown | Não há evidência suficiente | motivo explícito da incerteza |

Transições inválidas devem ser rejeitadas. Por exemplo, `received → verified` sem execução ou consulta de estado não é uma transição válida para uma ação. `accepted` não implica `queued`; `queued` não implica `processed`; `executed` não implica `verified`.

## 7. Aplicação aos componentes existentes

### 7.1 N01 Soul Mesh

Reutilizar:
- envelope canônico, correlation ID, nonce, timestamp e HMAC já existentes;
- capability resolver e regra de owner;
- transport registry e bridges existentes;
- traffic observer / health registry quando adequados;
- limites de payload, timeout, circuit breaker, replay protection e discovery.

Aprimorar por extensão:
- propagar `relationId` como campo de aplicação, sem duplicar `correlationId`;
- distinguir ACK de transporte, aceitação e execução;
- acrescentar métricas de fila apenas quando a fila real e seu consumidor forem identificados;
- expor o estado de execução como `unknown` se a rota só comprovar ingresso.

### 7.2 Clareira

A Clareira mantém owner N01 para ingestão/métricas. A bridge local `src/core/neural/ClareiraBridge.ts` injeta `ClareiraPacket` em `ProjetoClareira` e observa eventos locais. A rota HTTP em `scripts/soul-mesh-server.mjs` foi observada com fila local limitada a 100, `ingressOnly: true` e `processed: 0`; a busca no mesmo servidor não identificou consumidor/drain da fila.

Portanto:
- não declarar processamento E2E da rota HTTP até demonstrar drain/consumer;
- manter a rota como ingress-only se essa for a função atual;
- ou criar, sob owner N01, consumidor explícito com backpressure, TTL, idempotência, contabilização e testes;
- não ligar automaticamente duas rotas só porque ambas usam `ClareiraPacket`;
- rastrear correlationId desde a entrada até o evento de processamento/descarte.

### 7.3 Contrato Clareira

As cópias de `ClareiraMetrics` auditadas em N01, Nexus e Next.js apresentam diferenças nos contadores obrigatórios/opcionais. O nome do tipo e a versão `1.0.0` não bastam para garantir equivalência.

Caminho de reconciliação:
1. inventariar todos os consumidores e produtores ativos;
2. publicar matriz campo-a-campo com unidades e semântica;
3. definir uma versão canônica nova (por exemplo, `2.0.0`) somente após aprovação dos owners;
4. manter adapters `1.0.0 → canonical` e `canonical → legacy` quando necessário;
5. executar contract tests por consumidor;
6. remover compatibilidade antiga apenas após telemetria demonstrar migração completa e decisão explícita dos owners.

Não alterar agora os tipos v1 existentes por substituição em massa.

### 7.4 SARA / ConnectedRuntime / SoulETR Omega

Reutilizar o ciclo SARA já definido: ingestion, audit, strategy, execution, validation e monitoring no Omega; e as fases mais amplas do RegenerativeLoop/ConnectedRuntime, incluindo persistência, snapshot e governança.

Papéis propostos:
- `sara.capabilities`: descoberta de operações disponíveis e estado de implementação;
- `sara.state`: estado operacional, sem inferir conectividade;
- `sara.audit`: auditoria sem executar regeneração;
- `sara.cycle`: ciclo completo quando solicitado e autorizado;
- `sara.regenerate`: regeneração preservando entrada/proveniência;
- `sara.trace`: recuperação de evidência correlacionada;
- `SoulETROmegaSystem`: análise meta do estado do host e relatórios de Omega, sem se tornar owner de Android.

O ciclo externo do SARA não deve executar Omega em todas as fases se a integração existente o chama uma única vez no monitoring. Preservar essa regra de não duplicação e evitar ciclos recursivos sem limite.

### 7.5 Nervo Vago Digital

O barramento interno SARA pode ser usado para sinais de prioridade e coordenação intraprocesso, respeitando a semântica best-effort. Para cruzar processos/núcleos, usar Soul Mesh e o contrato federado, não compartilhar instância de memória nem fingir entrega durável.

Mapeamento sugerido:
- prioridade vagal → prioridade de mensagem/dispatcher, se contrato suportar;
- estado de sobrecarga → backpressure/admission control;
- evento de recuperação → health/monitoring;
- correlação interna → trace/correlation propagados na fronteira Mesh;
- ausência de ACK interno → não interpretar como falha remota sem conhecer a semântica do bus.

## 8. Autorregulação, segurança e limites de ação

A autorregulação deve ser limitada e governada. O sistema pode detectar saturação, reduzir carga, pausar tarefas não críticas, aplicar circuit breaker e solicitar intervenção. Não deve ampliar privilégios, executar comandos externos, alterar configurações sensíveis ou contornar políticas por iniciativa própria.

### 8.1 Matriz de autorização

| Classe de operação | Regra |
|---|---|
| Read-only telemetry | Menor privilégio; origem/unidade obrigatórias |
| Internal scheduling | Política local, limites de recursos e auditoria |
| Inter-nucleus delegation | Owner resolvido + envelope válido + capability autorizada |
| Android settings/action | Permissão Android e confirmação exigida pelo tipo de ação |
| Shizuku/privileged operation | Bridge presente, autorização explícita, capability allowlist |
| Destructive / irreversible | Bloqueada por padrão; confirmação explícita, plano e rollback/compensação |
| Security policy change | Não autoexecutar; aprovação externa e trilha de auditoria |

### 8.2 Homeostase operacional

A homeostase pode:
- medir CPU/memória/bateria/temperatura quando APIs reais fornecem valores;
- reduzir concorrência e prioridades;
- rejeitar ou adiar tarefas não críticas;
- abrir circuit breaker;
- preservar tarefas e estado antes de reiniciar componentes;
- recuperar progressivamente após condições estáveis.

A homeostase não pode:
- converter valores normalizados em unidades físicas;
- inferir temperatura sem sensor/API;
- ocultar quedas ou erros para manter health verde;
- alterar limites permanentes sem política e aprovação;
- descartar dados silenciosamente.

### 8.3 Idempotência, retry e compensação

- Operações de leitura podem ser repetidas conforme limite de taxa.
- Operações de escrita exigem idempotency key quando houver risco de duplicação.
- Retry só é permitido para falhas classificadas como transitórias.
- Erros de autenticação/autorização/validação não devem ser repetidos cegamente.
- Circuit breaker e backoff devem respeitar deadline/TTL.
- Ações sem rollback precisam declarar irreversibilidade antes da autorização.

## 9. Observabilidade e indicadores

Indicadores mínimos por relação:
- contagem por estado;
- tempo entre estados;
- latência de transporte e latência de processamento separadas;
- taxa de aceitação, rejeição, erro, expiração e descarte;
- fila atual, capacidade, idade do item mais antigo e backpressure;
- execução concluída versus verificada;
- retries e duplicações deduplicadas;
- divergência de contrato e owner;
- freshness, unidade e origem das métricas ambientais;
- falhas de autorização e eventos de segurança.

SLOs devem ser definidos somente após baseline real. Não fixar 100 ms, 150 canais, 49 nós ou metas semelhantes como capacidade do sistema sem medição e teste no dispositivo. O número de canais, nós e frequência de homeostase são propriedades versionadas do runtime, não promessas arquiteturais.

## 10. Matriz de testes e critérios de aceitação

### 10.1 Contrato e identidade
- **REL-001:** cada capability resolve para exatamente um owner canônico.
- **REL-002:** aliases legados apontam para a mesma implementação, sem instanciar duplicata.
- **REL-003:** envelope mantém messageId, correlationId, traceId e causationId coerentes por hop.
- **REL-004:** versões incompatíveis são rejeitadas ou adaptadas explicitamente.
- **REL-005:** payload inválido não alcança handler de execução.

### 10.2 Estados e comunicação
- **REL-006:** transporte ACK não aumenta contador de execução.
- **REL-007:** application ACK não é apresentado como queue ACK.
- **REL-008:** queue ACK só ocorre após a garantia de persistência declarada.
- **REL-009:** timeout/TTL leva a estado expirado ou desconhecido, nunca sucesso implícito.
- **REL-010:** correlationId acompanha o fluxo Clareira ponta a ponta.

### 10.3 Ambiente e unidade
- **REL-011:** cada métrica física inclui fonte, unidade, instante e tipo de medição.
- **REL-012:** simulação é rotulada como simulated e não aparece como sensor real.
- **REL-013:** valor ausente permanece unknown/unmeasurable.
- **REL-014:** permissões Android são verificadas antes da ação.

### 10.4 Autorregulação e segurança
- **REL-015:** backpressure limita a admissão sem perda silenciosa.
- **REL-016:** retry não duplica ação não idempotente.
- **REL-017:** circuit breaker abre/fecha conforme política e registra evidência.
- **REL-018:** rollback/compensação é demonstrado para cada ação reversível.
- **REL-019:** operação privilegiada sem autorização é recusada.
- **REL-020:** ciclos recursivos entre SARA/Omega/Mesh são limitados por causation/parent relation e budget.

### 10.5 Fruto e aprendizagem
- **REL-021:** cada resultado possui proveniência e método de verificação.
- **REL-022:** fruto não promove automaticamente capability, regra ou owner.
- **REL-023:** promoção exige revisão CC–RO, testes, compatibilidade e aprovação do owner.
- **REL-024:** feedback é devolvido ao contexto e às relações afetadas sem sobrescrever a origem.
- **REL-025:** uma melhoria preserva os testes e contratos anteriores.

## 11. Plano de incorporação incremental

### Fase 0 — Baseline e inventário (somente leitura)
- Congelar SHAs e owners dos arquivos examinados.
- Enumerar produtores/consumidores ClareiraPacket e ClareiraMetrics.
- Mapear envelopes Mesh, Fusion e SARA federation.
- Localizar consumidores reais de filas e semântica dos ACKs.
- Saída: matriz de autoridade, contratos e lacunas.

**Gate:** nenhum contrato canônico novo antes do inventário.

### Fase 1 — Contrato relacional mínimo
- Definir payload de relação sem duplicar IDs/envelope.
- Mapear estados para envelopes/eventos existentes.
- Definir proveniência, fonte/unidade e semântica ACK.
- Publicar exemplos e testes de schema.

**Gate:** contract tests passam para N01 e pelo menos um consumidor SARA, sem alterar owners.

### Fase 2 — Instrumentação N01/Clareira
- Instrumentar estados reais da rota HTTP e da bridge local.
- Tornar a fila ingress-only explicitamente observável ou implementar consumer sob N01.
- Adicionar correlação e contabilidade sem perdas silenciosas.
- Reconciliar versões Clareira por adapters.

**Gate:** teste E2E prova entrada → processamento → resultado → verificação, ou a rota permanece rotulada ingress-only.

### Fase 3 — Federação SARA
- Mapear relação para operações SARA existentes.
- Preservar uma execução Omega por ciclo externo conforme ConnectedRuntime.
- Propagar trace/provenance/causation.
- Registrar findings e frutos no owner correto.

**Gate:** SARA retorna relatório verificável sem duplicar execução ou capability.

### Fase 4 — Ambiente Android e autorregulação
- Validar adapters Android e permissões em dispositivo.
- Distinguir telemetria real, estimada e simulada.
- Ativar backpressure e homeostase sob limites conservadores.
- Testar interrupção, retomada e rollback.

**Gate:** testes em dispositivo real, com logs, versão, permissões e métricas de energia/latência.

### Fase 5 — Aprendizagem governada
- Agregar evidências e padrões.
- Sugerir mudanças, sem auto-promover.
- Comparar baseline antes/depois.
- Promover somente com revisão, testes e aprovação dos owners.

**Gate:** melhoria mensurável, reproduzível, reversível ou com compensação documentada.

## 12. Riscos e antipatrones a prevenir

| Risco | Prevenção |
|---|---|
| Segundo Mesh ou segundo barramento | Reutilizar owners e transportes existentes |
| Confundir ACK com execução | Máquina de estados explícita |
| Contratos homônimos divergentes | Schema registry/matriz e adapters |
| Fila sem consumidor | Métrica ingress-only e teste de drain |
| Simulação tratada como hardware | Proveniência sourceKind + unidade |
| Self-awareness antropomorfizada | Limitar a introspecção operacional |
| Autorregulação com privilégios excessivos | Allowlist, least privilege e aprovação |
| Aprendizagem que altera regra sozinha | Promoção governada |
| Ciclo infinito entre Mesh/SARA/Omega | causationId, parentRelationId, depth/budget |
| Migração que quebra legado | Compatibilidade aditiva e rollback |
| SLO arbitrário | Baseline e teste real antes de metas |
| Métrica verde apesar de perda | Contabilização de drops, expirations e unknown |

## 13. Relação com a Escada Cumulativa e a Vacina Recursiva

Cada nova camada deve herdar os contratos válidos anteriores. Ao elevar a complexidade:
1. registrar a fonte e a versão do fundamento;
2. identificar relações novas e afetadas;
3. verificar se a comunicação continua semanticamente válida;
4. observar efeitos no ambiente, nos pares e no próprio componente;
5. registrar frutos e efeitos adversos;
6. retornar aos fundamentos para confirmar que continuam íntegros;
7. corrigir no owner correto, sem apagar genealogia.

A Vacina Recursiva também se aplica à própria arquitetura relacional: cada integração deve ser auditada como uma relação, incluindo sua autoridade, proveniência, canal, efeito e capacidade de recuperação.

## 14. Decisões pendentes — não assumir silenciosamente

1. Qual repositório será o owner definitivo do schema compartilhado de relação (N01 Mesh ou contrato federado dedicado)?
2. Se a fila HTTP Clareira deve permanecer ingress-only ou ganhar consumer N01.
3. Qual versão de `ClareiraMetrics` será a canônica e quais adapters serão mantidos.
4. Quais eventos precisam de entrega durável versus best-effort.
5. Quais ações Android podem ser automáticas e quais exigem confirmação humana.
6. Onde persistir ledger de relações e por quanto tempo, respeitando privacidade e custo.
7. Quais SLOs serão definidos após baseline de dispositivos reais.

Estas decisões devem ser resolvidas por evidência e owners; não são preenchidas por inferência neste documento.

## 15. Evidências consultadas e limites desta revisão

Fontes de código consultadas em `main`:
- `divibisoul/Orquestrador-/soul-capability-authority.json`
- `divibisoul/aeternum-core-29/docs/SOUL-CAPABILITY-MASTER-MAP.md`
- `divibisoul/aeternum-core-29/MESH_STATUS.md`
- `divibisoul/aeternum-core-29/src/core/mesh/SoulMeshRuntime.ts`
- `divibisoul/aeternum-core-29/src/core/mesh/TransportRegistry.ts`
- `divibisoul/aeternum-core-29/src/core/neural/ClareiraBridge.ts`
- `divibisoul/aeternum-core-29/scripts/soul-mesh-server.mjs`
- `divibisoul/aeternum-core-29/shared/clareira-contract.ts`
- `divibisoul/SARA/src/sara/omega/system.py`
- `divibisoul/SARA/src/sara/core/connected_runtime.py`
- `divibisoul/SARA/src/sara/infra/nervo_vago.py`
- `divibisoul/SARA/src/sara/meta/soul_federation.py`

Limites:
- Esta alteração é documentação arquitetural proposta.
- Nenhum runtime foi executado nesta revisão.
- Nenhum build, teste unitário, teste de contrato, CI, teste Android ou deploy foi executado.
- A existência dos arquivos não prova disponibilidade em produção.
- A auditoria de consumidores de fila foi limitada ao código pesquisado; ausência de achado local não prova ausência em todos os processos externos.

## 16. Critério de incorporação ao SOUL

Esta proposta pode ser considerada pronta para revisão arquitetural quando:
- owners confirmarem a matriz de autoridade;
- contratos existentes forem mapeados campo-a-campo;
- os estados de relação forem reconciliados com o envelope canônico;
- a semântica de ACK e persistência estiver documentada;
- testes de contrato forem aprovados;
- nenhum núcleo especializado tiver sido duplicado;
- a rota Clareira ingress-only estiver claramente delimitada ou tiver E2E demonstrado;
- SARA mantiver sua execução e proveniência sem duplicação;
- o plano de rollback estiver validado.

**Estado final desta versão:** design aditivo pronto para revisão, não aprovado como contrato executável e não implantado em runtime.


## 17. Relação com o catálogo semântico CC–RO de manifestações

A arquitetura relacional do SOUL recebe uma sobreposição semântica/documental complementar: [CCRO-MANIFESTATIONS-21-35-OVERLAY-2026-12-26.md](https://github.com/divibisoul/campo-da-compreensao-regra-de-ouro/blob/ccro/rg00-radial-expansion-cycle-20261225/docs/CCRO-MANIFESTATIONS-21-35-OVERLAY-2026-12-26.md).

A auditoria encontrou no corpus CC–RO RG-103 (definição de Avatar), RG-44 (distinção entre Avatar, divindade, coluna e arquétipo), RG-149 (distinção de categorias por tradição) e `data/manifestations.v1.json` (registros separados de avatares vaiṣṇavas, manifestações śaivas e colunas). A nova perspectiva 21–35 deve ser representada como camada de proveniência/interpretação que referencia identidades existentes, não como quinze novas capabilities.

**Fronteira:** o corpus semântico CC–RO é responsável pela genealogia, categorias, fontes e interpretações. N01/Mesh só transportará referências a esses registros se um contrato de integração for aprovado. Não há equivalência um-para-um entre figura religiosa e módulo de software; analogias como sustentação, resgate, limite, reparação ou palavra são hipóteses de capacidade a verificar nos owners.

A Escada de Jacó permanece cumulativa, com um degrau por vez. A numeração 21–35 é uma perspectiva complementar e não pré-preenche degraus futuros. Nenhum runtime, regra canônica ou capability foi alterado por esta seção.


### 17.1 Primeiro avanço verificável dos critérios REL

O comando já existente `mesh:contract:check` chama `scripts/soul-mesh-contract-check.mjs`. Esse script recebeu guardas estáticas de regressão associadas a:
- **REL-006 (parcial / semântica da rota HTTP):** a rota Clareira explicita `ingressOnly: true` e não apresenta o ACK de aceitação como contador de processamento;
- **REL-010 (parcial / correlação da rota HTTP):** a resposta de aceitação preserva o `correlationId` do pacote.

As guardas são verificações estáticas do código-fonte; não substituem teste de integração, não provam ausência de consumidor externo e não validam o processamento E2E. O arquivo foi recuperado após gravação e os padrões foram confrontados com o servidor N01 recuperado; todos os seis predicados de consistência usados nesta revisão retornaram verdadeiro. **O comando Node, a suíte completa, CI e runtime ainda não foram executados nesta sessão.**

Os outros critérios REL-001..REL-025 permanecem pendentes de mapeamento para testes adequados, com distinção entre testes estáticos, unitários, contratuais, integração federada e validação em dispositivo.
