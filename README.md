# T20 — Margem de Ameaça e Multiplicador de Crítico

Módulo para **Foundry VTT** com o sistema **Tormenta20**. Adiciona, junto da
rolagem de ataque no chat, duas informações que o sistema calcula mas não
exibe:

- **Margem de Ameaça** (ex.: `19–20`)
- **Multiplicador de Crítico** (ex.: `×3`)

Quando o resultado natural do d20 cai dentro da margem de ameaça, a rolagem
recebe um destaque visual (⚡ Ameaça de Crítico!) — isso pode ser desligado
nas configurações.

O módulo **não modifica o sistema**: ele só lê os dados que a própria arma já
guarda (`criticoM` e `criticoX`) e insere um pequeno bloco de texto no card
de chat já existente.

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

## Como funciona

- `scripts/main.js` escuta a renderização de mensagens de chat
  (`renderChatMessageHTML` no Foundry v13+, `renderChatMessage` em versões
  anteriores).
- Verifica se a mensagem tem a flag `tormenta20.itemData` com os campos
  `criticoM`/`criticoX` (ou seja, é o card de uma arma) e se há uma rolagem
  marcada como `options.type === "attack"`.
- Insere um `<div class="t20mc-info">` com as informações dentro do elemento
  da rolagem correspondente (`.roll[data-roll-title="..."]`), sem alterar
  mais nada da mensagem.
- Se o sistema Tormenta20 mudar esses nomes de campo em uma atualização
  futura, o módulo apenas deixa de mostrar a informação extra — não quebra a
  rolagem original.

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
