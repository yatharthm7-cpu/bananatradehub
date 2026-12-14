const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { COLORS, baseEmbed } = require('../embeds');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('help')
    .setDescription('View all BananaSMP Trading Hub bot commands'),

  async execute(interaction, { config }) {
    const embed = baseEmbed(config, COLORS.GOLD)
      .setTitle('🍌 BananaSMP Trading Hub — Bot Commands')
      .setURL(config.siteUrl)
      .addFields(
        {
          name: '🪙 Values & Calculator',
          value: [
            '`/value <item>` — Check item value in CC, Compact & End Coins',
            '`/values [category] [page]` — Browse BoxPvP Value List (9/page)',
            '`/changes` — Latest value updates & market trends',
            '`/calc <give> <get>` — Instant Win / Fair / Loss calculator',
            '`/convert <amount> <from>` — Convert between CC, Compact & End',
          ].join('\n'),
        },
        {
          name: '🏪 Trading, W/F/L & Middleman',
          value: [
            '`/trades [category] [search]` — Browse live Trading Post ads',
            '`/middleman request` — Open a staff middleman request',
            '`/middleman list` / `roster` — Your requests & verified staff',
            '`/wfl <give> <get>` — Post an interactive Win / Fair / Loss poll',
            '`/profile [ign]` — View verified player reputation',
            '`/link <ign>` — Link your Minecraft Java IGN',
          ].join('\n'),
        },
        {
          name: '🌐 Network & Staff',
          value: [
            '`/server` — Live `play.bananasmp.net` status & official links',
            '`/admin set-value | set-rate | set-fee | queue` — *(Admin only)*',
          ].join('\n'),
        },
      );

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setLabel('Open Trading Hub').setStyle(ButtonStyle.Link).setURL(config.siteUrl),
      new ButtonBuilder().setLabel('Official Store').setStyle(ButtonStyle.Link).setURL(config.storeUrl),
      new ButtonBuilder().setLabel('Use FastClient').setStyle(ButtonStyle.Link).setURL(config.fastClientUrl),
    );

    return interaction.reply({ embeds: [embed], components: [row], ephemeral: true });
  },
};
