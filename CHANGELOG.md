# Changelog

Todas as mudanças notáveis deste módulo são documentadas aqui.
O formato segue, livremente, [Keep a Changelog](https://keepachangelog.com/pt-BR/1.0.0/).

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
