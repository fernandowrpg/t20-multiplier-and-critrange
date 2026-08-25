# Changelog

Todas as mudanças notáveis deste módulo são documentadas aqui.
O formato segue, livremente, [Keep a Changelog](https://keepachangelog.com/pt-BR/1.0.0/).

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
