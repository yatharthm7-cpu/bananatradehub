const { ActivityType, Client, Events, GatewayIntentBits } = require('discord.js');
const { readBotConfig } = require('./config');
const { openBotDatabase } = require('./db');
const { loadCommands } = require('./commands');

async function startBot() {
  const config = readBotConfig();
  if (!config.token) {
    throw new Error('Set DISCORD_TOKEN in .env before starting the bot.');
  }

  const db = await openBotDatabase();
  const commands = loadCommands();
  const client = new Client({
    intents: [GatewayIntentBits.Guilds],
  });

  client.once(Events.ClientReady, readyClient => {
    console.log(`🍌 BananaSMP Trading Hub Bot logged in as ${readyClient.user.tag} (${commands.size} commands loaded)`);
    readyClient.user.setPresence({
      activities: [{ name: `${config.serverIp} · /values & /calc`, type: ActivityType.Playing }],
      status: 'online',
    });
  });

  client.on(Events.InteractionCreate, async interaction => {
    const ctx = { db, config, client };
    try {
      if (interaction.isAutocomplete()) {
        const cmd = commands.get(interaction.commandName);
        if (cmd?.autocomplete) {
          await cmd.autocomplete(interaction, ctx);
        }
        return;
      }

      if (interaction.isButton()) {
        const prefix = interaction.customId.split(':')[0];
        const cmd = commands.get(prefix);
        if (cmd?.handleButton) {
          await cmd.handleButton(interaction, ctx);
        }
        return;
      }

      if (interaction.isChatInputCommand()) {
        const cmd = commands.get(interaction.commandName);
        if (!cmd) return;
        await cmd.execute(interaction, ctx);
      }
    } catch (err) {
      console.error('Bot interaction error:', err);
      const msg = { content: '⚠️ Something went wrong while running that command. Please try again.', ephemeral: true };
      if (interaction.isRepliable()) {
        if (interaction.replied || interaction.deferred) {
          await interaction.followUp(msg).catch(() => {});
        } else {
          await interaction.reply(msg).catch(() => {});
        }
      }
    }
  });

  const shutdown = async () => {
    console.log('Shutting down BananaSMP bot...');
    try { await client.destroy(); } catch {}
    try { db.close(); } catch {}
    process.exit(0);
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);

  await client.login(config.token);
  return { client, db };
}

if (require.main === module) {
  startBot().catch(err => {
    console.error('❌ Failed to start bot:', err.message || err);
    process.exit(1);
  });
}

module.exports = { startBot };
