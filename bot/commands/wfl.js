const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { getCurrenciesAndFee, getLinkedUser } = require('../db');
const { COLORS, baseEmbed, formatNum, parseTradeExpression } = require('../embeds');

async function buildWflMessage(db, config, postId) {
  const post = await db.prepare('SELECT * FROM wfl_posts WHERE id = ?').get(postId);
  if (!post) return null;

  const counts = await db.prepare(`
    SELECT
      SUM(CASE WHEN vote = 'win' THEN 1 ELSE 0 END) AS wins,
      SUM(CASE WHEN vote = 'fair' THEN 1 ELSE 0 END) AS fairs,
      SUM(CASE WHEN vote = 'loss' THEN 1 ELSE 0 END) AS losses
    FROM wfl_votes WHERE post_id = ?
  `).get(postId);

  const wins = Number(counts?.wins || 0);
  const fairs = Number(counts?.fairs || 0);
  const losses = Number(counts?.losses || 0);
  const total = wins + fairs + losses;
  const pct = n => (total > 0 ? `${Math.round((n / total) * 100)}%` : '0%');

  const embed = baseEmbed(config, COLORS.GOLD)
    .setTitle(`🗳️ Community W / F / L Poll #${post.id}`)
    .setURL(`${config.siteUrl}/wfl`)
    .setDescription(`Posted by **${post.author_ign}**${post.note ? `\n> ${post.note}` : ''}`)
    .addFields(
      {
        name: '📤 GIVING',
        value: `${post.give_summary}${post.give_total > 0 ? `\n**Est:** ${formatNum(post.give_total)} CC` : ''}`,
        inline: true,
      },
      {
        name: '📥 GETTING',
        value: `${post.get_summary}${post.get_total > 0 ? `\n**Est:** ${formatNum(post.get_total)} CC` : ''}`,
        inline: true,
      },
      {
        name: `Community Votes (${total})`,
        value: `🟢 **Win:** ${wins} (${pct(wins)}) · 🟡 **Fair:** ${fairs} (${pct(fairs)}) · 🔴 **Loss:** ${losses} (${pct(losses)})`,
        inline: false,
      },
    );

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`wfl:${post.id}:win`).setLabel(`Win (${wins})`).setEmoji('🟢').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId(`wfl:${post.id}:fair`).setLabel(`Fair (${fairs})`).setEmoji('🟡').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId(`wfl:${post.id}:loss`).setLabel(`Loss (${losses})`).setEmoji('🔴').setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setLabel('View W/F/L Feed').setStyle(ButtonStyle.Link).setURL(`${config.siteUrl}/wfl`),
  );

  return { embeds: [embed], components: [row] };
}

module.exports = {
  buildWflMessage,
  data: new SlashCommandBuilder()
    .setName('wfl')
    .setDescription('Post a Win / Fair / Loss trade poll synced with the website')
    .addStringOption(opt => opt.setName('give').setDescription('What you give (e.g. "2x Elytra")').setRequired(true))
    .addStringOption(opt => opt.setName('get').setDescription('What you get (e.g. "1x Dragon Egg")').setRequired(true))
    .addStringOption(opt => opt.setName('note').setDescription('Optional note or context')),

  async execute(interaction, { db, config }) {
    const user = await getLinkedUser(db, interaction.user.id);
    if (!user || !user.ign) {
      return interaction.reply({
        content: '🔗 Link your Minecraft Java IGN first using `/link <your_ign>` so your poll syncs to the website.',
        ephemeral: true,
      });
    }

    const giveSummary = interaction.options.getString('give', true).trim().slice(0, 300);
    const getSummary = interaction.options.getString('get', true).trim().slice(0, 300);
    const note = (interaction.options.getString('note') || '').trim().slice(0, 300);

    const items = await db.prepare('SELECT * FROM value_items').all();
    const { currencies } = await getCurrenciesAndFee(db);
    const giveParsed = parseTradeExpression(giveSummary, items, currencies);
    const getParsed = parseTradeExpression(getSummary, items, currencies);

    const res = await db.prepare(`
      INSERT INTO wfl_posts(author_id, author_ign, give_summary, get_summary, give_total, get_total, note)
      VALUES(?, ?, ?, ?, ?, ?, ?)
    `).run(user.id, user.ign, giveSummary, getSummary, giveParsed.total, getParsed.total, note);

    const payload = await buildWflMessage(db, config, Number(res.lastInsertRowid));
    return interaction.reply(payload);
  },

  async handleButton(interaction, { db, config }) {
    const [, postIdStr, vote] = interaction.customId.split(':');
    const postId = Number(postIdStr);
    if (!postId || !['win', 'fair', 'loss'].includes(vote)) return;

    let user = await getLinkedUser(db, interaction.user.id);
    if (!user) {
      return interaction.reply({
        content: '🔗 Link your Minecraft IGN with `/link <your_ign>` once to vote on W/F/L polls!',
        ephemeral: true,
      });
    }

    await db.prepare(`
      INSERT INTO wfl_votes(post_id, user_id, vote) VALUES(?, ?, ?)
      ON CONFLICT(post_id, user_id) DO UPDATE SET vote = excluded.vote, created = unixepoch()
    `).run(postId, user.id, vote);

    const payload = await buildWflMessage(db, config, postId);
    if (!payload) return interaction.reply({ content: 'Poll no longer exists.', ephemeral: true });
    return interaction.update(payload);
  },
};
