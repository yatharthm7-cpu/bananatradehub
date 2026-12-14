require('dotenv').config();
const { PermissionFlagsBits } = require('discord.js');

function readBotConfig(env = process.env) {
  const adminIds = (env.DISCORD_ADMIN_USER_IDS || '')
    .split(',')
    .map(s => s.trim())
    .filter(s => /^\d{17,20}$/.test(s));

  const siteUrl = (env.SITE_URL || 'https://bananatradehub.vercel.app').replace(/\/+$/, '');

  return {
    token: env.DISCORD_TOKEN || '',
    clientId: env.DISCORD_CLIENT_ID || '',
    guildId: env.GUILD_ID || '',
    adminIds,
    verifiedRoleId: env.DISCORD_VERIFIED_ROLE_ID || '',
    tradeFeedChannelId: env.DISCORD_TRADE_FEED_CHANNEL_ID || '',
    tradeRadarRoleId: env.DISCORD_TRADE_RADAR_ROLE_ID || '',
    middlemanChannelId: env.DISCORD_MIDDLEMAN_CHANNEL_ID || '',
    siteUrl,
    serverIp: 'play.bananasmp.net',
    storeUrl: 'https://store.bananasmp.net/',
    discordInvite: env.DISCORD_INVITE_URL || 'https://discord.gg/bananasmp',
    fastClientUrl: 'https://discord.gg/fastclient',
  };
}

function isAdminUser(interaction, config = readBotConfig()) {
  if (!interaction?.user?.id) return false;
  if (config.adminIds.includes(interaction.user.id)) return true;
  if (interaction.memberPermissions?.has?.(PermissionFlagsBits.Administrator)) return true;
  return false;
}

module.exports = { readBotConfig, isAdminUser };
