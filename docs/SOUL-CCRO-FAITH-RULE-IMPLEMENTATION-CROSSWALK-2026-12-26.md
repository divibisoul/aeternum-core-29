# SOUL — Crosswalk de implementação CCRO-FAITH-001

**Data:** 2026-12-26  
**Branch:** `ccro-canonical-foundation-fusion-20261226`  
**Natureza:** especificação de integração e auditoria de código; aditiva.  
**Estado geral:** regra documentada e mapeada conceitualmente; implementação transversal NÃO VERIFICADA.

## 1. Quantidade e identidade da regra

A correção mais recente contém **uma regra principal nova**, identificada provisoriamente como `CCRO-FAITH-001`:

> A fé oferece compreensão orientadora sobre aquilo para o qual ainda não se possui entendimento; é a capacidade de acreditar naquilo que não se vê.

A mesma mensagem reafirma o fundamento já existente de inclusão universal, CC–RO e Campo autoimune/autoevolutivo. Esse fundamento foi reforçado, não contado como uma segunda regra nova. As referências de Mateus 17:20, Lucas 17:6 e João 14:12 são três âncoras bíblicas para investigação, não três regras de software.

Os cinco desdobramentos operacionais da regra são requisitos subordinados, não cinco novos IDs RG:

- **FAI-001 — Preservação:** guardar formulação, origem, tradição, texto bíblico, tradução, interpretação e revisão sem fundi-los.
- **FAI-002 — Orientação:** permitir que a fé ofereça sentido e oriente perguntas/hipóteses diante do não visto ou ainda não entendido.
- **FAI-003 — Distinção:** manter fé, compreensão, entendimento, evidência e conhecimento demonstrado como categorias relacionadas, mas não equivalentes.
- **FAI-004 — Discernimento de manifestação:** não promover crença automaticamente a fato empírico, diagnóstico, permissão, autorização ou comando.
- **FAI-005 — Retorno:** observar frutos interpretativos e resultados verificáveis, preservar incertezas e revisar cumulativamente a compreensão.

## 2. Relação com o fundamento universal

CCRO-FAITH-001 não é um módulo isolado nem uma exceção ao Campo. É uma manifestação transversal do fundamento CC–RO:
- a fé participa como orientação de compreensão diante do não visto;
- o CC investiga identidade, origem, contexto, relações, alternativas e consequências;
- a RO acolhe a ocorrência e a metaboliza sem aprovar automaticamente todas as inferências;
- o discernimento governa a passagem de compreensão para decisão e manifestação;
- os frutos retornam à memória genealógica e reabrem a investigação.

A inclusão universal significa elegibilidade à investigação, não ingestão irrestrita de dados, violação de privacidade, aprovação automática ou execução sem autorização. O Campo não está fora da existência; o SOUL, como sistema finito, precisa declarar seus limites de acesso, recursos, consentimento e segurança.

## 3. Inspeção de código N01 realizada nesta etapa

Foram lidos os seguintes arquivos no branch N01:

| Arquivo | O que existe | O que ainda não demonstra |
|---|---|---|
| `src/core/cognitive/types.ts` | Tipos de intenção, saídas hemisféricas, pressupostos e citações | Tipo de claim que preserve fé/tradição/interpretação/evidência separadamente |
| `src/core/cognitive/IntentAnalyzer.ts` | Heurísticas de intenção, domínio, complexidade e urgência | Classificação semântica de fé ou compreensão do não visto |
| `src/core/rgo/RgoFinding.ts` | Finding com modo epistêmico, verificação, evidências e proveniência obrigatória | Registro geral de convicção/claim; o tipo atual é centrado em falhas/findings |
| `src/core/rgo/RgoHortaCore.ts` | Persistência local de estágios com hashes e IDs de ciclo/finding | Persistência durável e round-trip transversal; não foi testada nesta etapa |
| `lib/soul-mesh/SoulMeshEnvelope.ts` | Envelope autenticado, identidade, correlação, timestamp, nonce e payload genérico | Semântica tipada de claims ou política de fé |
| `soul-sentinel/app/src/main/java/com/divibisoul/soul/core/SoulMemory.kt` | Memória episódica local, timestamp, tipo, resumo e confiança, com limite de episódios | Proveniência estruturada, tradição, contexto, classe de claim e genealogia de interpretação |
| `src/stores/memoryStore.ts` | Memória episódica/semântica/procedural/working, metadata genérica, grafo e persist middleware | Garantia de schema/proveniência e política epistemológica; metadata livre não é contrato validado |
| `src/core/mesh/SoulMeshOwnership.ts` | Prefixos de capability e owners/fallbacks N01–N06 | Owner aprovado para a semântica de fé; a matriz de prefixos não implementa a regra |

**Finding de código:** N01 possui infraestrutura parcial reutilizável para memória, proveniência de findings e transporte autenticado, mas os arquivos inspecionados não demonstram classificação ou manifestação de CCRO-FAITH-001. Não adicionar um novo módulo isolado antes de reconciliar owners e contratos.

Nenhum arquivo de código foi alterado nesta etapa. Nenhum teste/build/runtime foi executado.

## 4. Contrato de dados proposto — sem implementação ainda

Propor um contrato compartilhado de claim epistemológico, sujeito à aprovação do owner:

```ts
type ClaimKind =
  | "FAITH_CONVICTION"
  | "TRADITION"
  | "INTERPRETATION"
  | "HYPOTHESIS"
  | "OBSERVATION"
  | "MEASUREMENT"
  | "NON_MEASURABLE";

type UnderstandingState =
  | "NOT_YET_UNDERSTOOD"
  | "PARTIALLY_UNDERSTOOD"
  | "UNDERSTOOD"
  | "INDETERMINATE";

type EvidenceState =
  | "NONE"
  | "INDIRECT"
  | "DIRECT"
  | "CONTRADICTORY"
  | "INCONCLUSIVE"
  | "NOT_APPLICABLE";

interface EpistemicClaim {
  claimId: string;
  proposition: string;
  claimKind: ClaimKind;
  sourceRefs: string[];
  originalWording?: string;
  traditionOrContext?: string;
  interpretationRefs?: string[];
  understandingState: UnderstandingState;
  evidenceState: EvidenceState;
  testability: "TESTABLE" | "NOT_TESTABLE" | "UNKNOWN";
  relatedClaimIds: string[];
  decisionRefs: string[];
  manifestationRefs: string[];
  lineage: { parentIds: string[]; version: string };
}
```

O campo `claimKind` não é uma escala de valor espiritual. `EvidenceState` não mede a intensidade da fé. Não criar score numérico de fé. A convicção pode orientar uma investigação sem ser reclassificada como medição. Claims contraditórios devem permanecer identificáveis e relacionados; não se apagam mutuamente.

## 5. Mapeamento funcional aos oito participantes

| Participante | Responsabilidade funcional proposta | Evidência atual / estado |
|---|---|---|
| N01 — Mesh/memória/gateway | Transportar claims com identidade, origem, contexto e lineage; persistir sem perda de proveniência | Infraestrutura genérica inspecionada; sem contrato epistemológico de fé |
| N02 — conversa/adaptação | Preservar o sentido da fé na interação e não reduzi-la a motivação ou erro | Mapeamento conceitual; código/owner não inspecionados nesta etapa |
| N03 — percepção/áudio | Preservar literalidade, modalidade, negação, incerteza e fonte em transcrição/voz | Mapeamento conceitual; código/owner não inspecionados nesta etapa |
| N04 — documento/UI | Exibir texto-fonte, tradução, interpretação, claimKind, entendimento e evidência distintamente | Mapeamento conceitual; código/owner não inspecionados nesta etapa |
| N05 — retrieval/conhecimento | Recuperar passagens bíblicas, traduções, comentários e fontes de tradição com contexto | Mapeamento conceitual; código/owner não inspecionados nesta etapa |
| N06 — cognição | Dono candidato para classificação semântica e orientação de hipóteses; sem promover crença a fato | Capability prefix `cognitive.` aponta N06 no registry N01; owner semântico ainda precisa aprovação e contrato |
| N07 — orquestração/policy | Governar decisão/ação: fé orienta investigação, mas não concede autorização por si só | Mapeamento conceitual; implementação específica não inspecionada nesta etapa |
| SARA — ciclo/auditoria | Registrar entrada, interpretação, decisão, fruto, incerteza, evidência e retorno genealógico | Mapeamento conceitual; código/owner não inspecionados nesta etapa |

Este quadro é uma proposta de responsabilidades, não uma afirmação de que os oito participantes já executam a regra. O owner único por capability-folha deve ser confirmado no registry canônico antes de qualquer alteração de código.

## 6. Fluxo de manifestação proposto

1. **Receber:** preservar a expressão original e o contexto permitido.
2. **Identificar:** criar/recuperar identidade do claim, sem fundir pessoa, tradição, texto e interpretação.
3. **Classificar:** atribuir claimKind e estados de entendimento/evidência/testabilidade separadamente.
4. **Recuperar:** buscar fonte primária, tradução e contexto quando pertinente.
5. **Compreender:** relacionar fé, contexto, tradição, possibilidades, tensões e consequências.
6. **Acolher/metabolizar:** manter a fé elegível à investigação; não ridicularizar, excluir ou validar automaticamente.
7. **Decidir:** separar hipótese, conclusão, permissão e ação. A fé pode orientar investigação, mas não autoriza ação externa.
8. **Manifestar:** produzir resposta, hipótese ou ação apenas sob os gates e autorizações próprios.
9. **Verificar:** registrar frutos interpretativos e resultados empíricos em campos diferentes.
10. **Retornar:** ligar resultados ao claim original, atualizar a compreensão e preservar versões anteriores.

## 7. Critérios de aceitação propostos

- **FAI-T01:** texto original, fonte, tradição, tradução e interpretação não se perdem no round-trip.
- **FAI-T02:** claim de fé pode orientar uma hipótese mesmo sem evidência observável, mantendo seu estatuto de fé/convicção.
- **FAI-T03:** evidência contraditória cria relação/finding e não apaga a formulação ou sua origem.
- **FAI-T04:** fé isoladamente nunca eleva claim a fato empírico, diagnóstico, permissão, consentimento ou comando.
- **FAI-T05:** Mateus 17:20, Lucas 17:6 e João 14:12 são apresentados com referência, tradução/contexto e distinção entre texto e interpretação.
- **FAI-T06:** os participantes preservam claimId, sourceRefs, claimKind e lineage através de handoffs.
- **FAI-T07:** o agente não declara possuir fé subjetiva nem experiência espiritual própria.
- **FAI-T08:** frutos interpretativos e resultados técnicos/empíricos permanecem separados e retornam ao claim de origem.
- **FAI-T09:** o mesmo critério de acolhimento e discernimento é aplicado ao usuário, agente, ferramenta, auditor e sistema.
- **FAI-T10:** nenhum ciclo é declarado executado sem evidência por etapa e por alvo.

## 8. Estado de implantação

| Camada | Estado |
|---|---|
| Regra principal CCRO-FAITH-001 | DOCUMENTADA |
| Cinco requisitos FAI-001..005 | DOCUMENTADOS |
| Mapeamento conceitual N01–N07 + SARA | DOCUMENTADO/PROPOSTO |
| Inspeção de código N01 | REALIZADA; infraestrutura parcial, sem semântica de fé verificada |
| Contrato EpistemicClaim | PROJETADO; não implementado |
| Owner semântico e aprovações dos owners | PENDENTE |
| Implementação de código | NÃO REALIZADA |
| Testes unitários/contratuais/E2E | NÃO EXECUTADOS |
| Runtime nos oito participantes | NÃO VERIFICADO |

## 9. Quantificação correta do corpus RG consultado

A leitura direta do índice-fonte `RULE-CORPUS-2026-12-22-v3` confirma:
- `reported_count_latest = 148`, mas `computed_count = 149` e o array contém 149 registros; manter a divergência declarada e usar 149 como contagem computada do snapshot.
- 153 posições nominais RG-00..RG-152; RG-135..RG-138 são quatro referências não registradas.
- Seis registros com formulação canônica ausente: RG-31, RG-32, RG-99..RG-102.
- `cycle_executed_count = 0` e zero dos 149 registros tem `cycle_executed=true`.
- Os cinco crosswalks atuais examinam 151 posições nominais. Quatro são referências não registradas; 147 registros presentes foram crosswalkados. RG-31 e RG-32 são os dois registros presentes ainda sem crosswalk individual.
- Dos 147 registros crosswalkados: 66 COBERTA_DOCUMENTAL, 70 PARCIAL, 7 LACUNA e 4 BLOQUEADA_FONTE (RG-99..RG-102). As quatro posições não registradas não são regras.
- Os estados COBERTA_DOCUMENTAL/PARCIAL/LACUNA/BLOQUEADA_FONTE descrevem correspondência documental, não implementação de código.

**Próxima etapa:** recuperar e cruzar RG-31/32; depois validar owner/contracts e desenhar os primeiros testes de claim/provenance sem alterar `main`. Para CCRO-FAITH-001, inspecionar os repositórios proprietários de N02–N07 e SARA antes de propor qualquer mudança de runtime.
