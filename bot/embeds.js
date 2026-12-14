const { EmbedBuilder } = require('discord.js');

const COLORS = {
  GOLD: 0xf4d9a0,
  AMBER: 0xc8792c,
  GREEN: 0x5fd38a,
  RED: 0xff6b5e,
  MOCHA: 0x5b4632,
};

function baseEmbed(config, color = COLORS.GOLD) {
  return new EmbedBuilder()
    .setColor(color)
    .setFooter({ text: `BananaSMP Trading Hub · ${config.serverIp}` })
    .setTimestamp();
}

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function formatNum(n) {
  return round2(n).toLocaleString(undefined, { maximumFractionDigits: 2 });
}

function shortCurrencyUnit(name, idx) {
  if (idx === 0) return 'CC';
  if (/compact/i.test(name)) return 'Compact';
  if (/end/i.test(name)) return 'End';
  return name.split(' ')[0] || 'CC';
}

function formatAllCurrencies(baseVal, currencies) {
  if (!currencies || currencies.length === 0) {
    return `**${formatNum(baseVal)} CC**`;
  }
  return currencies
    .map((c, idx) => `**${formatNum(c.rate > 0 ? baseVal / c.rate : baseVal)}** ${shortCurrencyUnit(c.name, idx)}`)
    .join(' · ');
}

function trendBadge(trend) {
  if (trend === 'up') return '📈 Rising';
  if (trend === 'down') return '📉 Falling';
  return '➖ Stable';
}

/**
 * Parses a human-friendly trade side string like:
 *   "2x Elytra, 1 Beacon, 3 CC" or "1 Compact + 2 End"
 * Returns { entries: [{ label, qty, unitValue, subtotal }], total, unknown: string[] }
 */
function parseTradeExpression(input, items, currencies) {
  const parts = String(input || '')
    .split(/[,+\n]+/)
    .map(p => p.trim())
    .filter(Boolean);

  const entries = [];
  const unknown = [];
  let total = 0;

  for (const part of parts) {
    const qtyMatch = part.match(/^(\d+(?:\.\d+)?)\s*(?:x\s*|\*\s*|\s+)?(.+)$/i);
    const qty = qtyMatch ? Number(qtyMatch[1]) : 1;
    const rawName = (qtyMatch ? qtyMatch[2] : part).trim();
    const q = rawName.toLowerCase();

    if (!rawName || !Number.isFinite(qty) || qty <= 0) {
      unknown.push(part);
      continue;
    }

    // 1. Check currencies first (CC, Compressed Coin, Compact, End)
    let matchedCurrency = null;
    if (/^(cc|compressed\s*coins?)$/.test(q)) {
      matchedCurrency = currencies[0];
    } else if (/^(compact|compact\s*cc|compact\s*compressed\s*coins?)$/.test(q)) {
      matchedCurrency = currencies.find(c => /compact/i.test(c.name)) || currencies[1];
    } else if (/^(end|end\s*cc|compressed\s*end\s*coins?)$/.test(q)) {
      matchedCurrency = currencies.find(c => /end/i.test(c.name)) || currencies[2];
    } else {
      matchedCurrency = currencies.find(c => c.name.toLowerCase() === q);
    }

    if (matchedCurrency) {
      const subtotal = round2(qty * matchedCurrency.rate);
      entries.push({ label: matchedCurrency.name, qty, unitValue: matchedCurrency.rate, subtotal });
      total = round2(total + subtotal);
      continue;
    }

    // 2. Exact match on item name
    let matchedItem = items.find(i => i.name.toLowerCase() === q);
    // 3. Substring / fuzzy match on item name
    if (!matchedItem) {
      matchedItem = items.find(i => i.name.toLowerCase().includes(q) || q.includes(i.name.toLowerCase()));
    }

    if (matchedItem) {
      const subtotal = round2(qty * matchedItem.value);
      entries.push({ label: matchedItem.name, qty, unitValue: matchedItem.value, subtotal });
      total = round2(total + subtotal);
    } else {
      unknown.push(part);
    }
  }

  return { entries, total: round2(total), unknown };
}

module.exports = {
  COLORS,
  baseEmbed,
  round2,
  formatNum,
  shortCurrencyUnit,
  formatAllCurrencies,
  trendBadge,
  parseTradeExpression,
};
