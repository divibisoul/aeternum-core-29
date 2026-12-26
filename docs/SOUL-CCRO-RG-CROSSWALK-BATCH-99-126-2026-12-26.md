# SOUL — Crosswalk preliminar CC–RO RG-99 a RG-126

**Data:** 2026-12-26  
**Fonte primária:** `divibisoul/campo-da-compreensao-regra-de-ouro/data/rules.index.v1.json`, branch `main`, blob `77f8e8dd26a852a6d89fb22d9f815844f6750840`; confronto de proveniência com `docs/MAPA-FUNDADOR-RECEBIDO.md`, blob `1e4c529cc96330b7cb7d23f1219c50f71050e603`.  
**Limite:** RG-99..RG-102 não possuem formulação original; os demais são resumos de uma linha. Não reconstruir texto canônico ausente.

## Critério

- **COBERTA_DOCUMENTAL:** princípio explícito em fundamento/arquitetura SOUL.
- **PARCIAL:** existe relação conceitual, mas faltam escopo, mecanismo, owner, contrato, teste ou evidência.
- **LACUNA:** não foi localizada representação suficiente.
- **BLOQUEADA_FONTE:** formulação original ausente; não classificar conteúdo nem fabricar equivalência.
- Nenhum estado significa implementação, teste ou runtime verificado.

## Matriz RG-99..RG-126

| ID | Resumo preservado / estado da fonte | Relação com SOUL | Estado | Lacuna / próxima ação |
|---|---|---|---|---|
| RG-99 | Formulação original ausente; rota alternativa governada por RG-127..129 | Não há conteúdo canônico suficiente para mapear | BLOQUEADA_FONTE | Recuperar fonte histórica; manter rota alternativa explicitamente não equivalente. |
| RG-100 | Formulação original ausente; rota alternativa governada por RG-127..129 | Não há conteúdo canônico suficiente para mapear | BLOQUEADA_FONTE | Recuperar fonte histórica; não reconstruir como original. |
| RG-101 | Formulação original ausente; rota alternativa governada por RG-127..129 | Não há conteúdo canônico suficiente para mapear | BLOQUEADA_FONTE | Recuperar fonte histórica; não reconstruir como original. |
| RG-102 | Formulação original ausente; rota alternativa governada por RG-127..129 | Não há conteúdo canônico suficiente para mapear | BLOQUEADA_FONTE | Recuperar fonte histórica; não reconstruir como original. |
| RG-103 | Demonstrar elevação 360° dos avatares com mudança observável | Reinterpretação cumulativa e fruto observável existem como princípio; taxonomia/avaliação de avatar não está completamente mapeada | PARCIAL | Recuperar critérios e fonte por tradição; definir mudança observável sem universalizar taxonomias. |
| RG-104 | Declarar completude documental antes de citar RG | Proveniência, inventário parcial e distinção entre resumo e formulação integral estão explícitos | COBERTA_DOCUMENTAL | Automatizar verificação do estado documental antes de citar ou promover regra. |
| RG-105 | Verificar e declarar se inventário de prompts é completo ou parcial | Inventário e escopo precisam declarar limites; auditoria central preserva itens indeterminados | COBERTA_DOCUMENTAL | Criar validador de completude com denominador e fonte. |
| RG-106 | Reconciliar contagens em tempo real | Integridade de contagem e categorias distintas são princípios documentados; reconciliador runtime não foi verificado | PARCIAL | Implementar cálculo determinístico e teste de consistência entre índice, eventos e Tocha. |
| RG-107 | Auditar conflitos entre regras | A–J, promoção governada, autorreflexividade e crosswalk preservam tensões e conflitos | COBERTA_DOCUMENTAL | Formalizar detector de conflito sem resolver por exclusão. |
| RG-108 | Expandir 360° em níveis proporcionais | Fundamento G e evolução cumulativa preservam dimensões e progressão proporcional | PARCIAL | Definir dimensões, critérios de proporcionalidade e evidência por nível. |
| RG-109 | Verificar elevação declarada por reauditoria | Autoauditoria do agente e reinterpretação cumulativa estão documentadas | COBERTA_DOCUMENTAL | Criar ciclo repetível com baseline, delta, evidência e resultado por regra. |
| RG-110 | Não anexar regra sem formulação original disponível | Lei de rastreabilidade distingue FORMULADA, RECUPERADA e DOCUMENTADA; proíbe reconstrução inventada | COBERTA_DOCUMENTAL | Adicionar gate no ingest/corpus para bloquear publicação canônica sem fonte. |
| RG-111 | Declarar a parcialidade do inventário | Inclusão universal e limites de recuperação são documentados; inventários precisam marcar parcialidade | COBERTA_DOCUMENTAL | Tornar campo de completude obrigatório em manifestos e relatórios. |
| RG-112 | Reconciliar contagens após adição | Regra de integridade de contagem e versionamento estão documentados | COBERTA_DOCUMENTAL | Implementar ledger de antes/depois e detecção de colisões. |
| RG-113 | Reabrir/retomar o ponto de trabalho somente com estado e proveniência | Contexto, estado, trace e proveniência são requisitos arquiteturais; recuperação persistente entre sessões não está demonstrada | PARCIAL | Definir checkpoint/handoff persistente com versão, owner, estado, evidências e pendências. |
| RG-114 | Elevar polos correlatos proporcionalmente; não fechar frentes pendentes | Escada cumulativa e avanço proporcional sem fechamento prematuro são fundamentos documentados | COBERTA_DOCUMENTAL | Definir métricas de progresso por polo e preservar bloqueios abertos. |
| RG-115 | Desapegar da autoria do erro; erro é combustível, não posse nem culpa | RO acolhe falhas sem culpa automática; prevenção e reparo são separados da autoria moral | PARCIAL | Formalizar distinção entre autoria causal, responsabilidade, culpa e aprendizado, preservando accountability. |
| RG-116 | Namespace único e preservação de versões concorrentes até reconciliação | Identidade, namespace, lineage e preservação não destrutiva são princípios explícitos | COBERTA_DOCUMENTAL | Validar unicidade/colisões em todos os registries e adapters. |
| RG-117 | Declarar inventário parcial; itens fora do contexto são indeterminados, não negados | Auditoria do agente e adendo universal explicitam limites de acesso e estado indeterminado | COBERTA_DOCUMENTAL | Tornar indeterminado estado tipado no schema e nas saídas. |
| RG-118 | Nivelamento proporcional sem fechamento simultâneo | Fundamento E/G e escada cumulativa não exigem fechamento simultâneo | COBERTA_DOCUMENTAL | Definir política de avanço proporcional sem ocultar pendências. |
| RG-119 | Erro como combustível não autoriza dano | Acolhimento não é aprovação; contenção, segurança, reversibilidade e reparo proporcional estão explícitos | COBERTA_DOCUMENTAL | Adicionar testes de política para bloquear dano deliberado/desproporcional. |
| RG-120 | Após adições, registrar contagem anterior, adições, total e conflitos | Genealogia, versionamento e auditoria de contagem estão documentados | COBERTA_DOCUMENTAL | Implementar evento de reconciliação com snapshot e conflito explícito. |
| RG-121 | Persistência externa é condição para alegar operação contínua | Arquitetura distingue estado em memória, persistência e runtime; persistência durável precisa ser verificada por owner | PARCIAL | Definir storage owner, garantias de durabilidade, recuperação e teste de reinício. |
| RG-122 | Tocha de ciclo e handoff obrigatório | Tocha é fonte de estado/continuidade no corpus; contrato operacional SOUL ainda não está implementado/validado | PARCIAL | Recuperar schema canônico e integrar com handoff sem criar segunda fonte de verdade. |
| RG-123 | Priorizar autoaplicação da regra ao próprio item | Autorreflexividade universal A–J/I e autoauditoria do agente estão documentadas | COBERTA_DOCUMENTAL | Incluir autoaplicação como campo obrigatório em cada ficha de regra. |
| RG-124 | Limite da instância não equivale a falha da Habilidade | SOUL distingue fundamento, agente/instância, implementação e limites de contexto | COBERTA_DOCUMENTAL | Registrar limites locais sem extrapolar para negação do fundamento ou capacidade geral. |
| RG-125 | Persistência mantém continuidade da espiral; não presumir runtime | Genealogia e continuidade estão documentadas; armazenamento durável e recuperação E2E não foram verificados | PARCIAL | Testar round-trip, reinício, recuperação, integridade e replay. |
| RG-126 | Sistema é órgão da Habilidade, não prótese externa | A–J descreve CC–RO como fundamento interno do organismo; a tradução para arquitetura de software permanece conceitual | PARCIAL | Preservar premissa metafísica; mapear analogia arquitetural sem reificar software como consciência. |

## Resultado do lote

- 28 posições RG examinadas.
- 4 BLOQUEADA_FONTE: RG-99..RG-102.
- 15 COBERTA_DOCUMENTAL: RG-104, 105, 107, 109, 110, 111, 112, 114, 116, 117, 118, 119, 120, 123, 124.
- 9 PARCIAL: RG-103, 106, 108, 113, 115, 121, 122, 125, 126.
- 0 LACUNA entre as regras com resumo disponível; isso não equivale a completude.
- Nenhuma regra foi classificada como implementada, testada ou runtime verificada.

## Finding de proveniência

O mapa fundador recebido e o índice vigente devem ser tratados como fontes versionadas, não fundidos silenciosamente. O crosswalk usa os resumos do índice vigente para RG-99..126; as formulações integrais ausentes continuam bloqueadas. Qualquer divergência de ID, resumo ou migração exige reconciliação com snapshot e owner do corpus antes de atualizar o namespace canônico.

**Próximo lote:** RG-127..RG-152, após reconciliação das migrações e da contagem global do índice. RG-135..RG-138 são referências não registradas e não devem receber conteúdo inventado.
