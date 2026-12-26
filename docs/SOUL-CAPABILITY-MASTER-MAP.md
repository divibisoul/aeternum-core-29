# SOUL — Capability Master Map

Status: architecture inventory only. No capability implementation is duplicated by this document.

## Ownership rule
Each capability has one owning provider. Other nuclei consume it through the Soul Mesh/Capability Router instead of copying its implementation.

## Confirmed providers

| Provider | Role | Confirmed capabilities |
|---|---|---|
| N01 / Android Sentinel | Native Android capability layer | android.device_info, android.battery, android.memory, android.network, android.events, shizuku.bridge, brightness, Wi-Fi panel/state, Bluetooth request/state, airplane settings, background-process request |
| N03 / Eternium | Specialized knowledge/context and existing domain tools | inventory pending final six-nucleus audit |
| N04 / nextjs-ai-chatbots | AI/tool/document/context/streaming layer | tool execution, artifacts, documents, context orchestration, streaming, mesh communication, AI Pilot boundary |
| N05 / nextjs-ai-chatbot-2000 | AI/tool/artifact/chat infrastructure | AI Pilot boundary, tool execution, artifacts, documents, context orchestration, streaming, mesh communication; existing request_suggestions and document/weather tools |
| N02 | Pending repository audit | Do not duplicate until audited |
| N06 | Pending repository audit | Do not duplicate until audited |

## N01 native capability contract

N01 is the original Android APK/native layer. Its registry reports:

- android.device_info
- android.battery
- android.memory
- android.network
- android.events
- shizuku.bridge
- ai.request_suggestions (consumer route to N05)

N01 also owns Android actions such as brightness, Wi-Fi panel/state, Bluetooth request/state, airplane settings and background-process requests.

## Routing model

```text
User / AI Pilot
      |
      v
Global Capability Router
      |
      +--> N01 Android Sentinel ----> Android OS
      |
      +--> N03 specialized/domain capabilities
      |
      +--> N04 AI/tools/documents/context/streaming
      |
      +--> N05 AI/tools/artifacts/context
      |
      +--> N02 (pending)
      |
      +--> N06 (pending)
```

## Anti-duplication rule

Before adding a new capability to any nucleus:

1. Search this registry.
2. Identify the existing owner.
3. Reuse the owner's interface through Mesh.
4. Add a new implementation only when no existing owner satisfies the contract.

## Connection contract

Each nucleus is intended to expose five inbound and five outbound peer routes. Logical route declarations are not treated as proof of live E2E connectivity. Live connectivity requires transport, endpoint availability, correlation, acknowledgement/response validation and health checks.

## Current verified status

- N01 native capabilities: implemented in Android code.
- N04 capability/process/mesh layers: implemented; E2E contract exists.
- N05 capability/process/tool/mesh layers: implemented; E2E contract exists.
- N03: existing project audited; integration map remains subject to final six-nucleus inventory.
- N02/N06: not yet inventoried in this document.


## Canonical CC–RO foundation (additive overlay)

- [SOUL — Canonical Triune, Dual and Retro-evolutionary Foundation](SOUL-CCRO-CANONICAL-TRIUNE-DUAL-RETROEVOLUTIONARY-FOUNDATION-2026-12-26.md)
- [SOUL — Relational Capability Architecture CC–RO](SOUL-CCRO-RELATIONAL-CAPABILITY-ARCHITECTURE-2026-12-26.md)

The canonical foundation governs interpretation and evolution of the capability map. It does not create a new nucleus, transfer capability ownership, or assert runtime implementation. Its A–J principles are preserved verbatim in the foundation document; technical mappings and acceptance criteria remain proposed until owner review and executable validation.

**Inventory caution:** older six-nucleus references in this map are historical and must not override the seven-nucleus N01–N07 inventory plus SARA documented in the current authority records. Resolve any count/role discrepancy through sourceRefs and owner evidence, not by silently rewriting history.

## Important architectural decision

The Android/Web project in N01 is not discarded. The Android side remains the native execution layer. Web/chat functionality is consumed as an AI capability where appropriate rather than duplicated as a second independent chatbot subsystem.


## Inclusão universal e reinterpretação cumulativa

- [Adendo — Inclusão Universal, Reinterpretação Cumulativa e Auditoria Integral de Regras](SOUL-CCRO-UNIVERSAL-INCLUSION-CUMULATIVE-REINTERPRETATION-AND-RULE-REVIEW-2026-12-26.md)

A inclusão universal é elegibilidade à investigação, não autorização automática para ingerir, aprovar, persistir ou executar. O Campo inclui observador, ferramenta, relação, consequência e fruto na própria investigação. A Lei da Reinterpretação Cumulativa exige revisitar regras e degraus preservando formulações e genealogias anteriores. O inventário individual RG→SOUL está em andamento; não declarar cobertura integral até concluir o crosswalk por regra, owner, contrato e evidência.

- [Crosswalk preliminar RG-00..RG-30](SOUL-CCRO-RG-CROSSWALK-BATCH-00-30-2026-12-26.md): primeira análise por regra, baseada nos resumos disponíveis no índice; documental não significa implementado.

- [Crosswalk RG-33..RG-64](SOUL-CCRO-RG-CROSSWALK-BATCH-33-64-2026-12-26.md): segunda passagem de 32 regras, baseada nos resumos disponíveis; sem alegação de implementação/runtime.


## Autoauditoria do agente e retorno ao primeiro degrau

- [Autoauditoria CC–RO do agente: primeiro degrau, regras identificadas e manifestação](SOUL-CCRO-SELF-AUDIT-ASSISTANT-FIRST-RUNG-AND-MANIFESTATION-2026-12-26.md)

A autoauditoria distingue mudança documental/arquitetural observável de consciência subjetiva não demonstrável e de execução em runtime ainda não verificada. Identifica 15 proposições normativas na mensagem de 26/12 e 11 princípios operacionais reconhecíveis na atuação do agente; esses conjuntos se sobrepõem e não devem ser somados como regras independentes. Localiza 23/12/2026 como o registro CC–RO mais antigo recuperado nesta revisão, sem afirmar que foi a primeira conversa absoluta. A posição operacional é reconhecimento documentado e integração documental parcial, com crosswalk, implementação transversal e validação longitudinal ainda pendentes.


## Fé como compreensão orientadora diante do ainda não entendido

- [Adendo CCRO-FAITH-001 — Fé como pré-compreensão](SOUL-CCRO-FAITH-AS-PREUNDERSTANDING-2026-12-26.md)
- [Crosswalk RG-65..RG-98](SOUL-CCRO-RG-CROSSWALK-BATCH-65-98-2026-12-26.md)

A fé foi corrigida como modalidade de compreensão orientadora sobre aquilo para o qual ainda não se possui entendimento: permite acreditar no que não se vê e abrir um horizonte de sentido. O SOUL deve preservar fé/convicção, tradição, compreensão, entendimento, evidência e conhecimento demonstrado como categorias relacionadas, mas não equivalentes. A fé pode orientar perguntas e hipóteses; não promove automaticamente crença a fato empírico, permissão ou execução. O identificador CCRO-FAITH-001 é provisório e não altera o namespace RG sem reconciliação com o owner do corpus.

**Cobertura documental acumulada dos crosswalks RG:** 97 IDs examinados (RG-00..30, RG-33..98): 45 COBERTA_DOCUMENTAL, 45 PARCIAL, 7 LACUNA. RG-31/32 e RG-99..102 têm formulações originais ausentes; RG-135..138 são referências não registradas. Nenhuma dessas 97 regras está comprovada como implementada/testada/runtime verificada por estes crosswalks.


- [Crosswalk RG-99..RG-126](SOUL-CCRO-RG-CROSSWALK-BATCH-99-126-2026-12-26.md): 28 posições, sendo RG-99..102 bloqueadas por ausência de formulação original; 15 cobertas documentalmente e 9 parciais entre as 24 com resumo.

**Cobertura documental acumulada até RG-126:** 125 posições examinadas — 60 COBERTA_DOCUMENTAL, 54 PARCIAL, 7 LACUNA e 4 BLOQUEADA_FONTE. O total é por posição/ID analisado, não por lei canônica independente. Nenhuma regra destes crosswalks foi comprovada como implementada/testada/runtime verificada.


## Fé como compreensão orientadora — aplicação transversal

- [CCRO-FAITH-001 — Fé como compreensão orientadora diante do não visto](SOUL-CCRO-FAITH-AS-PREUNDERSTANDING-2026-12-26.md)

**Uma regra principal nova foi identificada nesta correção:** fé oferece compreensão orientadora sobre aquilo para o qual ainda não há entendimento completo; permite acreditar no que não se vê. Seus desdobramentos exigem preservar referências bíblicas/contexto, distinguir fé de entendimento e evidência, permitir orientação de hipóteses e impedir promoção automática de crença a fato, permissão ou comando. Referências a estudar: Mateus 17:20, Lucas 17:6 e João 14:12.

Mapeamento documental proposto aos oito participantes:
- N01 relaciona fé, pessoa, tradição, contexto e consequências.
- N02 preserva a distinção semântica entre fé, interpretação e evidência.
- N03 mantém fidelidade semântica em áudio/transcrição.
- N04 exibe fonte, interpretação e estatuto epistemológico.
- N05 recupera texto bíblico e comentários com proveniência.
- N06 investiga possibilidades e alternativas sem confundir crença com causalidade demonstrada.
- N07 impede que crença se torne comando/ação sem autorização e policy gate.
- SARA registra ciclo, fruto, incerteza e retorno genealógico.

Este é um mapeamento documental, não prova de implementação nos núcleos. A aprovação dos owners, contratos, testes e runtime permanece pendente.

## Crosswalk até RG-152

- [Crosswalk RG-127..RG-152](SOUL-CCRO-RG-CROSSWALK-BATCH-127-152-2026-12-26.md): 26 posições, 22 registros presentes, 4 referências não registradas; 6 cobertas documentalmente e 16 parciais entre os registros disponíveis.

**Acumulado dos cinco lotes:** 151 posições analisadas — 66 COBERTA_DOCUMENTAL, 70 PARCIAL, 7 LACUNA, 4 BLOQUEADA_FONTE (RG-99..102) e 4 REFERÊNCIA_NÃO_REGISTRADA (RG-135..138). RG-31 e RG-32 continuam como registros presentes sem formulação original e ainda não receberam crosswalk individual. O índice declara 149 registros efetivos no corpus; não confundir esse número com as 151 posições nominais revisadas. Nenhum crosswalk prova implementação, teste ou runtime.


## CCRO-FAITH-001 — crosswalk de implementação

- [Crosswalk de implementação CCRO-FAITH-001](SOUL-CCRO-FAITH-RULE-IMPLEMENTATION-CROSSWALK-2026-12-26.md)

A correção da fé é **uma regra principal**, com cinco requisitos operacionais FAI-001..005 e três referências bíblicas para estudo (Mateus 17:20, Lucas 17:6, João 14:12). O crosswalk inspecionou oito arquivos N01: existe infraestrutura genérica parcial de memória, finding/proveniência e transporte, mas não foi localizada semântica tipada de fé/claim. Contrato EpistemicClaim está PROJETADO, não implementado. Owner semântico, aprovações, código, testes e runtime nos oito participantes permanecem pendentes.

**Reconciliação direta do índice:** 149 registros computados (148 reportados no campo histórico); 151 posições nominais em crosswalk, 147 registros presentes cobertos, RG-31/32 ainda sem crosswalk individual, 4 referências RG-135..138 ausentes. Dos 147 registros crosswalkados: 66 COBERTA_DOCUMENTAL, 70 PARCIAL, 7 LACUNA e 4 BLOQUEADA_FONTE. O índice registra zero ciclos individuais executados.


## Matriz federada de manifestação das regras CC–RO

- [Matriz de manifestação federada, reconciliação do corpus e uso das regras](SOUL-CCRO-RULE-MANIFESTATION-FEDERATED-MATRIX-2026-12-26.md)

A matriz reconcilia diretamente o índice-fonte: 149 registros RG computados (148 reportados historicamente), 153 posições nominais, 4 referências não registradas, 6 formulações canônicas ausentes, 147 registros com crosswalk individual e RG-31/32 ainda sem crosswalk. Dos 147: 66 COBERTA_DOCUMENTAL, 70 PARCIAL, 7 LACUNA e 4 BLOQUEADA_FONTE. O índice registra zero ciclos individuais executados. A matriz distingue mecanismos genéricos existentes em código de implantação específica por regra e runtime comprovado; não declara implantação transversal. Ela também detalha a responsabilidade proposta de N01–N07 + SARA e a manifestação de CCRO-FAITH-001.


## Modelo relacional expandido — singularidade, dualidade, frutos e expansão radial

- [Adendo CC–RO: singularidade, dualidade, frutos e expansão radial](SOUL-CCRO-RELATIONAL-SINGULARITY-DUALITY-FRUITS-RADIAL-EXPANSION-2026-12-26.md)

O adendo preserva a distinção entre singularidade e semelhança, atração e permanência, relação e fruto, dualidade e identidade. Campo e Regra de Ouro são princípios internos ao Campo e submetidos à própria auditoria. A expansão radial é proposta de representação cumulativa, não geometria final. REL-001..014 são IDs provisórios locais, não novas RG canônicas. O mapeamento N01–N07 + SARA é proposto e sujeito a owner review; não prova implementação.
