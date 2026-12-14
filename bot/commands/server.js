const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { COLORS, baseEmbed } = require('../embeds');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('server')
    .setDescription('Check live BananaSMP server status, player count & official links'),

  async execute(interaction, { config }) {
    await interaction.deferReply();
    let online = false;
    let playersOnline = 0;
    let playersMax = 0;
    let version = 'Java Edition';

    try {
      const res = await fetch(`https://api.mcsrvstat.us/3/${encodeURIComponent(config.serverIp)}`, {
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok) {
        const data = await res.json();
        online = Boolean(data.online);
        playersOnline = Number(data.players?.online || 0);
        playersMax = Number(data.players?.max || 0);
        if (data.version) version = String(data.version);
      }
    } catch {
      // Keep graceful offline fallback
    }

    const embed = baseEmbed(config, online ? COLORS.GREEN : COLORS.AMBER)
      .setTitle('🍌 BananaSMP — Official BoxPvP Network')
      .setDescription('Join the realm, check live Compressed Coin values, and trade safely with official staff middlemen.')
      .addFields(
        { name: 'Server IP', value: `\`${config.serverIp}\``, inline: true },
        { name: 'Status', value: online ? `🟢 Online (${playersOnline}/${playersMax})` : '🟡 Status Unavailable', inline: true },
        { name: 'Version', value: version, inline: true },
        {
          name: 'Official Links',
          value: [
            `• **Trading Hub:** ${config.siteUrl}`,
            `• **Webstore:** ${config.storeUrl}`,
            `• **Official Discord:** ${config.discordInvite}`,
            `• **Use FastClient to play:** ${config.fastClientUrl}`,
          ].join('\n'),
          inline: false,
        },
      );

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setLabel('Trading Hub').setStyle(ButtonStyle.Link).setURL(config.siteUrl),
      new ButtonBuilder().setLabel('Official Store').setStyle(ButtonStyle.Link).setURL(config.storeUrl),
      new ButtonBuilder().setLabel('Use FastClient').setStyle(ButtonStyle.Link).setURL(config.fastClientUrl),
    );

    return interaction.editReply({ embeds: [embed], components: [row] });
  },
};
