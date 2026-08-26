# T20 — Margem de Ameaça e Multiplicador de Crítico

Módulo para **Foundry VTT** com o sistema **Tormenta20**. Adiciona, junto da
rolagem de ataque no chat, duas informações que o sistema calcula mas não
exibe:

- **Margem de Ameaça** (ex.: `19–20`)
- **Multiplicador de Crítico** (ex.: `×3`)

Quando o resultado natural do d20 cai dentro da margem de ameaça, a rolagem
recebe um destaque visual (⚡ Ameaça de Crítico!) — isso pode ser desligado
nas configurações.

**Novo:** ao passar o mouse (ou focar via teclado) em cima da margem de
ameaça ou do multiplicador, aparece um tooltip listando **cada fonte** que
está modificando aquele valor — por exemplo, o aprimoramento de arma
"Preciso" (-1 na margem) ou "Maciço" (+1 no multiplicador), ou qualquer
outro Active Effect que tenha `criticoM`/`criticoX` como alvo. Se o valor
calculado a partir dessas fontes divergir do valor que a rolagem realmente
usou, um badge extra ("Margem real: X" / "Multiplicador real: ×X") aparece
**direto na linha, sem precisar passar o mouse**, e o tooltip mostra o
detalhamento completo da conta.

O módulo **não modifica o sistema**: ele só lê os dados que a própria arma já
guarda (`criticoM`, `criticoX` e seus Active Effects) e insere um pequeno
bloco de texto — com tooltip — no card de chat já existente.

> **Limitações do tooltip de fontes:** ele lista Active Effects persistentes
> na arma (aprimoramentos nativos e efeitos criados manualmente). Ele não
> rastreia bônus vindos da munição equipada, nem ajustes digitados
> manualmente em campos avulsos do diálogo de uso do item.

## Instalação (jogadores/mestres)

**Pelo Foundry (recomendado):**

1. Em *Configurar Módulos* → *Instalar Módulo*, cole a URL do manifesto:
   ```
   https://github.com/fernandowrpg/t20-multiplier-and-critrange/releases/latest/download/module.json
   ```
2. Instale e ative o módulo no seu mundo (*Gerenciar Módulos*).

**Manual (sem internet no servidor):**

1. Baixe `module.zip` da [última release](https://github.com/fernandowrpg/t20-multiplier-and-critrange/releases/latest).
2. Extraia o conteúdo em `Data/modules/t20-multiplier-and-critrange/` (o
   `module.json` deve ficar direto dentro dessa pasta, sem subpasta extra).
3. Reabra o mundo e ative o módulo em *Gerenciar Módulos*.

## Configurações

Em *Configurar Módulos* (por jogador, cada um pode ajustar o próprio):

- **Mostrar margem de ameaça e multiplicador** (ligado por padrão)
- **Destacar quando a ameaça for atingida** (ligado por padrão)
- **Mostrar fontes ao passar o mouse** (ligado por padrão)

## Como funciona

- `scripts/main.js` escuta a renderização de mensagens de chat
  (`renderChatMessageHTML` no Foundry v13+, `renderChatMessage` em versões
  anteriores).
- Verifica se a mensagem tem a flag `tormenta20.itemData` com os campos
  `criticoM`/`criticoX` (ou seja, é o card de uma arma) e se há uma rolagem
  marcada como `options.type === "attack"`.
- Para a margem de ameaça exibida em cada rolagem, usa como fonte primária
  `roll.dice[0].options.critical` — o valor que o próprio `d20Roll()` do
  sistema grava direto no termo do d20 no momento daquele ataque específico
  (a mesma informação que o Foundry usa nativamente pra colorir o dado como
  "crítico" na tooltip padrão). Isso é mais granular que a flag
  `itemData.criticoM` (compartilhada pela mensagem inteira) em cards com
  mais de um ataque na mesma mensagem, como poderes tipo "Disparo Rápido" —
  cada dado reflete a margem daquele ataque específico. A flag
  `itemData.criticoM` continua servindo como fallback.
- Insere um `<div class="t20mc-info">` com as informações dentro do elemento
  da rolagem correspondente (`.roll[data-roll-title="..."]`), sem alterar
  mais nada da mensagem.
- Se o sistema Tormenta20 mudar esses nomes de campo em uma atualização
  futura, o módulo apenas deixa de mostrar a informação extra — não quebra a
  rolagem original.
- Para o tooltip de fontes, o módulo resolve o item "vivo" a partir dos
  atributos `data-actor-id`/`data-item-id` já presentes no card, e monta a
  lista de fontes juntando os Active Effects da própria arma com todos os
  efeitos aplicáveis do ator (inclusive transferidos de poderes/talentos).
  Um efeito só conta como fonte desta rolagem se:
  1. **Não for "on use"** (sem a flag `tormenta20.onuse`) **e estiver
     habilitado agora** (`disabled: false`) — cobre bônus permanentes; OU
  2. **For "on use" e combinar com o contexto de ataque desta arma** (flag
     "Ataque", ou "Próprio Item" estando anexado a ela) **e estiver com
     "Aplicar Sempre" ligado** (`disabled: false`) — replica exatamente a
     checagem que o sistema faz no fluxo de "uso rápido" (clique direto na
     arma, sem abrir o diálogo de configuração), que é o caminho usado na
     grande maioria das rolagens. **"Itens Específico" não entra nessa
     checagem** — confirmado no código oficial, esse campo só serve pra
     montar a lista de candidatos do diálogo de seleção manual; OU
  3. **For "on use" e aparecer em `message.flags.tormenta20.onUseEffects`**
     — cobre efeitos que vêm com `disabled: true` por padrão (comum em
     propriedades de armas mágicas e em poderes como Crítico Brutal) e só
     valem quando selecionados manualmente no diálogo de uso, para aquela
     rolagem específica — inclusive os que só têm "Itens Específico"
     preenchido, sem "Ataque"/"Próprio Item".
  O passo 3 sozinho não é confiável para efeitos que vivem direto no ator:
  o sistema monta essa descrição a partir de `ActiveEffect#sourceName`, que
  nem sempre bate com o nome do efeito — por isso o passo 2 existe como
  sinal primário. Em todos os casos, o change do efeito precisa ter como
  alvo `criticoM`/`criticoX` (convenção interna do T20) ou
  `system.criticoM`/`system.criticoX` (efeito criado pelo editor padrão do
  Foundry).
- **Valor calculado:** a partir das fontes detectadas, o módulo aplica cada
  change sobre o valor base da arma (lido de `item._source`, sem mutações
  temporárias de rolagem), respeitando a prioridade de cada change e a
  aritmética do modo (`Add` soma, `Multiply` multiplica, `Override`
  substitui — `Upgrade`/`Downgrade`/`Custom` não têm uma semântica numérica
  clara pra `criticoM`/`criticoX` neste sistema, então entram na lista de
  fontes mas não entram na conta). Valores calculados fora de uma faixa
  plausível (margem < 1, multiplicador < 1) são descartados. O badge/linha
  de valor calculado só aparece quando o **texto exibido** diverge do valor
  real da rolagem — como qualquer margem ≥ 20 é exibida como "20", um
  cálculo de, digamos, 38 não gera um badge "diferente" mostrando "20" de
  novo. Quando isso acontece (ou quando o cálculo bruto é descartado por
  ficar fora de faixa), o **tooltip mostra um aviso explicando o motivo**
  em vez de simplesmente não exibir nada — geralmente apontando pra um
  `Change Mode` que não se encaixa bem no campo (ex.: `Multiply` sobre
  `criticoM`/`criticoX`, quando o normal é `Add` com valor negativo/
  positivo).

> **Estado atual vs. estado no momento da rolagem.** O módulo lê os Active
> Effects como eles estão **agora**, no momento em que você passa o mouse —
> não existe um jeito de recuperar retroativamente se um efeito com
> "Aplicar Sempre" estava ligado, ou se uma condição situacional (ex.:
> "contra criaturas desprevenidas") foi de fato atendida, no exato momento
> daquela rolagem específica. Se você alterar um efeito depois do ataque,
> o tooltip de uma mensagem antiga vai refletir o estado novo, não o antigo.
> Pra conferir se a detecção está batendo, o teste mais confiável é fazer
> uma rolagem nova com as fontes já configuradas do jeito que devem valer.

> **O tooltip mostra o que o módulo consegue detectar e calcular — não é a
> mesma engine de rolagem do sistema.** O número "Valor final nesta
> rolagem" é sempre o que o próprio Tormenta20 calculou de fato. Já a linha
> "calculado pelas fontes acima" é uma conta que o módulo faz por conta
> própria a partir dos Active Effects que encontrou, replicando a
> aritmética de cada modo (`Add`/`Multiply`/`Override`) — ela só aparece
> quando diverge do valor real da rolagem, exatamente pra chamar atenção
> pra essa diferença. Uma divergência pode significar: (a) o módulo não
> encontrou todas as fontes (ex.: bônus de munição, não rastreado), ou (b)
> o `Change Mode` de algum efeito está configurado de um jeito que não faz
> muito sentido pra aquele campo (ex.: `Multiply` direto sobre `criticoM` —
> normalmente `Add` com um valor negativo é o que representa "aumenta a
> margem de ameaça"). Vale a pena conferir o efeito na ficha quando isso
> acontecer.

## Publicando uma nova versão (para o mantenedor)

O repositório já vem com um workflow (`.github/workflows/release.yml`) que
cria a release automaticamente. Para publicar uma versão nova:

1. Atualize o campo `"version"` em `module.json` (ex.: `1.1.0`).
2. Adicione uma entrada em `CHANGELOG.md`.
3. Faça commit e push para `main`.
4. Crie e envie uma tag no mesmo padrão da versão, com o prefixo `v`:
   ```bash
   git tag v1.1.0
   git push origin v1.1.0
   ```
5. O GitHub Actions vai validar se a versão da tag bate com a do
   `module.json`, gerar `module.zip` e publicar a release automaticamente
   com `module.json` e `module.zip` anexados — que é exatamente o que os
   links `manifest`/`download` do `module.json` apontam
   (`releases/latest/download/...`).

Se a tag não bater com a versão do `module.json`, o workflow falha antes de
criar a release, para não publicar uma versão inconsistente.

## Primeira publicação deste repositório

Como o repositório está vazio, para subir esta primeira versão:

```bash
cd t20-multiplier-and-critrange
git init
git add .
git commit -m "Primeira versão do módulo"
git branch -M main
git remote add origin https://github.com/fernandowrpg/t20-multiplier-and-critrange.git
git push -u origin main
git tag v1.0.0
git push origin v1.0.0
```

O último `push` da tag dispara o workflow e cria a release `v1.0.0`
automaticamente.

## Licença

[MIT](LICENSE) — ajuste o titular dos direitos autorais no arquivo `LICENSE`
se preferir outro nome.
