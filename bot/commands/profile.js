const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { getLinkedUser } = require('../db');
const { COLORS, baseEmbed } = require('../embeds');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('profile')
    .setDescription('View a player’s verified BananaSMP trading reputation')
    .addStringOption(opt => opt.setName('ign').setDescription('Minecraft IGN (leave blank for your own profile)')),

  async execute(interaction, { db, config }) {
    let ign = (interaction.options.getString('ign') || '').trim();
    if (!ign) {
      const linked = await getLinkedUser(db, interaction.user.id);
      if (!linked || !linked.ign) {
        return interaction.reply({
          content: '🔗 Provide an IGN (`/profile <ign>`) or link yours with `/link <your_ign>`.',
          ephemeral: true,
        });
      }
      ign = linked.ign;
    }

    const user = await db.prepare(`
      SELECT u.id, u.ign, u.role, u.suspended, d.username
      FROM users u
      LEFT JOIN discord_links d ON d.user_id = u.id
      WHERE LOWER(u.ign) = LOWER(?)
    `).get(ign);

    if (!user) {
      return interaction.reply({
        embeds: [
          baseEmbed(config, COLORS.MOCHA)
            .setTitle(`👤 ${ign}`)
            .setDescription('This player has not registered on BananaSMP Trading Hub yet.')
            .setThumbnail(`https://mc-heads.net/avatar/${encodeURIComponent(ign)}/128`),
        ],
      });
    }

    const [trades, mm, openListings] = await Promise.all([
      db.prepare("SELECT count(*) AS total FROM trades t JOIN listings l ON l.id = t.listing_id WHERE t.status = 'completed' AND (t.buyer_id = ? OR l.seller_id = ?)").get(user.id, user.id),
      db.prepare("SELECT count(*) AS total FROM middleman_requests WHERE status = 'completed' AND (requester_id = ? OR LOWER(counterpart_ign) = LOWER(?) OR assigned_admin = ?)").get(user.id, user.ign, user.id),
      db.prepare("SELECT count(*) AS total FROM listings WHERE seller_id = ? AND status = 'open'").get(user.id),
    ]);

    const embed = baseEmbed(config, user.suspended ? COLORS.RED : COLORS.GOLD)
      .setTitle(`👤 ${user.ign}${user.role === 'admin' ? ' 🛡️ Staff' : ''}`)
      .setURL(`${config.siteUrl}/player/${encodeURIComponent(user.ign)}`)
      .setThumbnail(`https://mc-heads.net/avatar/${encodeURIComponent(user.ign)}/128`)
      .addFields(
        { name: 'Completed Trades', value: `**${trades.total}**`, inline: true },
        { name: 'Middleman Deals', value: `**${mm.total}**`, inline: true },
        { name: 'Open Listings', value: `**${openListings.total}**`, inline: true },
        { name: 'Status', value: user.suspended ? '⛔ Suspended' : '✅ Verified Trader', inline: true },
      );

    if (user.username) {
      embed.addFields({ name: 'Discord', value: `@${user.username}`, inline: true });
    }

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setLabel('View 3D Skin & Profile')
        .setStyle(ButtonStyle.Link)
        .setURL(`${config.siteUrl}/player/${encodeURIComponent(user.ign)}`),
    );

    return interaction.reply({ embeds: [embed], components: [row] });
  },
};
