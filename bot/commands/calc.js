const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { getCurrenciesAndFee } = require('../db');
const { COLORS, baseEmbed, formatAllCurrencies, formatNum, parseTradeExpression, round2 } = require('../embeds');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('calc')
    .setDescription('Calculate Win / Fair / Loss for any BoxPvP trade')
    .addStringOption(opt =>
      opt.setName('give')
        .setDescription('Items you give (e.g. "2x Elytra, 1 Beacon" or "9 CC")')
        .setRequired(true),
    )
    .addStringOption(opt =>
      opt.setName('get')
        .setDescription('Items you get (e.g. "1x Dragon Egg" or "1 Compact")')
        .setRequired(true),
    ),

  async execute(interaction, { db, config }) {
    const giveInput = interaction.options.getString('give', true);
    const getInput = interaction.options.getString('get', true);
    const items = await db.prepare('SELECT * FROM value_items ORDER BY value DESC').all();
    const { currencies, middlemanFeePercent } = await getCurrenciesAndFee(db);

    const give = parseTradeExpression(giveInput, items, currencies);
    const get = parseTradeExpression(getInput, items, currencies);

    const diff = round2(get.total - give.total);
    const pct = give.total > 0 ? Math.round((diff / give.total) * 100) : 0;

    let verdict = '⚖️ FAIR TRADE';
    let color = COLORS.GOLD;
    if (give.total === 0 && get.total === 0) {
      verdict = '❓ NO ITEMS MATCHED';
      color = COLORS.MOCHA;
    } else if (Math.abs(pct) <= 5) {
      verdict = '⚖️ FAIR TRADE';
      color = COLORS.GOLD;
    } else if (diff > 0) {
      verdict = `🟢 WIN (+${pct}%)`;
      color = COLORS.GREEN;
    } else {
      verdict = `🔴 LOSS (${pct}%)`;
      color = COLORS.RED;
    }

    const tradeValue = Math.max(give.total, get.total);
    const mmFee = round2(tradeValue * (middlemanFeePercent / 100));

    const fmtSide = side =>
      side.entries.length === 0
        ? '*No recognized items*'
        : side.entries.map(e => `• ${formatNum(e.qty)}× **${e.label}** (${formatNum(e.subtotal)} CC)`).join('\n');

    const embed = baseEmbed(config, color)
      .setTitle(`⚖️ Trade Calculator — ${verdict}`)
      .setURL(`${config.siteUrl}/calculator`)
      .addFields(
        {
          name: `📤 YOU GIVE — ${formatNum(give.total)} CC`,
          value: `${fmtSide(give)}\n\n${formatAllCurrencies(give.total, currencies)}`,
          inline: true,
        },
        {
          name: `📥 YOU GET — ${formatNum(get.total)} CC`,
          value: `${fmtSide(get)}\n\n${formatAllCurrencies(get.total, currencies)}`,
          inline: true,
        },
        {
          name: '📊 Summary & Middleman Fee (10–20% Policy)',
          value: [
            `**Net Difference:** ${diff >= 0 ? '+' : ''}${formatNum(diff)} CC`,
            `**Est. Middleman Fee (${middlemanFeePercent}%):** ${formatNum(mmFee)} CC (${formatNum(mmFee / 2)} CC each if split)`,
          ].join('\n'),
          inline: false,
        },
      );

    const unknowns = [...give.unknown, ...get.unknown];
    if (unknowns.length > 0) {
      embed.addFields({
        name: '⚠️ Unrecognized entries',
        value: unknowns.map(u => `\`${u}\``).join(', '),
        inline: false,
      });
    }

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setLabel('Open 3D Calculator')
        .setStyle(ButtonStyle.Link)
        .setURL(`${config.siteUrl}/calculator`),
      new ButtonBuilder()
        .setLabel('Request Middleman')
        .setStyle(ButtonStyle.Link)
        .setURL(`${config.siteUrl}/middleman`),
    );

    return interaction.reply({ embeds: [embed], components: [row] });
  },
};
