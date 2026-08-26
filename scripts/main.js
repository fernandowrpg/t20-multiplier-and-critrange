/**
 * T20 — Margem de Ameaça e Multiplicador de Crítico
 *
 * Este módulo NÃO modifica o sistema Tormenta20. Ele lê os dados que o
 * próprio sistema já grava na mensagem de chat quando uma arma é usada, e
 * complementa com uma consulta ao item/ator "vivos" para listar as fontes
 * (Active Effects) que alteram a margem de ameaça e o multiplicador de
 * crítico NESSA rolagem específica.
 *
 * Dados lidos da mensagem:
 *  - message.rolls[n].dice[0].options.critical       -> margem de ameaça usada NAQUELE
 *                                                        ataque específico, gravada pelo
 *                                                        próprio d20Roll() do sistema direto
 *                                                        no termo do dado (mesma info que o
 *                                                        Foundry usa nativamente pra colorir
 *                                                        o dado como "crítico"). Fonte primária:
 *                                                        mais granular que itemData.criticoM em
 *                                                        mensagens com mais de um ataque (ex.:
 *                                                        Disparo Rápido).
 *  - message.flags.tormenta20.itemData.criticoM     -> margem de ameaça final (fallback, caso o
 *                                                       dado não carregue a opção acima)
 *  - message.flags.tormenta20.itemData.criticoX     -> multiplicador de crítico final usado na rolagem
 *  - message.flags.tormenta20.onUseEffects          -> lista de aprimoramentos/efeitos "on use"
 *                                                       que foram de fato aplicados nesta rolagem
 *                                                       (cada item tem `description`, que é o nome
 *                                                       do efeito, ou "Arma - Efeito")
 *  - message.rolls[n].options.type === "attack"      -> identifica a rolagem de ataque
 *  - message.rolls[n].options.title                  -> nome da rolagem (ex.: "Ataque"), usado
 *                                                       para casar com `.roll[data-roll-title="..."]`
 *
 * Dados lidos do card (para resolver o item/ator "vivos"):
 *  - data-actor-id / data-item-id no elemento `.chat-card`
 *
 * Por que não basta olhar `item.effects` com `!disabled`:
 *  No Tormenta20, a maioria dos bônus de crítico (tanto os intrínsecos da
 *  arma — ex.: armas mágicas — quanto os de poderes/talentos, como "Crítico
 *  Brutal") são implementados como Active Effects com a flag
 *  `flags.tormenta20.onuse = true`. Além disso, bônus de poderes/talentos
 *  costumam ficar no ATOR (não na arma), então também é preciso olhar os
 *  efeitos aplicáveis do ator, não só da arma.
 *
 * Como decidimos se um efeito "on use" conta como fonte desta rolagem:
 *  1. Ele "combina" com o contexto de ataque desta arma se tiver a flag
 *     "Ataque" (aplica a qualquer arma) ou "Próprio Item" + estiver
 *     anexado a ESTA arma, ou tiver "Itens Específico" preenchido.
 *  2. Se combinar E estiver com "Aplicar Sempre" ligado (`!disabled`),
 *     conta — isso replica exatamente a checagem que o próprio sistema faz
 *     no fluxo de "uso rápido" (clique direto, sem abrir o diálogo de
 *     configuração), que é o caminho usado na grande maioria das rolagens.
 *  3. Senão, só conta se aparecer em `message.flags.tormenta20.onUseEffects`
 *     — cobre efeitos que vêm desabilitados por padrão (comum em
 *     propriedades de armas mágicas e em poderes como Crítico Brutal) e só
 *     valem quando selecionados manualmente no diálogo de uso.
 *  Não dá pra confiar só no passo 3: para efeitos que vivem direto no ator,
 *  o sistema monta essa descrição a partir de `ActiveEffect#sourceName`,
 *  que nem sempre bate com o nome do efeito — por isso o passo 2 existe
 *  como sinal primário, mais confiável.
 *
 * Portanto, uma fonte só é listada se:
 *   (a) NÃO for um efeito "on use" e estiver habilitada agora (!disabled) —
 *       cobre bônus permanentes, OU
 *   (b) FOR um efeito "on use" que combina com o contexto de ataque desta
 *       arma e está com "Aplicar Sempre" ligado, OU
 *   (c) FOR um efeito "on use" que aparece em `onUseEffects` desta
 *       mensagem (foi selecionado manualmente para esta rolagem).
 *
 * Limitações conhecidas (falha sempre de forma silenciosa, nunca altera a
 * rolagem original):
 *  - Não rastreia bônus vindos da munição equipada (upgrades de "ammo"), só
 *    da arma e dos efeitos aplicáveis do ator.
 *  - Não rastreia ajustes digitados manualmente no diálogo de uso (campos
 *    "extra" avulsos, sem Active Effect por trás).
 *  - Se o sistema mudar os nomes desses campos numa atualização futura, o
 *    módulo só deixa de mostrar a informação extra.
 */

const MODULE_ID = "t20-multiplier-and-critrange";
const SYSTEM_ID = "tormenta20";

const SETTING_ENABLED = "enabled";
const SETTING_HIGHLIGHT = "highlightThreat";
const SETTING_SOURCES = "showSources";

const STAT_KEYS = {
	criticoM: "criticoM",
	criticoX: "criticoX"
};

Hooks.once("init", () => {
	game.settings.register(MODULE_ID, SETTING_ENABLED, {
		name: "T20MC.SettingShowLabel",
		hint: "T20MC.SettingShowHint",
		scope: "client",
		config: true,
		type: Boolean,
		default: true
	});

	game.settings.register(MODULE_ID, SETTING_HIGHLIGHT, {
		name: "T20MC.SettingHighlightLabel",
		hint: "T20MC.SettingHighlightHint",
		scope: "client",
		config: true,
		type: Boolean,
		default: true
	});

	game.settings.register(MODULE_ID, SETTING_SOURCES, {
		name: "T20MC.SettingSourcesLabel",
		hint: "T20MC.SettingSourcesHint",
		scope: "client",
		config: true,
		type: Boolean,
		default: true
	});
});

/* -------------------------------------------- */
/*  Helpers gerais                               */
/* -------------------------------------------- */

function cssEscape(value) {
	if (window.CSS && typeof CSS.escape === "function") return CSS.escape(value);
	return String(value).replace(/["\\]/g, "\\$&");
}

function escapeHTML(value) {
	return String(value)
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
		.replace(/'/g, "&#39;");
}

function getAttackRolls(message) {
	const rolls = message?.rolls ?? [];
	return rolls.filter((r) => r?.options?.type === "attack");
}

/**
 * Formata um valor de criticoM como faixa de ameaça (ex.: 20 -> "20",
 * 18 -> "18–20"). Valores acima de 20 também colapsam para "20" (não faz
 * sentido ameaçar em algo > 20 num d20).
 */
function formatThreatRange(value) {
	return value >= 20 ? "20" : `${value}–20`;
}

/**
 * Resolve o Item "vivo" a partir dos data-attributes do card, tentando o
 * ator do mundo primeiro e, se não achar (ex.: token não vinculado), os
 * tokens da cena atual.
 */
function resolveLiveItem(root) {
	const card = root.querySelector?.(".chat-card[data-item-id]");
	if (!card) return null;

	const actorId = card.dataset.actorId;
	const itemId = card.dataset.itemId;
	if (!actorId || !itemId) return null;

	let actor = game.actors?.get(actorId) ?? null;
	let item = actor?.items?.get(itemId) ?? null;
	if (item) return item;

	// Fallback: procura em tokens da cena atual (atores não vinculados / synthetic actors)
	for (const token of canvas?.tokens?.placeables ?? []) {
		if (token.actor?.id === actorId) {
			item = token.actor.items?.get(itemId);
			if (item) return item;
		}
	}
	return null;
}

/**
 * Retorna todos os Active Effects "aplicáveis" de um ator, incluindo os
 * transferidos de itens (poderes, talentos, equipamentos...), de forma
 * compatível com diferentes versões do Foundry.
 */
function getApplicableActorEffects(actor) {
	if (!actor) return [];
	try {
		if (typeof actor.allApplicableEffects === "function") return Array.from(actor.allApplicableEffects());
		if (Array.isArray(actor.appliedEffects)) return actor.appliedEffects;
	} catch (err) {
		console.warn(`${MODULE_ID} | Falha ao obter efeitos aplicáveis do ator:`, err);
	}
	return Array.from(actor.effects ?? []);
}

/**
 * Descreve o modo de uma mudança de Active Effect em texto curto.
 */
function describeChange(mode, value) {
	const MODES = CONST?.ACTIVE_EFFECT_MODES ?? { CUSTOM: 0, MULTIPLY: 1, ADD: 2, DOWNGRADE: 3, UPGRADE: 4, OVERRIDE: 5 };
	const num = Number(value);
	switch (mode) {
		case MODES.ADD:
			return Number.isFinite(num) ? (num >= 0 ? `+${num}` : `${num}`) : `+${value}`;
		case MODES.MULTIPLY:
			return `×${value}`;
		case MODES.OVERRIDE:
			return game.i18n.format("T20MC.SourceSetsTo", { value });
		case MODES.UPGRADE:
			return game.i18n.format("T20MC.SourceUpgradeTo", { value });
		case MODES.DOWNGRADE:
			return game.i18n.format("T20MC.SourceDowngradeTo", { value });
		default:
			return `${value}`;
	}
}

/**
 * Um change de Active Effect "bate" com a chave curta (criticoM/criticoX)
 * tanto se for exatamente igual quanto se for um caminho completo terminado
 * nela (ex.: "system.criticoM").
 */
function changeMatchesStat(changeKey, statKey) {
	if (typeof changeKey !== "string") return false;
	return changeKey === statKey || changeKey.endsWith(`.${statKey}`);
}

/**
 * Replica a mesma checagem que o sistema usa no fluxo de "uso rápido" (sem
 * diálogo) para decidir se um efeito "on use" se aplica AUTOMATICAMENTE ao
 * contexto de uma rolagem de ataque de arma. Confirmado direto no código
 * oficial (module/documents/item.mjs, uso rápido):
 *   active = active.filter((ef) => ef.flags.tormenta20[efType] || ef.flags.tormenta20.self);
 * onde efType = "attack" para itens do tipo "arma". Importante: "Itens
 * Específico" NÃO entra nessa checagem automática — esse campo só é usado
 * para montar a lista de candidatos do diálogo de seleção manual
 * (`validOnUseEffects`), não para decidir aplicação automática. Um efeito
 * com apenas "Itens Específico" preenchido (sem "Ataque"/"Próprio Item")
 * só deve ser considerado fonte se aparecer em `onUseEffects` da mensagem
 * (seleção manual para aquela rolagem específica).
 */
function matchesAttackContext(ef, item) {
	const flags = ef.flags?.tormenta20 ?? {};
	if (flags.attack) return true;
	if (flags.self && ef.parent?.id === item.id) return true;
	return false;
}

/**
 * Monta a lista de fontes (nome + valor) que afetam a chave indicada
 * ("criticoM" ou "criticoX") NESTA rolagem específica.
 *
 * Candidatos: todos os Active Effects da própria arma + todos os efeitos
 * aplicáveis do ator (inclusive transferidos de outros itens, como poderes
 * e talentos). Cada candidato só é considerado "fonte" desta rolagem se:
 *   - NÃO for um efeito "on use" (flags.tormenta20.onuse) e estiver
 *     habilitado agora (!disabled) — cobre bônus permanentes; OU
 *   - FOR um efeito "on use", combinar com o contexto de ataque desta arma
 *     (`matchesAttackContext`) e estiver com "Aplicar Sempre" ligado
 *     (!disabled) — replica exatamente a checagem que o sistema faz no
 *     fluxo de uso rápido (sem diálogo), que é o caminho usado na grande
 *     maioria das rolagens; OU
 *   - FOR um efeito "on use" que apareceu em `onUseEffects` desta mensagem
 *     — cobre o caso em que o efeito vem desabilitado por padrão (ex.:
 *     propriedades de armas mágicas, poderes como Crítico Brutal) e só foi
 *     selecionado manualmente no diálogo de uso para esta rolagem
 *     específica.
 *
 * Não dá pra confiar só no casamento de texto contra `onUseEffects` porque,
 * para efeitos que vivem direto no ator (não num item), o sistema monta
 * essa descrição a partir de `ActiveEffect#sourceName` — que nem sempre
 * bate com o nome do efeito — então usamos a checagem direta acima como
 * sinal primário e o casamento de nome como reforço.
 *
 * @param {Item} item                Item vivo (a arma) usado no ataque
 * @param {string[]} appliedNames    Descrições dos aprimoramentos/efeitos
 *                                   que o próprio sistema registrou como
 *                                   aplicados nesta rolagem
 *                                   (message.flags.tormenta20.onUseEffects)
 * @param {string} statKey           "criticoM" ou "criticoX"
 * @returns {Array<{name: string, mode: number, value: *, priority: number}>}
 */
function getMatchingChangesFor(item, appliedNames, statKey) {
	if (!item) return [];

	const candidates = new Map();
	for (const ef of item.effects ?? []) {
		candidates.set(ef.uuid ?? ef.id ?? ef.name, ef);
	}
	for (const ef of getApplicableActorEffects(item.actor)) {
		candidates.set(ef.uuid ?? ef.id ?? ef.name, ef);
	}

	const matches = [];
	for (const ef of candidates.values()) {
		const isOnUse = !!ef.flags?.tormenta20?.onuse;

		let counts;
		if (!isOnUse) {
			// Efeito permanente: conta se estiver ativo agora.
			counts = !ef.disabled;
		} else {
			const alwaysApplies = matchesAttackContext(ef, item) && !ef.disabled;
			const wasAppliedThisRoll = appliedNames.some((desc) => desc && ef.name && desc.includes(ef.name));
			counts = alwaysApplies || wasAppliedThisRoll;
		}
		if (!counts) continue;

		for (const change of ef.changes ?? []) {
			if (!changeMatchesStat(change.key, statKey)) continue;
			matches.push({
				name: ef.name ?? ef.label ?? game.i18n.localize("Unknown"),
				mode: change.mode,
				value: change.value,
				priority: change.priority
			});
		}
	}
	return matches;
}

/**
 * Formata a lista de changes brutos para exibição no tooltip (nome + texto).
 */
function describeSources(changes) {
	return changes.map((c) => ({ name: c.name, text: describeChange(c.mode, c.value) }));
}

/**
 * Aplica os changes detectados sobre um valor base, na ordem de prioridade
 * (igual ao Foundry: menor prioridade primeiro; quando não informada, usa o
 * padrão do próprio Foundry de `modo * 10`), replicando a aritmética de cada
 * modo (Add soma, Multiply multiplica, Override substitui). Modos Upgrade/
 * Downgrade/Custom não têm semântica numérica clara para criticoM/criticoX
 * neste sistema, então são ignorados no cálculo (mas continuam aparecendo
 * normalmente na lista de fontes).
 *
 * IMPORTANTE: este é o cálculo que O MÓDULO faz a partir do que detectou —
 * não é uma segunda fonte de verdade do sistema. Ver aviso no README/tooltip.
 *
 * @param {number} baseValue
 * @param {Array<{mode:number, value:*, priority:number}>} changes
 * @returns {number|null}  null se nenhum change numérico pôde ser aplicado
 */
function calculateFinalValue(baseValue, changes) {
	if (typeof baseValue !== "number" || Number.isNaN(baseValue)) return null;
	const MODES = CONST?.ACTIVE_EFFECT_MODES ?? { CUSTOM: 0, MULTIPLY: 1, ADD: 2, DOWNGRADE: 3, UPGRADE: 4, OVERRIDE: 5 };

	const sorted = [...changes].sort((a, b) => {
		const pa = a.priority ?? a.mode * 10;
		const pb = b.priority ?? b.mode * 10;
		return pa - pb;
	});

	let current = baseValue;
	let applied = false;
	for (const c of sorted) {
		const num = Number(c.value);
		if (!Number.isFinite(num)) continue;
		switch (c.mode) {
			case MODES.ADD:
				current += num;
				applied = true;
				break;
			case MODES.MULTIPLY:
				current *= num;
				applied = true;
				break;
			case MODES.OVERRIDE:
				current = num;
				applied = true;
				break;
			default:
				break; // Upgrade/Downgrade/Custom: sem semântica numérica aqui
		}
	}
	return applied ? current : baseValue;
}

/**
 * Um valor de margem de ameaça só faz sentido se for um número finito e
 * >= 1 (é um limiar num d20 — abaixo de 1 não representa nada jogável).
 * Valores >= 20 são válidos, só colapsam visualmente para "20" em
 * `formatThreatRange`.
 */
function isPlausibleThreatValue(value) {
	return Number.isFinite(value) && value >= 1;
}

/**
 * Um multiplicador de crítico só faz sentido se for um número finito e
 * positivo (>= 1).
 */
function isPlausibleMultiplier(value) {
	return Number.isFinite(value) && value >= 1;
}

/**
 * Valor "base" da arma para uma chave (criticoM/criticoX), lido de
 * `item._source` quando disponível (dado persistido, sem mutações
 * temporárias de rolagem) — com fallback pro valor derivado atual.
 */
function getBaseStatValue(item, statKey) {
	const sourceValue = item?._source?.system?.[statKey];
	if (typeof sourceValue === "number") return sourceValue;
	const derived = item?.system?.[statKey];
	return typeof derived === "number" ? derived : null;
}

/**
 * Monta um texto de diagnóstico para o tooltip explicando por que NENHUM
 * badge de "valor real" apareceu, mesmo havendo fontes detectadas — dois
 * casos:
 *  1. O cálculo bruto caiu fora de uma faixa plausível (ex.: `Multiply`
 *     aplicado direto sobre `criticoM`, que produz números sem sentido
 *     pra um limiar de d20) — o módulo descartou o resultado.
 *  2. O cálculo bruto é diferente do valor final, mas os dois têm o MESMO
 *     texto exibido (ex.: 34 e 20 exibem "20" igual, já que qualquer
 *     margem >= 20 colapsa visualmente) — não dá pra mostrar um badge
 *     "diferente" com texto idêntico ao original.
 * Em ambos os casos, o motivo mais provável é um `Change Mode` que não faz
 * muito sentido pro campo (`Multiply` sobre `criticoM`/`criticoX`
 * raramente é o que se quer — `Add` com valor negativo/positivo é o que
 * normalmente representa "aumenta/diminui a margem").
 */
function buildDiagnostic(rawValue, finalValue, plausibleValue, differs, sourceCount, isPlausibleFn) {
	if (!sourceCount) return null; // sem fontes, nada a diagnosticar
	if (!Number.isFinite(rawValue)) return null;

	if (!isPlausibleFn(rawValue)) {
		return game.i18n.format("T20MC.DiagImplausible", { raw: Math.round(rawValue * 100) / 100 });
	}
	if (plausibleValue !== null && !differs && rawValue !== finalValue) {
		return game.i18n.format("T20MC.DiagCollapsed", { raw: Math.round(rawValue * 100) / 100, final: finalValue });
	}
	return null;
}

/* -------------------------------------------- */
/*  Tooltip flutuante (singleton)                */
/* -------------------------------------------- */

let tooltipEl = null;

function ensureTooltip() {
	if (tooltipEl) return tooltipEl;
	tooltipEl = document.createElement("div");
	tooltipEl.className = "t20mc-floating-tooltip";
	tooltipEl.style.display = "none";
	document.body.appendChild(tooltipEl);
	return tooltipEl;
}

function buildTooltipHTML(titleText, sources, finalValueText, calculatedValueText, diagnosticText) {
	const items = sources.length
		? sources.map((s) => `<li><span class="t20mc-source-name">${escapeHTML(s.name)}</span><span class="t20mc-source-value">${escapeHTML(s.text)}</span></li>`).join("")
		: `<li class="t20mc-source-none">${escapeHTML(game.i18n.localize("T20MC.NoSources"))}</li>`;

	const calculatedHTML = calculatedValueText
		? `<div class="t20mc-tooltip-calculated">${escapeHTML(calculatedValueText)}</div>
		<div class="t20mc-tooltip-note">${escapeHTML(game.i18n.localize("T20MC.TooltipCalcNote"))}</div>`
		: "";

	const diagnosticHTML = diagnosticText
		? `<div class="t20mc-tooltip-diagnostic">⚠ ${escapeHTML(diagnosticText)}</div>`
		: "";

	return `
		<div class="t20mc-tooltip-title">${escapeHTML(titleText)}</div>
		<ul class="t20mc-source-list">${items}</ul>
		${calculatedHTML}
		${diagnosticHTML}
		<div class="t20mc-tooltip-final">${escapeHTML(finalValueText)}</div>
	`;
}

function positionTooltip(anchorEl) {
	const tip = ensureTooltip();
	tip.style.display = "block";
	tip.style.left = "0px";
	tip.style.top = "0px";

	const anchorRect = anchorEl.getBoundingClientRect();
	const tipRect = tip.getBoundingClientRect();
	const margin = 8;

	let left = anchorRect.left;
	left = Math.min(left, window.innerWidth - tipRect.width - margin);
	left = Math.max(left, margin);

	let top = anchorRect.top - tipRect.height - margin;
	if (top < margin) top = anchorRect.bottom + margin;

	tip.style.left = `${left}px`;
	tip.style.top = `${top}px`;
}

function attachTooltip(badgeEl, { titleText, sources, finalValueText, calculatedValueText, diagnosticText }) {
	badgeEl.classList.add("t20mc-hoverable");
	badgeEl.setAttribute("tabindex", "0");

	const show = () => {
		const tip = ensureTooltip();
		tip.innerHTML = buildTooltipHTML(titleText, sources, finalValueText, calculatedValueText, diagnosticText);
		positionTooltip(badgeEl);
	};
	const hide = () => {
		if (tooltipEl) tooltipEl.style.display = "none";
	};

	badgeEl.addEventListener("mouseenter", show);
	badgeEl.addEventListener("mouseleave", hide);
	badgeEl.addEventListener("focus", show);
	badgeEl.addEventListener("blur", hide);
}

/* -------------------------------------------- */
/*  Injeção no card de chat                      */
/* -------------------------------------------- */

function injectInfo(rollElement, { criticoM, criticoX, natural, highlight, item, appliedNames, showSources }) {
	if (!rollElement || rollElement.querySelector(".t20mc-info")) return;

	const range = formatThreatRange(criticoM);
	const isThreat = highlight && typeof natural === "number" && natural >= criticoM;

	const info = document.createElement("div");
	info.className = "t20mc-info";
	if (isThreat) info.classList.add("t20mc-threat-hit");

	const rangeBadge = document.createElement("span");
	rangeBadge.className = "t20mc-badge";
	rangeBadge.textContent = game.i18n.format("T20MC.ThreatRange", { range });
	info.appendChild(rangeBadge);

	const multBadge = document.createElement("span");
	multBadge.className = "t20mc-badge";
	multBadge.textContent = game.i18n.format("T20MC.Multiplier", { mult: criticoX });
	info.appendChild(multBadge);

	if (isThreat) {
		const hitBadge = document.createElement("span");
		hitBadge.className = "t20mc-badge t20mc-badge-hit";
		hitBadge.textContent = game.i18n.localize("T20MC.ThreatHit");
		info.appendChild(hitBadge);
	}

	if (showSources && item) {
		const changesM = getMatchingChangesFor(item, appliedNames, STAT_KEYS.criticoM);
		const sourcesM = describeSources(changesM);
		const baseM = getBaseStatValue(item, STAT_KEYS.criticoM);
		const rawCalculatedM = calculateFinalValue(baseM, changesM);
		const calculatedM = isPlausibleThreatValue(rawCalculatedM) ? rawCalculatedM : null;
		// Compara pelo TEXTO exibido, não pelo número bruto: valores >= 20
		// colapsam pro mesmo "20" em formatThreatRange, então um badge
		// "diferente" que mostra o mesmo texto do original só confundiria.
		const differsM = calculatedM !== null && formatThreatRange(calculatedM) !== range;
		const calculatedRangeText = differsM
			? game.i18n.format("T20MC.TooltipCalculatedThreat", { range: formatThreatRange(calculatedM) })
			: null;
		const diagnosticM = buildDiagnostic(rawCalculatedM, criticoM, calculatedM, differsM, sourcesM.length, isPlausibleThreatValue);

		const tooltipConfigM = {
			titleText: game.i18n.localize("T20MC.TooltipTitleThreat"),
			sources: sourcesM,
			finalValueText: game.i18n.format("T20MC.TooltipFinalThreat", { range }),
			calculatedValueText: calculatedRangeText,
			diagnosticText: diagnosticM
		};
		attachTooltip(rangeBadge, tooltipConfigM);

		// Badge visível (sem precisar passar o mouse) com o valor REAL que
		// precisa ser alcançado, quando ele diverge do valor registrado.
		if (differsM) {
			const realRangeBadge = document.createElement("span");
			realRangeBadge.className = "t20mc-badge t20mc-badge-calculated";
			realRangeBadge.textContent = game.i18n.format("T20MC.RealThreatBadge", { range: formatThreatRange(calculatedM) });
			attachTooltip(realRangeBadge, tooltipConfigM);
			info.appendChild(realRangeBadge);
		}

		const changesX = getMatchingChangesFor(item, appliedNames, STAT_KEYS.criticoX);
		const sourcesX = describeSources(changesX);
		const baseX = getBaseStatValue(item, STAT_KEYS.criticoX);
		const rawCalculatedX = calculateFinalValue(baseX, changesX);
		const calculatedX = isPlausibleMultiplier(rawCalculatedX) ? rawCalculatedX : null;
		const differsX = calculatedX !== null && calculatedX !== criticoX;
		const calculatedMultText = differsX
			? game.i18n.format("T20MC.TooltipCalculatedMultiplier", { mult: calculatedX })
			: null;
		const diagnosticX = buildDiagnostic(rawCalculatedX, criticoX, calculatedX, differsX, sourcesX.length, isPlausibleMultiplier);

		const tooltipConfigX = {
			titleText: game.i18n.localize("T20MC.TooltipTitleMultiplier"),
			sources: sourcesX,
			finalValueText: game.i18n.format("T20MC.TooltipFinalMultiplier", { mult: criticoX }),
			calculatedValueText: calculatedMultText,
			diagnosticText: diagnosticX
		};
		attachTooltip(multBadge, tooltipConfigX);

		if (differsX) {
			const realMultBadge = document.createElement("span");
			realMultBadge.className = "t20mc-badge t20mc-badge-calculated";
			realMultBadge.textContent = game.i18n.format("T20MC.RealMultiplierBadge", { mult: calculatedX });
			attachTooltip(realMultBadge, tooltipConfigX);
			info.appendChild(realMultBadge);
		}
	}

	rollElement.appendChild(info);
}

/**
 * Processa uma mensagem de chat renderizada e, se for uma rolagem de ataque
 * com arma (tem criticoM/criticoX), injeta a informação extra.
 */
function processChatMessage(message, root) {
	if (!root || game.system.id !== SYSTEM_ID) return;
	if (!game.settings.get(MODULE_ID, SETTING_ENABLED)) return;

	const itemData = message.getFlag?.(SYSTEM_ID, "itemData") ?? message.flags?.[SYSTEM_ID]?.itemData;
	if (!itemData) return;

	const { criticoM, criticoX } = itemData;
	if (typeof criticoM !== "number" || typeof criticoX !== "number") return;

	const attackRolls = getAttackRolls(message);
	if (!attackRolls.length) return;

	const highlight = game.settings.get(MODULE_ID, SETTING_HIGHLIGHT);
	const showSources = game.settings.get(MODULE_ID, SETTING_SOURCES);

	let item = null;
	const onUseEffects = message.getFlag?.(SYSTEM_ID, "onUseEffects") ?? message.flags?.[SYSTEM_ID]?.onUseEffects ?? [];
	const appliedNames = onUseEffects.map((e) => e?.description).filter(Boolean);

	try {
		item = showSources ? resolveLiveItem(root) : null;
	} catch (err) {
		console.warn(`${MODULE_ID} | Não foi possível resolver o item para listar fontes:`, err);
	}

	// Conta quantas rolagens já vimos com o mesmo título, para casar cada
	// rolagem com o elemento .roll correto (na mesma ordem em que aparecem).
	const seenPerTitle = new Map();

	for (const roll of attackRolls) {
		const title = roll.options?.title ?? "";
		const index = seenPerTitle.get(title) ?? 0;
		seenPerTitle.set(title, index + 1);

		const matches = root.querySelectorAll(`.roll[data-roll-title="${cssEscape(title)}"]`);
		const rollElement = matches[index];
		if (!rollElement) continue;

		const dieTerm = roll.dice?.[0];
		const natural = typeof dieTerm?.total === "number" ? dieTerm.total : null;

		// O próprio d20Roll() do sistema grava a margem de ameaça usada
		// direto no dado (d.options.critical), no momento exato daquela
		// rolagem — é a mesma info que o Foundry usa nativamente pra
		// colorir o dado como "crítico" na tooltip. É mais granular que a
		// flag itemData.criticoM (compartilhada pela mensagem inteira):
		// em mensagens com mais de um ataque (ex.: Disparo Rápido), cada
		// dado carrega o valor específico daquele ataque. Usamos isso como
		// fonte primária, com a flag como reforço/fallback.
		const rollCriticoM = typeof dieTerm?.options?.critical === "number" ? dieTerm.options.critical : criticoM;

		try {
			injectInfo(rollElement, { criticoM: rollCriticoM, criticoX, natural, highlight, item, appliedNames, showSources });
		} catch (err) {
			console.error(`${MODULE_ID} | Falha ao inserir informação de crítico:`, err);
		}
	}
}

// Foundry v13+: hook novo, `html` já é um HTMLElement.
Hooks.on("renderChatMessageHTML", (message, html) => {
	processChatMessage(message, html instanceof HTMLElement ? html : (html?.[0] ?? null));
});

// Foundry v12 e anteriores: hook antigo, `html` é um objeto jQuery.
Hooks.on("renderChatMessage", (message, html) => {
	const root = html instanceof HTMLElement ? html : (html?.[0] ?? null);
	processChatMessage(message, root);
});
