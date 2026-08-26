# Changelog

Todas as mudanças notáveis deste módulo são documentadas aqui.
O formato segue, livremente, [Keep a Changelog](https://keepachangelog.com/pt-BR/1.0.0/).

## [1.5.0] - 2026-08-26

### Melhorado

- A margem de ameaça exibida (badge, destaque de "Ameaça de Crítico!" e
  comparações do valor calculado) agora usa como fonte primária
  `roll.dice[0].options.critical` — o valor que o próprio `d20Roll()` do
  sistema grava direto no termo do d20 no momento exato daquele ataque
  (confirmado no código-fonte oficial, `module/dice/dice.mjs`). É a mesma
  informação que o Foundry usa nativamente para colorir o dado como
  "crítico" na tooltip padrão da rolagem.
- Isso é mais granular que a flag `itemData.criticoM` (compartilhada por
  toda a mensagem): em cards com mais de um ataque na mesma mensagem
  (ex.: poderes como "Disparo Rápido"), cada dado agora reflete a margem
  específica daquele ataque, em vez de repetir o mesmo valor pra todos.
  A flag `itemData.criticoM` continua sendo usada como fallback, caso o
  dado não carregue essa opção por algum motivo.

## [1.4.2] - 2026-08-26

### Adicionado

- O tooltip agora **avisa explicitamente** quando o cálculo de valor real
  não gera um badge visível, em vez de simplesmente não mostrar nada. Dois
  casos cobertos:
  1. O cálculo bruto caiu fora de uma faixa plausível (ex.: `Multiply`
     aplicado direto sobre `criticoM` produzindo um número como 34, que
     não faz sentido como limiar de d20) — o valor foi descartado.
  2. O cálculo bruto é diferente do valor final da rolagem, mas os dois
     têm o **mesmo texto exibido** (ex.: 34 e 20 aparecem como "20" —
     qualquer margem ≥ 20 colapsa visualmente), então nenhum badge
     "diferente" faz sentido de mostrar.
  Em ambos os casos, o aviso aponta o motivo mais provável: um `Change
  Mode` que não se encaixa bem no campo (`Multiply` sobre `criticoM`/
  `criticoX` raramente é o que se quer — `Add` com valor negativo/positivo
  normalmente representa melhor "aumenta/diminui a margem").

## [1.4.1] - 2026-08-26

### Corrigido

- **Detecção super-inclusiva:** a checagem de "sempre aplica" tratava
  qualquer efeito com o campo "Itens Específico" preenchido como incluído
  automaticamente em toda rolagem de ataque. Confirmado direto no código
  oficial que isso está errado: o filtro real do fluxo de "uso rápido" só
  olha as flags "Ataque"/"Próprio Item" — "Itens Específico" só é usado
  para montar a lista de candidatos do diálogo de seleção manual, nunca
  para decidir aplicação automática. Efeitos que só tinham "Itens
  Específico" preenchido agora só contam como fonte se aparecerem em
  `onUseEffects` (ou seja, se tiverem sido de fato selecionados
  manualmente para aquela rolagem).
- **Badge "diferente" mostrando o mesmo texto:** como qualquer margem de
  ameaça calculada acima de 20 colapsa visualmente para "20" (não existe
  "21-20" num d20), um valor calculado de, por exemplo, 38 aparecia como
  badge "Margem real: 20" — texto idêntico ao badge original, parecendo um
  bug. Agora a comparação "diverge do valor real?" usa o **texto exibido**
  (não o número bruto): se os dois mostrariam "20", nenhum badge extra
  aparece.
- **Valores sem sentido:** resultados calculados fora de uma faixa
  plausível (margem < 1, multiplicador < 1) — sinal de que uma fonte foi
  incluída incorretamente ou usa um `Change Mode` que não se aplica bem a
  esses campos — agora são descartados silenciosamente em vez de exibidos.

### Importante — limitação que segue existindo

- O cálculo reflete o estado **atual** (no momento em que você passa o
  mouse) dos Active Effects, não necessariamente o estado exato no momento
  em que aquela rolagem específica aconteceu. Se um efeito com "Aplicar
  Sempre" foi ligado/desligado, ou uma condição situacional (ex.: "contra
  criaturas desprevenidas") foi avaliada manualmente pelo jogador na hora
  do ataque, o módulo não tem como recuperar retroativamente qual era essa
  condição no passado — ele só enxerga o que está configurado agora. Pra
  conferir se a detecção está correta, o teste mais confiável é fazer uma
  rolagem nova com as fontes já configuradas do jeito que devem valer.

## [1.4.0] - 2026-08-25

### Adicionado

- O módulo agora **calcula** a margem de ameaça e o multiplicador de
  crítico aplicando as fontes detectadas sobre o valor base da arma (lido
  de `item._source`, sem mutações temporárias de rolagem), na ordem de
  prioridade de cada change e respeitando a aritmética de cada modo (Add
  soma, Multiply multiplica, Override substitui).
- Quando esse valor calculado **diverge** do valor que a rolagem realmente
  usou, um badge extra ("Margem real: X" / "Multiplicador real: ×X")
  aparece **direto na linha, sem precisar passar o mouse** — é o "valor
  real que precisa ser alcançado". O tooltip (ao passar o mouse ou focar)
  continua mostrando o detalhamento completo: cada fonte, o valor
  calculado e o valor que a rolagem de fato usou, lado a lado.
- Quando o valor calculado bate com o valor registrado na rolagem, nenhum
  badge extra aparece — só o tooltip com a lista de fontes, pra não
  poluir o card com informação redundante.

### Importante

- O valor calculado é uma estimativa feita pelo **módulo**, replicando a
  mesma aritmética que o sistema usa por change — não é uma segunda fonte
  de verdade. Se ele divergir muito do valor final da rolagem (ex.: um
  `Multiply` aplicado direto sobre `criticoM`, que normalmente deveria ser
  `Add` para representar "aumenta a margem em X"), isso pode ser tanto uma
  limitação do cálculo quanto um sinal de que o `Change Mode` do efeito em
  questão está configurado de um jeito que não faz sentido para aquele
  campo — vale a pena conferir o efeito na ficha.
- Segue valendo a mesma limitação: não rastreia bônus de munição nem
  ajustes avulsos do diálogo de uso sem Active Effect por trás.

## [1.3.0] - 2026-08-25

### Corrigido

- Efeitos "on use" criados direto na aba **Efeitos de Uso** do ator (não
  dentro de um item de poder), como um poder de "+2 de Margem em criaturas
  desprevenidas" com "Aplicar Sempre" ligado, podiam não aparecer no
  tooltip mesmo estando corretamente configurados e realmente afetando a
  rolagem. Causa: a detecção dependia de casar o nome do efeito com o texto
  gravado em `message.flags.tormenta20.onUseEffects` — mas, para efeitos
  que vivem direto no ator, o sistema monta esse texto a partir de
  `ActiveEffect#sourceName`, que nem sempre corresponde ao nome do efeito.
- Agora a detecção replica diretamente a mesma checagem que o sistema faz
  no fluxo de "uso rápido" (o caminho usado na grande maioria das
  rolagens, sem abrir o diálogo de configuração): um efeito "on use" conta
  como fonte se **combina com o contexto de ataque desta arma** (flag
  "Ataque", ou "Próprio Item" estando anexado a ela, ou "Itens Específico"
  preenchido) **e** está com **"Aplicar Sempre" ligado**. O casamento de
  nome contra `onUseEffects` continua existindo como reforço adicional,
  para pegar efeitos que vêm desabilitados por padrão (ex.: propriedades
  de armas mágicas, poderes como Crítico Brutal) e só valem quando
  selecionados manualmente no diálogo de uso.

## [1.2.2] - 2026-08-25

### Corrigido

- Compatibilidade declarada em `module.json` ajustada para mínimo Foundry
  v13 (era v11). Confirmado direto no `system.json` oficial do Tormenta20
  (repositório GitLab, tag `v1.5.015`): o próprio sistema exige
  `"minimum": "13"`, então declarar um mínimo menor no módulo não refletia
  a realidade.

## [1.2.1] - 2026-08-25

### Corrigido

- A busca por fontes no ator só considerava efeitos marcados com
  `flags.tormenta20.onuse`, então bônus de duração que o jogador
  liga/desliga manualmente (ex.: um poder ativado por uma ação específica,
  válido "até o fim do turno", sem passar pelo fluxo de seleção de
  aprimoramentos do uso do item) nunca eram detectados. Agora **todos** os
  efeitos aplicáveis do ator entram como candidatos; a distinção "on use vs.
  permanente" só é usada para decidir *como* confirmar que o efeito contou
  para aquela rolagem (registro de uso vs. estar habilitado agora), não mais
  para decidir se ele é considerado.

### Importante

- O tooltip mostra as fontes que o **módulo consegue detectar** a partir
  dos Active Effects existentes. Ele não recalcula nem substitui o valor
  final da rolagem — esse valor é sempre o que o próprio sistema Tormenta20
  calculou (`itemData.criticoM`/`criticoX`). Se uma fonte aparecer no
  tooltip mas o valor final da margem/multiplicador não refletir o ajuste
  dela, isso indica que o **sistema** não aplicou aquele efeito a essa
  rolagem específica (por exemplo, por causa de como as flags do efeito —
  `attack`/`self`/`onuse` — estão configuradas para aquela arma) — não é algo
  que este módulo controla ou deveria tentar corrigir.

## [1.2.0] - 2026-08-25

### Corrigido

- O tooltip de fontes não detectava bônus de crítico vindos de **poderes e
  talentos** (ex.: Crítico Brutal) nem de **efeitos intrínsecos de armas
  mágicas** que usam o padrão "on use" do sistema (a maioria dos bônus de
  `criticoM`/`criticoX` no conteúdo oficial funciona assim: o Active Effect
  fica com `disabled: true` "guardado" e só vale para uma rolagem específica
  quando o sistema registra que foi aplicado naquele uso). O módulo olhava
  só os efeitos da arma com `!disabled`, o que não cobria nenhum desses
  casos reais.
- Agora a lista de fontes é montada a partir de dois lugares:
  1. Efeitos permanentes (não "on use") ativos na própria arma — sem mudança
     de comportamento.
  2. Efeitos "on use" (da arma **e** de poderes/talentos do ator, incluindo
     os transferidos via Active Effect) que o próprio sistema registrou como
     efetivamente aplicados **naquela rolagem específica**, usando o mesmo
     registro que já aparece no card de chat (`onUseEffects`).

## [1.1.0] - 2026-08-25

### Adicionado

- Tooltip ao passar o mouse (ou focar via teclado) na margem de ameaça e no
  multiplicador de crítico, listando cada fonte (Active Effect) que está
  modificando aquele valor na arma — inclui aprimoramentos de arma nativos
  do sistema (ex.: Maciço, Preciso) e qualquer Active Effect criado
  manualmente que tenha como alvo `criticoM`/`criticoX` ou
  `system.criticoM`/`system.criticoX`.
- Nova configuração por jogador para ligar/desligar o tooltip de fontes,
  independente das outras duas configurações já existentes.

### Limitações conhecidas

- Não rastreia bônus vindos da munição equipada, apenas da arma em si.
- Não rastreia ajustes digitados manualmente em campos avulsos do diálogo de
  uso (só Active Effects persistentes no item).

## [1.0.0] - 2026-08-25

### Adicionado

- Exibição da margem de ameaça (`criticoM`) e do multiplicador de crítico
  (`criticoX`) da arma junto à rolagem de ataque no chat.
- Destaque visual opcional quando o resultado natural do d20 atinge a
  margem de ameaça.
- Configurações por jogador para ligar/desligar cada recurso.
- Suporte a `renderChatMessage` (Foundry v12 e anteriores) e
  `renderChatMessageHTML` (Foundry v13+).
- Traduções em pt-BR e en.
