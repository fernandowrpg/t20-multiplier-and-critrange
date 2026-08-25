/**
 * T20 — Margem de Ameaça e Multiplicador de Crítico
 *
 * Este módulo NÃO modifica o sistema Tormenta20. Ele lê os dados que o
 * próprio sistema já grava na mensagem de chat quando uma arma é usada, e
 * complementa com uma consulta ao item "vivo" para listar as fontes (Active
 * Effects) que alteram a margem de ameaça e o multiplicador de crítico.
 *
 * Dados lidos da mensagem:
 *  - message.flags.tormenta20.itemData.criticoM  -> margem de ameaça final usada na rolagem
 *  - message.flags.tormenta20.itemData.criticoX  -> multiplicador de crítico final usado na rolagem
 *  - message.rolls[n].options.type === "attack"  -> identifica a rolagem de ataque
 *  - message.rolls[n].options.title              -> nome da rolagem (ex.: "Ataque"),
 *                                                     usado para casar com `.roll[data-roll-title="..."]`
 *
 * Dados lidos do card (para resolver o item "vivo" e suas fontes):
 *  - data-actor-id / data-item-id no elemento `.chat-card`
 *
 * Fontes (tooltip):
 *  - Percorre `item.effects` (Active Effects do próprio item) procurando
 *    changes com key "criticoM"/"criticoX" (convenção interna do T20, usada
 *    pelos aprimoramentos de arma como "Maciço"/"Preciso") ou
 *    "system.criticoM"/"system.criticoX" (Active Effects criados pelo editor
 *    padrão do Foundry). Efeitos desabilitados são ignorados.
 *
 * Limitações conhecidas (falha sempre de forma silenciosa, nunca altera a
 * rolagem original):
 *  - Não rastreia bônus vindos da munição equipada (upgrades de "ammo"), só
 *    da arma em si.
 *  - Não rastreia ajustes digitados manualmente no diálogo de uso (campos
 *    "extra" avulsos), só Active Effects persistentes no item.
 *  - Se o sistema mudar os nomes desses campos numa atualização futura, o
 *    módulo só deixa de mostrar a informação extra.
 */

const MODULE_ID = "t20-multiplier-and-critrange";
const SYSTEM_ID = "tormenta20";

const SETTING_ENABLED = "enabled";
const SETTING_HIGHLIGHT = "highlightThreat";
const SETTING_SOURCES = "showSources";

const CRITICO_KEYS = {
	criticoM: ["criticoM", "system.criticoM"],
	criticoX: ["criticoX", "system.criticoX"]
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
/*  Helpers                                      */
/* -------------------------------------------- */

function cssEscape(value) {
	if (window.CSS && typeof CSS.escape === "function") return CSS.escape(value);
	return String(value).replace(/["\\]/g, "\\$&");
}

/**
 * Escape simples de HTML (não depende de nenhuma API interna do Foundry,
 * que pode variar entre versões).
 */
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
 * Procura, entre os Active Effects (não desabilitados) do item, todos que
 * alteram a chave indicada ("criticoM" ou "criticoX").
 * @returns {Array<{name: string, text: string}>}
 */
function getSourcesFor(item, statKey) {
	if (!item?.effects) return [];
	const keys = CRITICO_KEYS[statKey] ?? [statKey];
	const sources = [];

	for (const effect of item.effects) {
		if (effect.disabled) continue;
		for (const change of effect.changes ?? []) {
			if (!keys.includes(change.key)) continue;
			sources.push({
				name: effect.name ?? effect.label ?? game.i18n.localize("Unknown"),
				text: describeChange(change.mode, change.value)
			});
		}
	}
	return sources;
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

function buildTooltipHTML(titleText, sources, finalValueText) {
	const items = sources.length
		? sources.map((s) => `<li><span class="t20mc-source-name">${escapeHTML(s.name)}</span><span class="t20mc-source-value">${escapeHTML(s.text)}</span></li>`).join("")
		: `<li class="t20mc-source-none">${escapeHTML(game.i18n.localize("T20MC.NoSources"))}</li>`;

	return `
		<div class="t20mc-tooltip-title">${escapeHTML(titleText)}</div>
		<ul class="t20mc-source-list">${items}</ul>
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

function attachTooltip(badgeEl, { titleText, sources, finalValueText }) {
	badgeEl.classList.add("t20mc-hoverable");
	badgeEl.setAttribute("tabindex", "0");

	const show = () => {
		const tip = ensureTooltip();
		tip.innerHTML = buildTooltipHTML(titleText, sources, finalValueText);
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

function injectInfo(rollElement, { criticoM, criticoX, natural, highlight, item, showSources }) {
	if (!rollElement || rollElement.querySelector(".t20mc-info")) return;

	const range = criticoM >= 20 ? "20" : `${criticoM}–20`;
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
		const sourcesM = getSourcesFor(item, "criticoM");
		attachTooltip(rangeBadge, {
			titleText: game.i18n.localize("T20MC.TooltipTitleThreat"),
			sources: sourcesM,
			finalValueText: game.i18n.format("T20MC.TooltipFinalThreat", { range })
		});

		const sourcesX = getSourcesFor(item, "criticoX");
		attachTooltip(multBadge, {
			titleText: game.i18n.localize("T20MC.TooltipTitleMultiplier"),
			sources: sourcesX,
			finalValueText: game.i18n.format("T20MC.TooltipFinalMultiplier", { mult: criticoX })
		});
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

		try {
			injectInfo(rollElement, { criticoM, criticoX, natural, highlight, item, showSources });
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
