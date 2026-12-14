const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { getCurrenciesAndFee } = require('../db');
const { COLORS, baseEmbed, formatAllCurrencies, formatNum, trendBadge } = require('../embeds');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('value')
    .setDescription('Check the official BoxPvP value of any item in Compressed Coins')
    .addStringOption(opt =>
      opt.setName('item')
        .setDescription('Item name (start typing for autocomplete)')
        .setRequired(true)
        .setAutocomplete(true),
    ),

  async autocomplete(interaction, { db }) {
    const focused = interaction.options.getFocused().trim().toLowerCase();
    const items = await db.prepare('SELECT name, value, category FROM value_items ORDER BY value DESC').all();
    const matches = items
      .filter(i => !focused || i.name.toLowerCase().includes(focused) || i.category.toLowerCase().includes(focused))
      .slice(0, 25)
      .map(i => ({ name: `${i.name} — ${formatNum(i.value)} CC (${i.category})`, value: i.name }));
    await interaction.respond(matches);
  },

  async execute(interaction, { db, config }) {
    const query = interaction.options.getString('item', true).trim();
    const items = await db.prepare('SELECT * FROM value_items ORDER BY value DESC').all();
    const q = query.toLowerCase();
    const item = items.find(i => i.name.toLowerCase() === q)
      || items.find(i => i.name.toLowerCase().includes(q));

    if (!item) {
      return interaction.reply({
        content: `❌ Could not find **${query}** in the BoxPvP Value List. Use \`/values\` to browse all items.`,
        ephemeral: true,
      });
    }

    const { currencies } = await getCurrenciesAndFee(db);
    const recent = await db.prepare(
      'SELECT old_value, new_value, note FROM value_changes WHERE item_id = ? OR item_name = ? ORDER BY id DESC LIMIT 3',
    ).all(item.id, item.name);

    const embed = baseEmbed(config, item.trend === 'up' ? COLORS.GREEN : item.trend === 'down' ? COLORS.RED : COLORS.GOLD)
      .setTitle(`🪙 ${item.name}`)
      .setURL(`${config.siteUrl}/values/${item.id}`)
      .addFields(
        { name: 'Value (All Currencies)', value: formatAllCurrencies(item.value, currencies), inline: false },
        { name: 'Category', value: item.category, inline: true },
        { name: 'Demand', value: item.demand, inline: true },
        { name: 'Trend', value: trendBadge(item.trend), inline: true },
      );

    if (item.tags) {
      embed.addFields({ name: 'Tags / Details', value: item.tags, inline: false });
    }

    if (recent.length > 0) {
      const lines = recent.map(c => {
        const diff = formatNum(c.new_value - c.old_value);
        const sign = c.new_value >= c.old_value ? '+' : '';
        return `• ${formatNum(c.old_value)} → **${formatNum(c.new_value)} CC** (${sign}${diff})${c.note ? ` — *${c.note}*` : ''}`;
      });
      embed.addFields({ name: 'Recent History', value: lines.join('\n'), inline: false });
    }

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setLabel('Open Value Chart')
        .setStyle(ButtonStyle.Link)
        .setURL(`${config.siteUrl}/values/${item.id}`),
      new ButtonBuilder()
        .setLabel('Add to 3D Calculator')
        .setStyle(ButtonStyle.Link)
        .setURL(`${config.siteUrl}/calculator?add=${item.id}`),
    );

    return interaction.reply({ embeds: [embed], components: [row] });
  },
};
