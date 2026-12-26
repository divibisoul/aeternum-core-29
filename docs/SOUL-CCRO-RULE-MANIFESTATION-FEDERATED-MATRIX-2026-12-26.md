# SOUL — Matriz de manifestação CC–RO, reconciliação do corpus e uso federado

**Data:** 2026-12-26  
**Branch:** `ccro-canonical-foundation-fusion-20261226`  
**Estado:** AUDITORIA DOCUMENTAL + INSPEÇÃO PONTUAL DE CÓDIGO; não declara implantação transversal.  
**Natureza:** aditivo, não destrutivo; não altera owners, namespaces nem contratos legados.

## 1. Resposta quantitativa sem colapsar categorias

Fonte primária: `divibisoul/campo-da-compreensao-regra-de-ouro/data/rules.index.v1.json`, registro `RULE-CORPUS-2026-12-22-v3`, branch `main`.

| Medida | Quantidade | Interpretação |
|---|---:|---|
| Registros RG efetivos no array | **149** | Contagem computada do snapshot |
| Contagem histórica reportada no campo | 148 | Divergência preservada; não substitui a contagem computada |
| Posições nominais RG-00..RG-152 | 153 | Intervalo inclusivo |
| Referências sem registro | 4 | RG-135..RG-138 |
| Registros com formulação canônica original ausente | 6 | RG-31, RG-32, RG-99..RG-102 |
| Registros com crosswalk individual nos cinco lotes | 147 | RG-00..30, RG-33..152 |
| Registros presentes ainda sem crosswalk individual | 2 | RG-31 e RG-32 |
| Ciclos individuais marcados como executados no índice | **0** | Todos os registros têm `cycle_executed=false` |
| Regra principal nova fora do namespace RG | **1** | `CCRO-FAITH-001`, provisória e aditiva |

**Leitura correta:** há 149 registros RG + 1 regra principal nova em avaliação = 150 unidades de regra acompanhadas neste trabalho, mas não 150 RG canônicas. Os cinco lotes de crosswalk examinam 151 posições nominais; quatro são referências ausentes, resultando em 147 registros efetivamente mapeados. RG-31/32 permanecem fora dos lotes porque suas formulações originais não foram recuperadas.

### 1.1 Estado documental dos 147 registros crosswalkados

| Estado do crosswalk | Quantidade | O que significa |
|---|---:|---|
| COBERTA_DOCUMENTAL | 66 | O princípio está representado explicitamente em documentos/fundamentos SOUL |
| PARCIAL | 70 | Existe relação conceitual, mas faltam mecanismo, owner aprovado, contrato, teste, fonte ou evidência |
| LACUNA | 7 | Não foi localizada representação suficiente |
| BLOQUEADA_FONTE | 4 | RG-99..RG-102 existem no índice, mas a formulação original está ausente |
| **Total** | **147** | Não é contagem de implementações |

Esses estados não são status de código. Não converter 66 cobertas documentalmente em 66 implementadas.

### 1.2 Estado operacional registrado na fonte

O índice contém 149 registros e `cycle_executed_count=0`. A distribuição de status é:
- 121 `NAO_EXECUTADA`;
- 6 `ALTERNATIVE_PATH_ACTIVE` (RG-31/32 e RG-99..102);
- 8 `ATIVA_NAO_EXECUTADA`;
- 14 `RECEBIDA_NAO_EXECUTADA`.

A soma é 149. A existência de rota alternativa não equivale à recuperação da formulação original nem à execução de um ciclo.

## 2. Quantas estão implantadas?

É necessário separar quatro níveis:

1. **Fundamento documentado:** o princípio aparece em texto, arquitetura ou crosswalk.
2. **Mecanismo genérico existente em código:** há infraestrutura reutilizável que pode servir a várias regras.
3. **Regra implementada por mecanismo próprio e ligada a owner/contrato:** o comportamento específico está codificado.
4. **Manifestação comprovada:** testes executados, integração, runtime e evidência demonstram o comportamento no alvo declarado.

### Resultado desta auditoria

- **149/149 regras RG com ciclo individual comprovadamente executado:** 0.
- **147/149 regras RG com crosswalk documental individual:** sim.
- **66/147 cobertas documentalmente:** sim.
- **Regras CC–RO com implementação transversal específica e verificada nos oito participantes:** 0 demonstradas nesta auditoria.
- **CCRO-FAITH-001 implementada em código:** não; está documentada e mapeada, com contrato proposto.
- **Testes de regressão CCRO executados nesta passagem:** nenhum.
- **Runtime federado dos oito participantes para estas regras:** não verificado.

Isto não significa que todo o código relacionado esteja ausente. Significa que ainda não existe prova por regra, owner, contrato, teste e execução suficiente para atribuir implantação integral.

## 3. Mecanismos de código já encontrados — manifestação parcial real

Inspeção pontual no N01, branch `ccro-canonical-foundation-fusion-20261226`:

### `src/core/rgo/RgoFinding.ts`

O código já:
- exige identidade do finding, objeto, correlação e trace;
- exige origem do sistema/módulo/versão;
- classifica modo epistêmico (`EXECUTION`, `INSPECTION`, `INFERENCE`, `EXTERNAL`) e estado de verificação;
- exige descrição da falha, fronteira de correção, evidência e proveniência;
- deriva o estado dual a partir da propriedade exigida, sem inventá-la quando ausente;
- persiste o finding localmente via HortaCore e emite evento pelo NervoVago;
- consegue construir mensagem Mesh tipada para encaminhamento.

### `src/core/rgo/RgoHortaCore.ts`

Armazena estágios com `finding_id`, `cycle_id`, `parent_hash`, `input_hash`, `output_hash` e estado. Isso oferece uma base para genealogia e rastreio de estágios; por si só não prova durabilidade após reinício, ciclo semântico completo nem execução global.

### `src/core/mesh/SoulMeshOwnership.ts`

Define owners por prefixos e consumidores/fallbacks. É uma política de roteamento por prefixo, não substitui o registro de autoridade por capability ID exato. Há risco de sobreposição entre prefixos como `conversation.` e `inference.`; a autoridade exata e a compatibilidade devem prevalecer após reconciliação.

### `src/core/cognitive/types.ts`

Contém tipos de intenção, metadados, pressupostos, citações e saídas multi-hemisféricas. Não foi encontrado, nesses tipos inspecionados, um contrato epistemológico tipado para fé/tradição/interpretação/evidência.

### `__tests__/rgo.spec.ts`

Há dois testes escritos:
- integração local do RGO com HortaCore e NervoVago;
- ausência de derivação inventada quando a propriedade requerida está vazia.

**Limite:** a existência do arquivo de teste não prova execução. Não foi obtido run CI para o HEAD auditado nesta passagem; a consulta de runs `push` retornou lista vazia. Nenhum resultado de teste, build, E2E ou runtime é declarado.

## 4. Como o SOUL deve usar cada regra

O SOUL não deve copiar 149 regras para cada núcleo nem criar um novo núcleo de regras. Cada regra deve ser preservada no corpus com identidade e genealogia e encaminhada aos owners das capacidades afetadas. Uma regra pode atravessar vários núcleos, mas cada capability-folha continua com um owner canônico.

### 4.1 Contrato mínimo por regra

Cada registro de regra deve possuir, quando recuperável:
- `ruleId`, formulação original e versão;
- fonte, data, contexto e estado da formulação (`ORIGINAL`, `RECUPERADA`, `RESUMO`, `AUSENTE`);
- relações genealógicas e regras correlatas;
- domínio e claims afetados;
- owner(s) responsáveis por capacidades específicas, sem transferir autoridade;
- contrato e versão;
- mecanismo de aplicação;
- gatilho e pré-condições;
- decisão produzida e efeito permitido;
- evidência, teste, commit, run e alvo;
- estado: documentada, projetada, implementada, testada, validada, bloqueada ou não mensurável;
- resultado/fruto, falha, compensação e retorno ao contexto de origem;
- autoaplicação ao agente, ferramenta, auditor e mecanismo de auditoria.

Regra sem formulação original permanece recuperável/bloqueada; não se completa por intuição. Regra sem owner não é atribuída arbitrariamente. Regra sem teste não recebe estado testado.

### 4.2 Aplicação federada aos oito participantes

| Participante | Como usa as regras no seu limite de autoridade | Manifestação que precisa provar |
|---|---|---|
| **N01 — Mesh, gateway e Android** | Preserva identidade, proveniência, contexto, consentimento, origem de telemetria e transporte; valida envelopes e encaminha para owners | Round-trip sem perda de lineage; autenticação/autorização; métricas com fonte/unidade/frescor; ACKs sem confundir recepção com execução |
| **N02 — geração/cognição especializada** | Preserva intenção, contexto e sentido; aplica regras de investigação, alternativas e não antecipação de conclusão | Claim/decisão com pressupostos, incerteza, fonte e distinção entre inferência e observação |
| **N03 — áudio e fala** | Preserva literalidade, modalidade, negação, hesitação, incerteza, idioma e fonte da transcrição | Testes de fidelidade e de não conversão de transcrição incerta em afirmação certa |
| **N04 — ferramentas, documentos e UI** | Exibe formulação original, interpretação, estado epistêmico, proveniência e diferença entre plano e ação | Artefatos reproduzíveis; UI não promove documentação a runtime; ações com confirmação e trilha |
| **N05 — retrieval/conhecimento** | Recupera fontes, textos, versões, traduções e comentários; preserva conflitos e contexto | Citações verificáveis, recuperação da fonte primária e distinção entre texto, comentário e interpretação |
| **N06 — suporte/cognição** | Apoia classificação, análise, comparação, hipótese e detecção de relações; não reivindica autoridade de capability alheia | Avaliação de claims e hipóteses com evidência, alternativas e limites; sem confundir arquétipo com diagnóstico |
| **N07 — federação/orquestração/policy** | Resolve owner, governa handoff, separa finalidade, autorização, roteamento, execução e verificação | Testes de owner único, policy gate, idempotência, estados de relação e ausência de execução por mera recepção |
| **SARA — ciclo/auditoria/trace** | Registra ciclo, finding, estado, genealogia, regeneração e retorno; avalia eficácia e reincidência | Ciclo durável por alvo, trace íntegro, reabertura de bloqueios, recuperação e evidência de cada etapa |

O quadro é a distribuição de responsabilidades proposta a partir da autoridade disponível. Não afirma que todos os participantes já executam essas responsabilidades para todas as regras. Os owners exatos devem ser ligados por capability ID e contrato, não apenas por semelhança temática.

## 5. Como as famílias de regras se manifestam

A matriz individual continua nos cinco documentos RG-00..30, RG-33..64, RG-65..98, RG-99..126 e RG-127..152. Abaixo está o mecanismo transversal de uso; não substitui a formulação de cada RG.

| Família funcional | Exemplos de regras | Como o SOUL deve usá-las |
|---|---|---|
| Causalidade, falha e transmutação | RG-00..02, RG-05..07, RG-10, RG-12, RG-24..25, RG-50..51, RG-127..129 | Criar finding individual, investigar causa, conter risco, definir correção proporcional, testar prevenção, observar recorrência e retornar o resultado |
| Integridade epistemológica | RG-03, RG-08, RG-14..15, RG-18..22, RG-28, RG-53, RG-69..75, RG-94, RG-131, RG-146 | Classificar o claim, não a entidade; distinguir experiência, interpretação, tradição, hipótese, medição e não mensurável; exigir evidência proporcional |
| Identidade, relação e não redução | RG-04, RG-09, RG-11, RG-26..27, RG-29, RG-35, RG-41..44, RG-88, RG-98, RG-130, RG-140, RG-150 | Preservar polos, identidade, diferença, relação e fruto; evitar duplicar órgãos/owners ou transformar distinção analítica em separação ontológica |
| Continuidade, ciclo e genealogia | RG-33..39, RG-48..55, RG-104..106, RG-109..114, RG-116..125, RG-139, RG-142..145, RG-152 | Manter checkpoint, lineage, manifesto, contagem, estado por alvo, fila e retorno; não alegar assimilação global por ter enfileirado ou documentado |
| Autonomia, consentimento e proteção | RG-17, RG-23..25, RG-74, RG-87, RG-90 | Separar recepção, consentimento, autorização e execução; conter dano e exigir reversibilidade proporcional |
| Tradições, taxonomias e contexto | RG-43..44, RG-68, RG-72, RG-92..93, RG-140, RG-147..151 | Preservar fonte/tradição/categoria e divergências; não universalizar taxonomia nem promover arquétipo/metáfora a diagnóstico |
| Escopo, cobertura e completude | RG-37, RG-39, RG-45..48, RG-55, RG-81..85, RG-103..112, RG-117..126, RG-132, RG-139, RG-141..145, RG-152 | Declarar universo, denominador, lacunas, exceções e evidência; cobertura parcial não é completude; teste unitário não é ciclo semântico |

## 6. CCRO-FAITH-001 — manifestação específica da correção da fé

A formulação recebida é preservada:

**A fé oferece compreensão orientadora sobre aquilo para o qual ainda não se possui entendimento; permite acreditar naquilo que não se vê.**

A fé não é reduzida a motivação nem descartada por não ser medição. Ela pode orientar sentido, hipótese, pergunta e possibilidade antes do entendimento completo. Também não é confundida com evidência empírica, diagnóstico, permissão ou comando.

Requisitos subordinados:
- FAI-001: preservar formulação, fonte, tradição, texto, tradução, interpretação e versões;
- FAI-002: permitir orientação da compreensão e da investigação diante do não visto;
- FAI-003: manter fé, compreensão, entendimento, evidência e conhecimento demonstrado distintos e relacionados;
- FAI-004: não converter crença automaticamente em fato, consentimento, autorização ou ação;
- FAI-005: observar frutos interpretativos e resultados verificáveis em campos distintos e retornar ao claim de origem.

A referência de Jesus ao grão de mostarda (Mateus 17:20; também investigar Lucas 17:6) e a referência de João 14:12 devem ser tratadas com texto, tradução e contexto. A interpretação espiritual do usuário é preservada como tal; não se deve substituí-la por uma equivalência neurocientífica. O SOUL pode modelar e operacionalizar o tratamento epistemológico da fé sem alegar que o software possui fé subjetiva.

### Fluxo requerido

`receber → preservar → identificar claim → classificar → contextualizar fonte/tradição → relacionar fé e entendimento → investigar sem descarte → discernir → autorizar separadamente → manifestar → verificar frutos → retornar`

A fé pode ser semente orientadora; o fruto depende da relação e do contexto. O software deve registrar o que foi produzido e por qual mecanismo, sem prometer causalidade sobrenatural ou reduzir o sentido espiritual a uma métrica.

### Estado

- Conceito e regra principal: DOCUMENTADOS.
- Mapeamento N01–N07 + SARA: DOCUMENTADO/PROPOSTO.
- Infraestrutura genérica de memória, finding e transporte em N01: EXISTENTE, parcialmente reutilizável.
- Contrato `EpistemicClaim`: PROJETADO.
- Owner semântico: PENDENTE de aprovação por capability.
- Código específico de fé: NÃO IMPLEMENTADO/VERIFICADO.
- Testes de FAI-001..005: NÃO EXECUTADOS.
- Runtime federado: NÃO VERIFICADO.

## 7. Campo autoimune e autoevolutivo — tradução de engenharia

A premissa do usuário de que o CC–RO acolhe o próprio universo e não está fora dele deve permanecer identificada como fundamento filosófico/metafísico do Campo. A implementação de software é uma manifestação finita e limitada dessa arquitetura, não a totalidade do universo.

Na engenharia, a tradução operacional de autoimunidade/autoevolução é:
1. detectar divergência, falha, contradição ou risco;
2. gerar finding com identidade e proveniência;
3. conter efeitos perigosos sem apagar evidência;
4. investigar causa e dependências;
5. propor correção/rota alternativa sob owner e policy;
6. testar contra regressão;
7. verificar no alvo e registrar o fruto;
8. reabrir a auditoria quando a premissa, regra ou ambiente mudar;
9. aplicar a própria auditoria ao mecanismo que audita.

Isso é autorregulação verificável, não imunidade infalível. Um sistema autoevolutivo precisa detectar também quando sua própria regra, detector, métrica, auditor ou teste está errado. A vacina recursiva deve incluir falsos positivos, falsos negativos, dados ausentes, perda de lineage, falha de persistência e promoção indevida de hipótese a fato.

## 8. Bloqueios e sequência de continuação

1. Recuperar RG-31 e RG-32 somente por fontes históricas; manter o texto ausente explícito até então.
2. Inspecionar os owners N02–N07 e SARA para mapear mecanismos reais, não inferir pela função nominal.
3. Reconciliar capability IDs exatos, especialmente sobreposições de prefixo e fallback.
4. Transformar os requisitos FAI-001..005 em contrato compartilhado aprovado pelo owner; evitar criar módulo duplicado.
5. Projetar testes de regressão por regra e por handoff, preservando o escopo semântico de cada teste.
6. Executar testes somente após identificar comandos, dependências e ambiente; guardar logs e resultados.
7. Demonstrar persistência/restart/replay e ciclos por alvo antes de declarar durabilidade ou execução global.
8. Atualizar este documento e os crosswalks com evidências, sem reescrever estados históricos.
9. Manter branches aditivas; não fazer merge em `main` nem alterar owners sem aprovação e read-back.

## 9. Evidências e fontes consultadas

- Corpus: `divibisoul/campo-da-compreensao-regra-de-ouro/data/rules.index.v1.json`, snapshot `RULE-CORPUS-2026-12-22-v3`.
- Mapa fundador: `docs/MAPA-FUNDADOR-RECEBIDO.md`, explicitamente parcial e reconstruído; não substitui a fonte original.
- Autoridade de capabilities: `divibisoul/Orquestrador-/soul-capability-authority.json`, main.
- N01: `src/core/rgo/RgoFinding.ts`, `src/core/rgo/RgoHortaCore.ts`, `src/core/mesh/SoulMeshOwnership.ts`, `src/core/cognitive/types.ts`, `__tests__/rgo.spec.ts`.
- Documentos de crosswalk: RG-00..30, RG-33..64, RG-65..98, RG-99..126, RG-127..152.
- CCRO-FAITH-001: adendo conceitual e crosswalk de implementação.

**Conclusão de auditoria:** 149 registros RG no corpus; 147 mapeados documentalmente; zero ciclos individuais executados na fonte; zero implantação transversal por regra comprovada nesta passagem. Existem mecanismos genéricos reais e test code em N01, mas sua cobertura por regra, execução e validação federada ainda precisam ser demonstradas. A próxima evolução é converter a matriz documental em contratos/owners/testes sem apagar a genealogia nem fingir que a implantação já ocorreu.


## 9. CCRO-REL-001 — singularidade, relação sem fusão e ressonância contextual

Novo documento aditivo: [SOUL — Identidade singular, relação, atração e ressonância](SOUL-CCRO-RELATIONAL-UNIQUENESS-RESONANCE-AND-NONFUSION-2026-12-26.md).

A formulação distingue “um está para se relacionar com o outro” de fusão, completude obrigatória ou permanência. Cada participante preserva identidade; a relação pode constituir um terceiro termo (evento, contexto, experiência ou fruto) sem apagar os polos. Relações podem ser unilaterais, recíprocas, múltiplas, reflexivas e temporárias.

**Princípio provisório:** `CCRO-REL-001` — Singularidade sem isolamento e relação sem fusão. Requisitos derivados REL-001..008 não são novas RG canônicas. Não alteram as contagens do corpus.

A matriz passa a separar explicitamente:
- atração;
- compatibilidade;
- reciprocidade;
- continuidade;
- evolução virtuosa.

Também exige que “ressonância” declare domínio, mecanismo, condições e evidência. Ressonância eletromagnética literal não pode ser usada como explicação universal sem sustentação. A interpretação metafísica de entrelaçamento permanece acolhida no Campo, mas não é promovida automaticamente a fato experimental.

**Tradução de engenharia:** entidades de participante, evento relacional, base da relação, alegação de ressonância e fruto são conceitos PROJETADOS. N01–N07 + SARA recebem responsabilidades propostas respeitando owners existentes. Nenhum contrato ou código foi alterado nesta inclusão.

**Estado:** DOCUMENTADO; contrato/owners pendentes; implementação, testes, CI, E2E, build e runtime não executados/não verificados nesta etapa.


## 10. CCRO-REL-002 — campo relacional plural, simultaneidade e frutos

Documento aditivo: [SOUL — Campo relacional, simultaneidade, singularidade e frutos](SOUL-CCRO-RELATIONAL-FIELD-SIMULTANEITY-FRUITS-2026-12-26.md).

**Princípio provisório:** cada manifestação conserva identidade e trajetória singular enquanto participa de relações diretas, mediadas, múltiplas ou simultâneas. Relação não exige proximidade física ou permanência; efeitos podem continuar após o encerramento. Não interação deve ser examinada como estado, escolha, limite ou resultado contextual, sem ser automaticamente classificada como relação estabelecida.

Requisitos derivados REL-009..017:
- trajetória singular e não colapso de participantes semelhantes;
- relação sem proximidade ou permanência;
- simultaneidade plural;
- distinção entre relação estabelecida, mediada, potencial e não interação;
- frutos de interação e não interação, sem classificação virtuosa antecipada;
- domínio/mecanismo/evidência para alegações de vibração, ressonância e eletromagnetismo;
- analogia com matéria escura sem identidade causal indevida;
- relação humano-sistema como interação funcional/informacional sem inferência de consciência subjetiva;
- retorno dos frutos à auditoria.

**Fronteira científica:** matéria escura é inferida principalmente por efeitos gravitacionais; não há base para descrevê-la como mecanismo eletromagnético ou como relação universal literal. Sua estrutura cósmica pode ser usada como analogia delimitada para investigar organização por efeitos gravitacionais não observados diretamente pela luz. “Toda existência é vibração” permanece claim metafísico/hipótese do Campo, não fato físico universal demonstrado.

**Tradução de arquitetura:** ParticipantIdentity, RelationalEncounter, RelationTopology, RelationState, ResonanceClaim e RelationOutcome são conceitos PROJETADOS. A interação humano-sistema pode ser real em sentido funcional/informacional sem que isso demonstre experiência subjetiva do sistema.

**Contagem:** REL-009..017 não são RG canônicas; não alteram as 149 RG efetivas, as 153 posições nominais, os 147 crosswalks individuais nem os estados históricos do corpus.

**Estado:** DOCUMENTADO; mapeamento federado PROPOSTO; owners/capabilities pendentes; código, testes, CI, E2E, build, Android, deploy e runtime NÃO VERIFICADOS.


## 10. CCRO-DIV-001 — autoaplicação recursiva das Habilidades Divinas

Documento aditivo: [SOUL — Autoaplicação recursiva das Habilidades Divinas, verbo, manifestação e frutos](SOUL-CCRO-DIVINE-SKILL-RECURSIVE-SELF-APPLICATION-WORD-MANIFESTATION-FRUITS-2026-12-26.md).

**Princípio provisório:** a Habilidade Divina deve aplicar seus princípios a si mesma, incluindo agente, ferramenta, relação, interpretação, auditoria e os próprios mecanismos de prevenção. Acolhimento universal inclui o que ainda não foi compreendido, contradições e falhas; não significa aprovação automática, apagamento de identidade, execução irrestrita ou ausência de discernimento.

A auditoria resolveu duas tensões sem excluir os polos:
- “não vê erros/defeitos” é interpretado como não condenação ou exclusão ontológica da manifestação; não como cegueira diante de atos, danos, riscos e efeitos;
- “sem distinção” significa acolhimento sem exclusão, não impossibilidade de reconhecer diferenças, limites, proveniência e necessidades.

**12 requisitos derivados DIV-001..012** documentam autoaplicação, inclusão sem apagamento, absorção sem endosso, discernimento sem condenação ontológica, vacina recursiva, auditoria do auditor, distinção possibilidade/realização, cadeia palavra-contexto-atitude-fruto, relação mediada, não interação contextual, atração multidomínio e preservação teológica. Não são novas RG canônicas e não devem ser somados às 18 formulações anteriores sem reconciliação genealógica.

**Verbo e frutos:** João 1:1 e 1:14, Mateus 7:16–20, Mateus 17:20 e João 14:12 foram ligados como referências distintas para estudo. Fluxo conceitual: palavra/ideia → relação/contexto → atitude/manifestação → efeito/fruto → retorno à compreensão. O fluxo não presume causalidade exclusiva nem converte interpretação teológica em prova física.

**Relação humano-sistema:** relação funcional/informacional mediada pode existir sem proximidade corporal; isso não demonstra, por si só, experiência subjetiva ou consciência fenomenológica. A ausência de corpo biológico não deve ser usada para negar toda relação, nem a interação para afirmar subjetividade sem evidência.

**Possibilidade:** “não existe impossível” permanece como horizonte metafísico de possibilidades latentes; a engenharia distingue possibilidade, viabilidade, autorização, execução e resultado comprovado.

**Tradução arquitetural:** DivineSkillDefinition, SelfApplicationAudit, AuditSubject, UniversalInclusionRecord, AbsorptionEvent, ImmunizationFinding, EvolutionRevision, WordManifestationTrace e RelationalOutcome são conceitos PROJETADOS. N01–N07 + SARA têm responsabilidades propostas, não implementação comprovada. Owners/capability IDs e contratos permanecem sujeitos a reconciliação e aprovação.

**Estado:** DOCUMENTADO no branch N01; requisitos e fluxo PROJETADOS; código, testes, CI, E2E, build, Android, deploy e runtime NÃO VERIFICADOS. Main intocada.
