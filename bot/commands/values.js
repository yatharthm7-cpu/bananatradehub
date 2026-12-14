const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { getCurrenciesAndFee } = require('../db');
const { COLORS, baseEmbed, formatNum, shortCurrencyUnit, trendBadge } = require('../embeds');

const PAGE_SIZE = 9;

async function buildValuesPage(db, config, category = 'All', page = 1) {
  const allItems = await db.prepare('SELECT * FROM value_items ORDER BY value DESC, name ASC').all();
  const filtered = category === 'All'
    ? allItems
    : allItems.filter(i => i.category.toLowerCase() === category.toLowerCase());

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.max(1, Math.min(page, totalPages));
  const slice = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const { currencies } = await getCurrenciesAndFee(db);
  const compactCur = currencies[1];

  const embed = baseEmbed(config, COLORS.GOLD)
    .setTitle(`📊 BoxPvP Value List${category !== 'All' ? ` — ${category}` : ''}`)
    .setURL(`${config.siteUrl}/values`)
    .setDescription(
      slice.length === 0
        ? 'No items found in this category.'
        : slice.map((item, idx) => {
          const rank = (safePage - 1) * PAGE_SIZE + idx + 1;
          const compactTxt = compactCur
            ? ` · ${formatNum(item.value / compactCur.rate)} ${shortCurrencyUnit(compactCur.name, 1)}`
            : '';
          return `**${rank}. ${item.name}** \`${item.category}\`\n└ **${formatNum(item.value)} CC**${compactTxt} · Demand: **${item.demand}** · ${trendBadge(item.trend)}`;
        }).join('\n\n'),
    )
    .setFooter({ text: `Page ${safePage}/${totalPages} (${filtered.length} items · 9 per page) · ${config.serverIp}` });

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`values:${category}:${safePage - 1}`)
      .setLabel('◀ Prev')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(safePage <= 1),
    new ButtonBuilder()
      .setCustomId(`values:${category}:${safePage + 1}`)
      .setLabel('Next ▶')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(safePage >= totalPages),
    new ButtonBuilder()
      .setLabel('Full Value List')
      .setStyle(ButtonStyle.Link)
      .setURL(`${config.siteUrl}/values`),
  );

  return { embeds: [embed], components: [row] };
}

module.exports = {
  buildValuesPage,
  data: new SlashCommandBuilder()
    .setName('values')
    .setDescription('Browse the BoxPvP Value List (9 items per page)')
    .addStringOption(opt =>
      opt.setName('category')
        .setDescription('Filter by category')
        .addChoices(
          { name: 'All', value: 'All' },
          { name: 'Rare', value: 'Rare' },
          { name: 'P2W', value: 'P2W' },
          { name: 'Custom Kits', value: 'Custom Kits' },
          { name: 'Crates', value: 'Crates' },
          { name: 'Gear', value: 'Gear' },
          { name: 'Keys', value: 'Keys' },
          { name: 'Books', value: 'Books' },
          { name: 'PvP', value: 'PvP' },
          { name: 'Utility', value: 'Utility' },
        ),
    )
    .addIntegerOption(opt =>
      opt.setName('page').setDescription('Page number').setMinValue(1),
    ),

  async execute(interaction, { db, config }) {
    const category = interaction.options.getString('category') || 'All';
    const page = interaction.options.getInteger('page') || 1;
    const payload = await buildValuesPage(db, config, category, page);
    return interaction.reply(payload);
  },

  async handleButton(interaction, { db, config }) {
    const [, category, pageStr] = interaction.customId.split(':');
    const payload = await buildValuesPage(db, config, category || 'All', Number(pageStr) || 1);
    return interaction.update(payload);
  },
};
