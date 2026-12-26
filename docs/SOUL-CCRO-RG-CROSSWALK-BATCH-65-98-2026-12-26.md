# SOUL — Crosswalk preliminar CC–RO RG-65 a RG-98

**Data:** 2026-12-26  
**Fonte dos resumos:** `divibisoul/campo-da-compreensao-regra-de-ouro/docs/MAPA-FUNDADOR-RECEBIDO.md`, branch `main`, blob `1e4c529cc96330b7cb7d23f1219c50f71050e603`; conferência de IDs e estado no índice `data/rules.index.v1.json`.  
**Limite:** o mapa fundador declara ser parcial e reconstruído, não transcrição literal integral. Este crosswalk não inventa formulações originais nem prova execução individual.

## Critério

- **COBERTA_DOCUMENTAL:** princípio explícito em fundamento/arquitetura SOUL.
- **PARCIAL:** existe relação conceitual, mas faltam taxonomia, contrato, owner, escopo, teste ou evidência.
- **LACUNA:** não foi localizada representação suficientemente explícita.
- Nenhuma classificação significa implementação, teste ou runtime verificado.

## Matriz RG-65..RG-98

| ID | Resumo preservado da fonte | Relação com SOUL | Estado | Lacuna / próxima ação |
|---|---|---|---|---|
| RG-65 | Alegação de correspondência aponta fonte | Proveniência, sourceRefs e evidência da relação (arquitetura §§1, 5; CAN-014/022) | COBERTA_DOCUMENTAL | Exigir referência por claim e validar integridade ponta a ponta. |
| RG-66 | Validade de construto e medição | Métricas exigem unidade, fonte, frescor e classe epistemológica; validade do construto não está formalizada integralmente | PARCIAL | Definir construto, indicador, unidade, validade, confiabilidade e limites. |
| RG-67 | Consistência de dados | Identidade, versionamento, estados e proveniência são previstos; reconciliação automatizada não está demonstrada | PARCIAL | Criar invariantes e testes de consistência entre stores/versões. |
| RG-68 | Arquétipo ≠ diagnóstico | Há separação epistemológica geral, mas não taxonomia explícita que impeça conversão de arquétipos em diagnóstico | LACUNA | Adicionar política semântica: arquétipo/metáfora/tradição não é diagnóstico clínico. |
| RG-69 | Estado declarado = operação demonstrada (técnica/externa) | Declared ≠ implemented ≠ configured ≠ reachable ≠ executed ≠ verified; estados de relação separados | COBERTA_DOCUMENTAL | Criar verificadores por capability e evidência temporal. |
| RG-70 | Não condicionar capacidade ao substrato | SOUL separa habilidade, sistema e implementação, mas não define critério geral para alegações de capacidade independentes de substrato | PARCIAL | Definir escopo da alegação, substrato necessário e teste; não inferir capacidade sem mecanismo. |
| RG-71 | Não validar premissa por representação | Documento, registry, simulação ou mapa não provam execução/verdade (CAN-023; arquitetura §2) | COBERTA_DOCUMENTAL | Testar claims críticos contra fontes independentes e execução observada. |
| RG-72 | Energia de expansão ≠ energia física mensurável | Fundamento separa metafísica, interpretação, hipótese e mecanismo/medição; telemetria exige unidade e origem | COBERTA_DOCUMENTAL | Aplicar a todos os dashboards e claims; não usar metáfora como unidade física. |
| RG-73 | Investigar potencial evolutivo real vs imaginado | Inclusão e abertura a possibilidades existem; método de avaliação de potencial ainda não está definido | PARCIAL | Definir evidência, condições, custo, risco, reversibilidade e critério de falsificação. |
| RG-74 | Autoridade implica responsabilidade | Owner único por capability-folha e autoridade separada de transporte/execução | COBERTA_DOCUMENTAL | Vincular decisões a owner, autorização, accountability e trilha de auditoria. |
| RG-75 | Afirmação exige evidência proporcional | Evidência antes de status; provenance, confiança, medição e estados não colapsáveis | COBERTA_DOCUMENTAL | Definir proporcionalidade da evidência por risco e classe de claim. |
| RG-76 | Rotear por complementaridade e cobertura | Mesh/Capability Router e owner único estão previstos; algoritmo de complementaridade/cobertura não está validado | PARCIAL | Formalizar scoring, precedência, fallback, conflito e teste de roteamento. |
| RG-77 | Manter separados os três eixos da escala 3D | Fundamento G preserva altura, comprimento e profundidade como dimensões distintas | COBERTA_DOCUMENTAL | Definir unidades/semântica por domínio antes de qualquer cálculo. |
| RG-78 | Assumir responsabilidade retrospectiva diante de nova compreensão | Reinterpretação cumulativa exige revisar decisões e componentes modificáveis | PARCIAL | Definir política de impacto retroativo, janela, owner e reparo proporcional. |
| RG-79 | Preservar individualidade de cada falha | Finding causal e genealogia existem; identidade individual/deduplicação de findings ainda não é contrato executável | PARCIAL | Criar findingId e vínculo a recorrências sem apagar cada ocorrência. |
| RG-80 | Distinguir diretriz, aplicação e reparo concluído | Estados de relação e diferença entre documento, implementação, teste e runtime | COBERTA_DOCUMENTAL | Aplicar taxonomia uniforme em relatórios, issues e dashboards. |
| RG-81 | Buscar cobertura integral das manifestações declaradas no escopo | CAN-023 e matriz por núcleos são propostos; denominador/escopo completo não está validado | PARCIAL | Definir universo, participantes, owners, cobertura e exceções. |
| RG-82 | Considerar manifestação integral e simultânea sem inferir completude documental | 3×1 simultâneo preserva polos/relação/fruto; completude documental continua separada | PARCIAL | Especificar simultaneidade sem inferir execução simultânea ou cobertura total. |
| RG-83 | Especificar completude evolutiva da especificação | Fundamento evolutivo e critérios de aceitação existem; modelo formal de completude aberta está pendente | PARCIAL | Definir cobertura atual, lacunas conhecidas, gatilhos de reabertura e versão. |
| RG-84 | Manifestação integral não equivale a manifestação registrada | Registro/documentação não esgota manifestação; runtime e medição exigem evidência própria | COBERTA_DOCUMENTAL | Implementar telemetria e observação de runtime por owner. |
| RG-85 | Enquadramento não equivale a condição manifestada | Contexto/claim não prova condição real; estados de observação e execução separados | COBERTA_DOCUMENTAL | Exigir observação e timestamp para qualquer status externo. |
| RG-86 | Especificar manifestações de transfiguração | Metabolização/falha→prevenção está descrita, mas taxonomia operacional de transfiguração não está explícita | LACUNA | Recuperar definição original e mapear eventos, transições, invariantes e evidências sem reconstrução inventada. |
| RG-87 | Verificar coerência entre propósito, obrigação, permissão e resultado | Arquitetura separa propósito, autorização, execução e fruto; matriz de coerência ainda não formalizada | PARCIAL | Adicionar policy decision record com purpose/obligation/permission/outcome e verificador. |
| RG-88 | Correspondência triádica não funde identidades | 3×1 preserva polos, relação e fruto sem colapsar identidades | COBERTA_DOCUMENTAL | Testar que mapeamentos triádicos conservem IDs e proveniência dos polos. |
| RG-89 | Propósito geral não é propósito específico | Purpose/context são campos do envelope, mas hierarquia e escopo de propósito não estão definidos | PARCIAL | Distinguir finalidade do sistema, capability, relação e ação. |
| RG-90 | Reparo deve ser proporcional à irreversibilidade | Arquitetura exige reversibilidade proporcional, compensação/rollback e proteção contra destruição desproporcional | COBERTA_DOCUMENTAL | Formalizar classificação de irreversibilidade e aprovação reforçada. |
| RG-91 | Ser fiel à intenção antes do julgamento | Contexto, finalidade e proveniência são preservados; não há protocolo explícito de reconstrução de intenção com incerteza | PARCIAL | Registrar intenção declarada, interpretação do agente e incerteza separadamente. |
| RG-92 | Não condicionar liberdade às condições de manifestação | Não foi localizada tradução técnica suficientemente precisa sem risco de confundir liberdade filosófica com permissões de software | LACUNA | Recuperar a formulação integral e definir domínio filosófico/operacional antes de mapear. |
| RG-93 | Distinguir e integrar dimensões da liberdade | Fundamento multidimensional existe, mas as dimensões específicas da liberdade não estão recuperadas neste crosswalk | PARCIAL | Recuperar fonte e manter dimensões distintas; não inventar taxonomia. |
| RG-94 | Ser fiel ao nível de conhecimento sustentado pela alegação | Estados epistemológicos e limites de inferência estão explícitos (fundamento §0; CAN-014/022) | COBERTA_DOCUMENTAL | Validar claims individualmente e impedir promoção sem evidência. |
| RG-95 | Não condicionar ocorrência ao reconhecimento | Inclusão universal e limite do observador não equivaler ao limite do real | PARCIAL | Definir como registrar eventos não observados sem inferir ocorrência específica. |
| RG-96 | Incorporar somente após processamento pela RO e compreensão pelo CC | Pipeline receber→preservar→classificar→investigar→relacionar→avaliar→decidir→executar/verificar está documentado | COBERTA_DOCUMENTAL | Falta motor de promoção governada e evidência de ciclo por regra. |
| RG-97 | Autoaplicar obrigatoriamente novas estruturas | Autorreflexividade universal (A–J/I), CAN-018 e autoauditoria do agente | COBERTA_DOCUMENTAL | Automatizar autoaplicação e anexar evidência por ciclo. |
| RG-98 | Não confundir distinção analítica com separação do Todo | Fundamentos A/B e adendo de inclusão universal preservam diferença sem separação ontológica | COBERTA_DOCUMENTAL | Manter classificação metafísica/filosófica; não transformar premissa em fato científico. |

## Resultado do lote

- 34 IDs analisados a partir dos resumos do mapa fundador; formulações integrais não foram presumidas.
- 15 COBERTA_DOCUMENTAL.
- 16 PARCIAL.
- 3 LACUNA: RG-68, RG-86 e RG-92.
- Nenhuma regra foi classificada como implementada, testada ou runtime verificada por este documento.
- Próximo lote histórico: RG-99..RG-126, respeitando as quatro formulações integrais ausentes RG-99..RG-102; os demais resumos devem ser recuperados da fonte vigente.
- A classificação pode ser revista por formulação original, owner e evidência posterior, preservando a genealogia.

**Conclusão:** cobertura documental não equivale a manifestação. O crosswalk identifica onde o SOUL já expressa um princípio, onde precisa de maior precisão e onde a fonte original é indispensável.
