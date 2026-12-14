const { SlashCommandBuilder } = require('discord.js');
const { isAdminUser } = require('../config');
const { linkDiscordIgn } = require('../db');
const { COLORS, baseEmbed } = require('../embeds');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('link')
    .setDescription('Link or update your Minecraft Java IGN on BananaSMP Trading Hub')
    .addStringOption(opt =>
      opt.setName('ign').setDescription('Your Minecraft Java username (3–16 characters)').setRequired(true),
    ),

  async execute(interaction, { db, config }) {
    const ign = interaction.options.getString('ign', true).trim();
    const isAdmin = isAdminUser(interaction, config);

    try {
      const result = await linkDiscordIgn(db, interaction.user, ign, { isAdmin, verified: true });
      const embed = baseEmbed(config, COLORS.GREEN)
        .setTitle(result.updated ? '✅ Minecraft IGN Updated' : '✅ Minecraft IGN Linked')
        .setDescription(`Your Discord account is now linked to **${result.ign}**.\nYou can now use \`/middleman request\`, \`/wfl\`, and trade on [BananaSMP Trading Hub](${config.siteUrl}).`)
        .setThumbnail(`https://mc-heads.net/avatar/${encodeURIComponent(result.ign)}/128`);
      return interaction.reply({ embeds: [embed], ephemeral: true });
    } catch (err) {
      return interaction.reply({ content: `❌ ${err.message}`, ephemeral: true });
    }
  },
};
