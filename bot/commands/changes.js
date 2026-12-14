const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { COLORS, baseEmbed, formatNum } = require('../embeds');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('changes')
    .setDescription('View the latest BoxPvP value changes and market updates'),

  async execute(interaction, { db, config }) {
    const rows = await db.prepare('SELECT * FROM value_changes ORDER BY id DESC LIMIT 10').all();

    const embed = baseEmbed(config, COLORS.AMBER)
      .setTitle('📈 Recent BoxPvP Value Changes')
      .setURL(`${config.siteUrl}/changes`)
      .setDescription(
        rows.length === 0
          ? 'No value changes recorded yet.'
          : rows.map(c => {
            const up = c.new_value >= c.old_value;
            const diff = formatNum(c.new_value - c.old_value);
            const icon = up ? '🟢' : '🔴';
            const sign = up ? '+' : '';
            return `${icon} **${c.item_name}**: ${formatNum(c.old_value)} → **${formatNum(c.new_value)} CC** (\`${sign}${diff} CC\`)${c.note ? `\n└ *${c.note}*` : ''}`;
          }).join('\n\n'),
      );

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setLabel('View Full Change Log')
        .setStyle(ButtonStyle.Link)
        .setURL(`${config.siteUrl}/changes`),
    );

    return interaction.reply({ embeds: [embed], components: [row] });
  },
};
