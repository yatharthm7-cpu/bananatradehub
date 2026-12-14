const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { COLORS, baseEmbed } = require('../embeds');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('trades')
    .setDescription('Browse live staff-approved trades on the BananaSMP Trading Post')
    .addStringOption(opt =>
      opt.setName('category')
        .setDescription('Filter by category')
        .addChoices(
          { name: 'All', value: 'All' },
          { name: 'Rare', value: 'Rare' },
          { name: 'P2W', value: 'P2W' },
        ),
    )
    .addStringOption(opt =>
      opt.setName('search').setDescription('Search item, wants, or seller IGN'),
    ),

  async execute(interaction, { db, config }) {
    const category = interaction.options.getString('category') || 'All';
    const search = (interaction.options.getString('search') || '').trim().toLowerCase();

    const rows = await db.prepare(`
      SELECT l.id, l.item, l.category, l.quantity, l.wants, l.created, u.ign AS seller
      FROM listings l
      JOIN users u ON u.id = l.seller_id
      WHERE l.status = 'open'
      ORDER BY l.id DESC
      LIMIT 30
    `).all();

    const filtered = rows.filter(l => {
      if (category !== 'All' && l.category !== category) return false;
      if (search && !`${l.item} ${l.wants} ${l.seller}`.toLowerCase().includes(search)) return false;
      return true;
    }).slice(0, 8);

    const embed = baseEmbed(config, COLORS.GOLD)
      .setTitle(`🏪 Live Trading Post${category !== 'All' ? ` (${category})` : ''}`)
      .setURL(`${config.siteUrl}/trades-board`);

    if (filtered.length === 0) {
      embed.setDescription(
        search || category !== 'All'
          ? 'No open trades match your filter right now.'
          : 'No open staff-approved trades on the board yet. Post the first verified Rare or P2W listing on the website!',
      );
    } else {
      for (const l of filtered) {
        embed.addFields({
          name: `#${l.id} · ${l.quantity}× ${l.item} [${l.category}]`,
          value: `**Seller:** \`${l.seller}\` · **Wants:** ${l.wants}\n[Open Listing & Make Offer](${config.siteUrl}/listing/${l.id})`,
          inline: false,
        });
      }
    }

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setLabel('Open Trading Post')
        .setStyle(ButtonStyle.Link)
        .setURL(`${config.siteUrl}/trades-board`),
      new ButtonBuilder()
        .setLabel('+ Post a Trade')
        .setStyle(ButtonStyle.Link)
        .setURL(`${config.siteUrl}/post`),
    );

    return interaction.reply({ embeds: [embed], components: [row] });
  },
};
