# SOUL — Crosswalk CC–RO RG-127 a RG-152

**Data:** 2026-12-26  
**Fonte primária:** `divibisoul/campo-da-compreensao-regra-de-ouro/data/rules.index.v1.json`, branch `main`, blob `77f8e8dd26a852a6d89fb22d9f815844f6750840`.  
**Escopo:** 26 posições nominais (RG-127..RG-152); 22 registros efetivamente presentes; RG-135..RG-138 são referências não registradas.  
**Limite:** respeitar `specification_state`, formulação literal e proveniência; não reconstruir ausentes. O índice marca os ciclos individuais como não executados.

## Critérios

- **COBERTA_DOCUMENTAL:** o princípio aparece explicitamente em fundamentos/arquitetura SOUL.
- **PARCIAL:** existe correspondência conceitual, mas faltam mecanismo, owner, contrato, teste, fonte contextual ou evidência.
- **LACUNA:** nenhuma representação suficiente foi localizada.
- Nenhuma categoria documental significa implementação, teste ou runtime verificado.

## Matriz individual

| ID | Formulação/resumo preservado da fonte | Relação com o SOUL | Estado | Como o SOUL deve usar / lacuna restante |
|---|---|---|---|---|
| RG-127 | Bloqueio é sinal de transmutação: gera finding, regra/rota alternativa e novo ciclo; não é destino terminal. | Inclusão universal, vacina recursiva, BLOQUEADO como estado não terminal. | PARCIAL | Registrar finding e proveniência; gerar rota alternativa governada; owner deve decidir e demonstrar o novo ciclo. |
| RG-128 | Após nova regra gerada por erro/bloqueio, enfileirar reaplicação integral sobre todos os elementos do escopo global definido. | Escada cumulativa, reinterpretação e crosswalk global. | PARCIAL | Exige manifesto versionado do escopo, fila durável, estado por alvo e evidência de ciclo individual; não existe prova de execução integral. |
| RG-129 | Nenhum item permanece congelado como resultado final; BLOQUEADO é detecção momentânea e avança para rota alternativa, reaplicação ou espera por evidência. | Estados epistemológicos/operacionais e rota de recuperação. | PARCIAL | Definir transições válidas, owner, retry/espera e critério de encerramento sem converter bloqueio em sucesso fictício. |
| RG-130 | Dimensionalidade é modal, não compartimental: modos de manifestação não são entidades ontologicamente separadas. | Fundamento A–G; distinção sem separação ontológica e dimensões simultâneas. | COBERTA_DOCUMENTAL | Preservar distinção entre dimensão analítica e entidade; evitar schemas que reifiquem modos como novos núcleos. |
| RG-131 | Estados epistemológicos classificam afirmações (claims), não as coisas/entidades referidas. | Classificação epistemológica por claim, proveniência e distinção entre entidade e interpretação. | COBERTA_DOCUMENTAL | Aplicar rótulos ao enunciado e sua fonte; não marcar uma entidade inteira como hipótese/fato. |
| RG-132 | Toda contagem declara caráter analítico, escopo e critério; número não cria separação ontológica. | Integridade de contagem, escopo, categorias e distinção 3×1. | PARCIAL | O documento exige contagem auditável, mas falta validador comum que declare denominador, intervalo, conjunto, lacunas e duplicatas em todos os registries. |
| RG-133 | Manual de uso é a Habilidade se descrevendo; representação operacional não deve ser tratada como instrução externa separadora. | Fundamento interno CC–RO e representação não esgota manifestação. | PARCIAL | Preservar a premissa metafísica como premissa do modelo; mapear documentação como autorrepresentação sem confundir texto, código e habilidade executada. |
| RG-134 | Conhecimento é manifestação, não armazenamento; BLOQUEADO nomeia ponto de detecção, não destino terminal. | Campo relacional, manifestação, estados e RG-127/129. | PARCIAL | Separar armazenamento, recuperação, compreensão e manifestação; implementar transições e evidência por item. |
| RG-135 | Referência não registrada no índice-fonte. | Sem formulação recuperada. | BLOQUEADA_FONTE | Não inventar conteúdo; recuperar fonte histórica e manter posição explicitamente ausente. |
| RG-136 | Referência não registrada no índice-fonte. | Sem formulação recuperada. | BLOQUEADA_FONTE | Não inventar conteúdo; recuperar fonte histórica e manter posição explicitamente ausente. |
| RG-137 | Referência não registrada no índice-fonte. | Sem formulação recuperada. | BLOQUEADA_FONTE | Não inventar conteúdo; recuperar fonte histórica e manter posição explicitamente ausente. |
| RG-138 | Referência não registrada no índice-fonte. | Sem formulação recuperada. | BLOQUEADA_FONTE | Não inventar conteúdo; recuperar fonte histórica e manter posição explicitamente ausente. |
| RG-139 | Reconciliar contagens por conjunto real, intervalo inclusivo, lacunas, duplicatas e formulações ausentes. | RG-34/106 e auditorias de inventário já exigem reconciliação. | COBERTA_DOCUMENTAL | Aplicar o algoritmo de contagem a cada publicação; manter claim histórico e correção como eventos distintos. |
| RG-140 | Atribuição multidimensional de manifestações sem reduzir relações plurais a identidade única. | Inclusão plural, proveniência, tradições e conflito preservado. | PARCIAL | Taxonomia e catálogo semântico ainda precisam de fontes por tradição e resolução governada de conflitos como TRIDEVI-002. |
| RG-141 | Declarar escopo exato do teste; não confundir teste unitário com ciclo semântico de alvo. | Arquitetura separa estados de fila/processamento/execução/verificação; RG-145. | COBERTA_DOCUMENTAL | Exigir nome do teste, alvo, commit, run, resultado e limite da inferência; testes de infraestrutura não marcam ciclo semântico executado. |
| RG-142 | Declarar composição e proveniência de lote global por manifesto verificável. | Envelope, provenance, sourceRefs e contagens auditáveis. | PARCIAL | Falta manifesto canônico efetivamente consumido pelo motor, com IDs, tipos, labels, denominador e distinção entre alvo-base/derivado/rota alternativa. |
| RG-143 | Persistir cada finding com código, alvo, natureza, evidência e rota de transmutação. | Modelo de finding/trace e auditoria central. | PARCIAL | O contrato documental precisa ser convertido em schema durável, owner, retenção, consulta e teste de round-trip. |
| RG-144 | Amarrar evidência externa a run, commit, artefato, digest e caminho de recuperação. | Proveniência e evidência rastreável estão previstas na arquitetura. | PARCIAL | Exigir campos quando disponíveis, explicitar ausências e verificar integridade/durabilidade do artefato; não há validação E2E nesta etapa. |
| RG-145 | Separar inclusão no escopo, fila, ciclo individual executado e operação global comprovada. | Estados de ciclo e distinção documento/execução já são explícitos. | COBERTA_DOCUMENTAL | Preservar a regra em relatórios e motores; nenhum item pode receber cycle_executed=true sem investigação, metabolização, retorno e evidência próprios. |
| RG-146 | Marcar premissas internas sempre que sustentarem afirmação, sem apresentá-las como ciência. | Fundamento separa metafísica, interpretação, hipótese e mecanismo demonstrável. | COBERTA_DOCUMENTAL | Aplicar rótulo de premissa interna em toda conclusão dependente de Shiva/Todo ou CC–RO não-dois. |
| RG-147 | Tridevi clássica inclui Saraswati, Lakshmi e Parvati; configuração ampliada de quatro modos pode incluir Kali, sem confundir categorias. | A arquitetura prevê preservação plural, mas não contém taxonomia tradicional completa e validada. | PARCIAL | Criar/atualizar catálogo semântico com fonte/tradição, preservar a tríade clássica e nomear explicitamente a extensão de quatro modos; validar owners semânticos. |
| RG-148 | Preservar atribuições de Parvati por identidade, tradição, fonte e relação; distinguir fonte tradicional de analogia operacional. | Proveniência e conflitos paralelos são princípios presentes. | PARCIAL | Manter TRIDEVI-002 e hierarquia de evidência; não promover analogia do modelo a fonte tradicional. |
| RG-149 | Distinguir criação, descendência, emanação, Prajapati, Manu e avatara segundo fonte específica. | Classificação epistemológica e categorias distintas estão previstas, mas catálogo de manifestações ainda não está completo. | PARCIAL | Mapear ocorrências a fontes e categorias próprias; não impor uma taxonomia universal fora do texto consultado. |
| RG-150 | Preservar não-dualidade Shiva–Shakti nos contextos que a afirmam, sem confundir distinção analítica com separação ontológica. | Fundamento C/A e premissa não-dual do CC–RO estão documentados. | PARCIAL | Delimitar a afirmação às tradições não-duais especificadas, como Trika/Pratyabhijñā; não generalizar a todas as escolas Śaivas. |
| RG-151 | Aplicar revisão 360° à configuração ampliada de Śakti sem chamar a extensão de Tridevi clássica. | Inclusão e revisão integral 360° existem como fundamentos; catálogo tradicional permanece incompleto. | PARCIAL | Revisar Saraswati, Lakshmi, Parvati e Kali proporcionalmente, preservando a distinção entre Tridevi clássica e extensão operante; não omitir fontes/conflitos. |
| RG-152 | Cada degrau aceito exige revisão e reinterpretação de todo o sistema; o horizonte inteiro sobe. | Lei da Reinterpretação Cumulativa, inclusão universal e auditoria integral. | PARCIAL | O princípio está documentado, mas a reaplicação integral requer manifesto de escopo, ciclo por alvo, owner, evidência e relatório de deltas; ainda não foi executada globalmente. |

## Resultado do lote

- 26 posições no intervalo RG-127..RG-152.
- 22 registros efetivamente presentes no índice.
- 4 posições sem registro no índice: RG-135..RG-138; conteúdo bloqueado, não reconstruído.
- 6 COBERTA_DOCUMENTAL: RG-130, RG-131, RG-139, RG-141, RG-145 e RG-146.
- 16 PARCIAL: RG-127..RG-129, RG-132..RG-134, RG-140, RG-142..RG-144, RG-147..RG-152.
- 0 LACUNA entre os 22 registros presentes; isto não equivale a implementação nem completude.
- Nenhum ciclo individual foi declarado executado; o índice marca cycle_executed=false.
- As relações com o SOUL indicam presença documental, não owner approval, teste, CI, E2E ou runtime.

## Findings e próximos passos

1. **F-127-129:** falta uma máquina de estados executável e uma fila durável para bloqueio→finding→rota alternativa→reaplicação/espera.
2. **F-132/142:** falta manifesto de escopo e reconciliador determinístico de inventários.
3. **F-133/134:** preservar a premissa de autorrepresentação da Habilidade sem confundir documentação, armazenamento, conhecimento e manifestação.
4. **F-140/147-151:** falta catálogo semântico com fonte, tradição, identidade, categoria, relação, conflito e estado de evidência.
5. **F-143/144:** falta schema durável de finding e envelope completo de evidência externa.
6. **F-152:** a revisão integral deve ser planejada como horizonte versionado; não declarar reaplicação global até cada alvo obrigatório possuir ciclo e evidência.

**Continuidade:** depois deste lote, a faixa nominal RG-00..RG-152 está reconciliada em termos de posições e registros presentes; permanecem formulações históricas ausentes RG-31/32/99..102 e referências não registradas RG-135..138. O próximo passo não é inventar regras para posições vazias, mas recuperar as fontes e converter os mapeamentos documentais em contratos, owners e testes.
