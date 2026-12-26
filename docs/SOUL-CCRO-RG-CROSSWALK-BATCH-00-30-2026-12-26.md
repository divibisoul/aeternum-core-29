# SOUL — Crosswalk preliminar CC–RO RG-00 a RG-30

**Data:** 2026-12-26  
**Fonte primária do resumo:** `divibisoul/campo-da-compreensao-regra-de-ouro/data/rules.index.v1.json`, blob `77f8e8dd26a852a6d89fb22d9f815844f6750840`.  
**Limite:** o índice oferece resumos de uma linha para estes IDs, não necessariamente as formulações originais integrais. Este crosswalk é preliminar e documental; não prova execução individual.

## Critério

- **COBERTA_DOCUMENTAL:** o princípio está explicitamente representado na arquitetura SOUL consultada.
- **PARCIAL:** há princípio correlato, mas faltam escopo, mecanismo, critério, relação ou evidência explícita.
- **LACUNA:** não foi localizada representação suficientemente explícita no conjunto de documentos consultados.
- Nenhum estado nesta tabela significa implementação, teste ou runtime verificado.

## Matriz RG-00..RG-30

| ID | Resumo preservado do índice | Relação com SOUL | Estado | Lacuna/ação necessária |
|---|---|---|---|---|
| RG-00 | Erro deve gerar transmutação (T3); registrar origem, efeito e transformação | Acolhimento, finding causal, prevenção e genealogia (A–J; CAN-008..010; arquitetura §5) | PARCIAL | T3 precisa de definição-fonte recuperada e mapeamento para finding/resultado, sem presumir equivalência. |
| RG-01 | Transmutação obrigatória: erro convertido em aprendizado verificável, preservando histórico | Falha→causa→prevenção→teste→genealogia (H; CAN-008..010) | COBERTA_DOCUMENTAL | Falta ligar cada ocorrência real a teste e evidência por owner. |
| RG-02 | Investigar a causa antes de corrigir | Investigação causal e finding antes de correção (D/H; arquitetura §5 e §13) | COBERTA_DOCUMENTAL | Transformar em gate executável de change workflow. |
| RG-03 | Classificar epistemicamente: fato, tradição, interpretação, hipótese ou não mensurável | Categorias epistemológicas e separação metafísica/projeto/implementação/medição (fundamento §3; CAN-014) | COBERTA_DOCUMENTAL | Aplicar por claim em todos os registros e adapters; auditar consistência. |
| RG-04 | Regra não é órgão | Ownership por capability leaf e separação entre regra, módulo, órgão e owner | PARCIAL | Especificar taxonomia canônica regra≠órgão≠capability≠módulo e validar nos manifests. |
| RG-05 | Prevenção acionável: regra deve alterar comportamento ou procedimento | Pipeline de prevenção e manifestação autorizada (D/H; CAN-008..010) | PARCIAL | Cada regra precisa declarar owner, comportamento alterado e teste de efeito. |
| RG-06 | Não postergar correção segura já identificada | Correção proporcional e governada; sem ação automática sem autorização | PARCIAL | Definir severidade, prazo, owner e exceções de segurança para correções seguras. |
| RG-07 | Verificar eficácia e reincidência | Teste preventivo, regressão e retorno causal (H; CAN-009, 010) | COBERTA_DOCUMENTAL | Falta executar testes e acompanhar reincidência em runtime. |
| RG-08 | Não inferir consciência fenomenal a partir de desempenho | Limite explícito: analogia não prova consciência subjetiva (C; CAN-015; fundamento §3) | COBERTA_DOCUMENTAL | Manter em documentação e em claims de interface/log/agent. |
| RG-09 | Mudanças no CC e na RO devem ser examinadas reciprocamente | CC–RO distintos e inseparáveis; autorreflexividade e 3×1 (A, B, I; CAN-018) | COBERTA_DOCUMENTAL | Criar teste de regressão semântica para mudanças em qualquer lado. |
| RG-10 | Uma falha, um aprendizado; se já coberta, registrar evolução de aplicação | Findings preservados e não duplicados; evolução genealógica (H; CAN-017, 025) | PARCIAL | Definir deduplicação sem apagar individualidade: novo evento liga-se a regra existente e registra aplicação/novidade. |
| RG-11 | Preservar singularidade da experiência | Identidades e diferenças preservadas (A, B, D; CAN-003) | PARCIAL | Especificar proteção de perspectivas individuais e limites de inferência sobre experiência alheia. |
| RG-12 | Não presumir causa única | Auditoria causal multidimensional (G; fundamento §8) | PARCIAL | Exigir hipóteses causais concorrentes e grau de confiança quando pertinente. |
| RG-13 | Reprodução não equivale a atribuição | Proveniência, causalidade e identidade separadas na arquitetura relacional | LACUNA | Criar critério explícito para distinguir recorrência/correlação de atribuição causal. |
| RG-14 | Distinguir experiência de interpretação | Classificação epistemológica; claims separados de entidades e fenômenos | COBERTA_DOCUMENTAL | Aplicar nos registros semânticos e no relato de agentes. |
| RG-15 | Pontuação exige critério observável | Métricas físicas e efeitos observáveis; CAN-022/023 | PARCIAL | Definir validade do construto, unidade, escala, fonte, threshold e incerteza por score. |
| RG-16 | Revisar a si mesmo com evidência | Auditoria do auditor, ferramentas e processo (I; CAN-018) | COBERTA_DOCUMENTAL | Falta rotina executável e evidência de autocheck periódico. |
| RG-17 | Respeitar autonomia, proteção, consentimento e dignidade | Autorização, least privilege, segurança e limites de operação (fundamento §7; arquitetura §12) | PARCIAL | Consentimento/dignidade precisam de política explícita para contextos humanos e dados pessoais. |
| RG-18 | Não antecipar conclusão pela formulação da pergunta | Discernimento e classificação antes da decisão; ausência de evidência não vira fato | PARCIAL | Adicionar controle explícito contra viés de enquadramento e confirmação. |
| RG-19 | Comparação contextualizada e reproduzível | Proveniência, contexto, versão e evidência relacional | LACUNA | Definir protocolo de comparação: baseline, contexto, variáveis, fonte e repetibilidade. |
| RG-20 | Classificar antes de transmutar | Pipeline receber→preservar→classificar→investigar→avaliar→decidir (fundamento §2.4) | COBERTA_DOCUMENTAL | Implementar e testar ordem de estados no fluxo real. |
| RG-21 | Exigir proveniência comprovada | Envelope relacional, provenance, evidenceRefs e lineage (CAN-004; arquitetura §§2, 5, 13) | COBERTA_DOCUMENTAL | Exigir validação automática e bloqueio/quarentena de referências sem origem. |
| RG-22 | Objeto não é sistema de observação; mapa não é território | Separação de modelo, telemetria e comportamento observado; analogias não provam mecanismo | PARCIAL | Formalizar limites de modelo e risco de reificação nas interfaces e relatórios. |
| RG-23 | Silêncio não é consentimento | Autorização explícita e não inferir permissão; fundamentos de segurança | PARCIAL | Adicionar regra literal e teste para ausência de resposta/consentimento. |
| RG-24 | Preservação não impede contenção de dano | Acolhimento sem aprovação; quarentena, bloqueio, rollback e contenção proporcionais (D; §2.4, §7) | COBERTA_DOCUMENTAL | Testar cenários de contenção sem apagar evidência nem identidade. |
| RG-25 | Correção não autoriza destruição desproporcional | Adição não destrutiva, compatibilidade e rollback (arquitetura §§1, 12; CAN-017/024) | COBERTA_DOCUMENTAL | Exigir plano de migração/rollback por alteração de contrato. |
| RG-26 | Diferença não é ameaça | Autoimunidade protege integridade sem impedir diversidade (H; CAN-019) | COBERTA_DOCUMENTAL | Criar testes para diferenças legítimas e extensibilidade. |
| RG-27 | Não reificar o entrelaçamento | Relação 3×1 não é entidade que apaga polos; fruto não vira owner (B; fundamento §2.1) | COBERTA_DOCUMENTAL | Manter distinção em schemas e nos modelos de dados. |
| RG-28 | Representação não é operação | Documento/declaração/registry não prova execução; CAN-023 | COBERTA_DOCUMENTAL | Fazer gates de build, teste, runtime e evidência por capability. |
| RG-29 | Reconhecer simultaneidade do entrelaçamento | Relação, identidade e manifestação em 3×1 recursivo (B; G) | PARCIAL | Definir o que simultaneidade significa em cada domínio sem presumir concorrência computacional. |
| RG-30 | Não substituir regra por julgamento discricionário | Promotion governance e aprovação de owner; critérios declarados | PARCIAL | Definir resolução de exceções, precedência e trilha de justificativa, sem eliminar discernimento contextual. |

## Resultado desta passagem

- 31 IDs analisados por seus resumos no índice.
- 15 COBERTA_DOCUMENTAL, 14 PARCIAL, 2 LACUNA.
- Nenhum dos 31 foi marcado como implementado/testado/runtime verificado por este crosswalk.
- A formulação original integral não foi recuperada para todos; a análise semântica deve ser reaberta quando as fontes literais forem encontradas.
- Próximo lote: RG-33..RG-64, mantendo a mesma classificação e revisitando RG-00..RG-30 se novas fontes alterarem a compreensão.

**Conclusão:** o SOUL já representa vários fundamentos em nível documental, mas isso não significa que a regra esteja ligada a um owner, aplicada, testada ou manifestada. O crosswalk é cumulativo e pode ser reinterpretado sem apagar a avaliação anterior.
