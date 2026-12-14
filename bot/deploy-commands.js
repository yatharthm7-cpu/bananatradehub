const { REST, Routes } = require('discord.js');
const { readBotConfig } = require('./config');
const { commandJson } = require('./commands');

async function deploy() {
  const config = readBotConfig();
  if (!config.token || !config.clientId) {
    throw new Error('Set DISCORD_TOKEN and DISCORD_CLIENT_ID in .env before deploying commands.');
  }

  const isGlobal = process.argv.includes('--global');
  if (!isGlobal && !config.guildId) {
    throw new Error('Set GUILD_ID in .env for instant guild command deployment, or pass --global.');
  }

  const rest = new REST({ version: '10' }).setToken(config.token);
  const body = commandJson();
  const route = isGlobal
    ? Routes.applicationCommands(config.clientId)
    : Routes.applicationGuildCommands(config.clientId, config.guildId);

  console.log(`Deploying ${body.length} BananaSMP Trading Hub slash commands (${isGlobal ? 'GLOBAL' : `guild ${config.guildId}`})...`);
  const result = await rest.put(route, { body });
  console.log(`✅ Successfully registered ${Array.isArray(result) ? result.length : body.length} commands.`);
}

deploy().catch(err => {
  console.error('❌ Failed to deploy commands:', err.message || err);
  process.exit(1);
});
