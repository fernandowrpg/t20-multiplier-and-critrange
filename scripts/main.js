/**
 * T20 — Margem de Ameaça e Multiplicador de Crítico
 *
 * Este módulo NÃO modifica o sistema Tormenta20. Ele apenas lê os dados que o
 * próprio sistema já grava na mensagem de chat quando uma arma é usada:
 *
 *  - message.flags.tormenta20.itemData.criticoM  -> margem de ameaça (ex.: 20, 19, 18)
 *  - message.flags.tormenta20.itemData.criticoX  -> multiplicador de crítico (ex.: 2, 3, 4)
 *  - message.rolls[n].options.type === "attack"  -> identifica a rolagem de ataque
 *  - message.rolls[n].options.title              -> nome da rolagem (ex.: "Ataque"),
 *                                                     usado para casar com o elemento
 *                                                     `.roll[data-roll-title="..."]`
 *                                                     gerado pelo template chat-card.hbs
 *
 * Se algum dia o sistema mudar esses nomes de campo, este módulo simplesmente
 * deixa de exibir a informação extra (falha silenciosa) — ele nunca altera o
 * conteúdo original da rolagem.
 */

const MODULE_ID = "t20-multiplier-and-critrange";
const SYSTEM_ID = "tormenta20";

const SETTING_ENABLED = "enabled";
const SETTING_HIGHLIGHT = "highlightThreat";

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
});

/**
 * Escapa um valor para uso seguro dentro de um seletor CSS attr=value.
 */
function cssEscape(value) {
	if (window.CSS && typeof CSS.escape === "function") return CSS.escape(value);
	return String(value).replace(/["\\]/g, "\\$&");
}

/**
 * Retorna todas as rolagens de ataque presentes na mensagem.
 */
function getAttackRolls(message) {
	const rolls = message?.rolls ?? [];
	return rolls.filter((r) => r?.options?.type === "attack");
}

/**
 * Monta e insere o bloco de informação (margem de ameaça + multiplicador)
 * dentro do elemento `.roll` correspondente à rolagem de ataque.
 */
function injectInfo(rollElement, { criticoM, criticoX, natural, highlight }) {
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
			injectInfo(rollElement, { criticoM, criticoX, natural, highlight });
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
