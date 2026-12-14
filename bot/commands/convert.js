const { SlashCommandBuilder } = require('discord.js');
const { getCurrenciesAndFee } = require('../db');
const { COLORS, baseEmbed, formatNum, shortCurrencyUnit } = require('../embeds');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('convert')
    .setDescription('Convert between Compressed Coins, Compact Compressed Coins & Compressed End Coins')
    .addNumberOption(opt =>
      opt.setName('amount').setDescription('Amount to convert').setRequired(true).setMinValue(0.01),
    )
    .addStringOption(opt =>
      opt.setName('from')
        .setDescription('Currency to convert from')
        .setRequired(true)
        .addChoices(
          { name: 'Compressed Coin (CC)', value: 'cc' },
          { name: 'Compact Compressed Coin (9×)', value: 'compact' },
          { name: 'Compressed End Coin (4×)', value: 'end' },
        ),
    ),

  async execute(interaction, { db, config }) {
    const amount = interaction.options.getNumber('amount', true);
    const from = interaction.options.getString('from', true);
    const { currencies, middlemanFeePercent } = await getCurrenciesAndFee(db);

    const sourceIdx = from === 'compact' ? 1 : from === 'end' ? 2 : 0;
    const source = currencies[sourceIdx] || currencies[0];
    const baseCC = amount * source.rate;

    const lines = currencies.map((c, idx) => {
      const val = c.rate > 0 ? baseCC / c.rate : baseCC;
      return `• **${formatNum(val)}** ${c.name} (\`${shortCurrencyUnit(c.name, idx)}\`) — *1 = ${c.rate} CC*`;
    });

    const embed = baseEmbed(config, COLORS.GOLD)
      .setTitle(`💱 Currency Converter — ${formatNum(amount)} ${source.name}`)
      .setDescription(lines.join('\n'))
      .addFields({
        name: 'Official Rates Notice',
        value: `Rates & the **${middlemanFeePercent}%** middleman fee (10–20% policy) are managed exclusively by BananaSMP admins.`,
      });

    return interaction.reply({ embeds: [embed] });
  },
};
