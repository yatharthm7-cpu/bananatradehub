const { SlashCommandBuilder } = require('discord.js');
const { isAdminUser } = require('../config');
const { ensureStaffAccount, getCurrenciesAndFee } = require('../db');
const { COLORS, baseEmbed, formatNum, round2 } = require('../embeds');
const { transaction } = require('../../server/db');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('admin')
    .setDescription('[Admin] Manage BoxPvP values, currency rates, middleman fee & review queue')
    .addSubcommand(sub =>
      sub.setName('set-value')
        .setDescription('Add or update a BoxPvP item value in Compressed Coins')
        .addStringOption(opt => opt.setName('item').setDescription('Item name').setRequired(true).setAutocomplete(true))
        .addNumberOption(opt => opt.setName('value_cc').setDescription('New value in Compressed Coins (CC)').setRequired(true).setMinValue(0.01))
        .addStringOption(opt =>
          opt.setName('demand')
            .setDescription('Demand tier')
            .addChoices({ name: 'High', value: 'High' }, { name: 'Mid', value: 'Mid' }, { name: 'Low', value: 'Low' }),
        )
        .addStringOption(opt =>
          opt.setName('category')
            .setDescription('Item category (used when adding a new item)')
            .addChoices(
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
        .addStringOption(opt => opt.setName('note').setDescription('Reason for value change')),
    )
    .addSubcommand(sub =>
      sub.setName('set-rate')
        .setDescription('Update a BoxPvP currency conversion rate (in Compressed Coins)')
        .addStringOption(opt =>
          opt.setName('currency')
            .setDescription('Currency to update')
            .setRequired(true)
            .addChoices(
              { name: 'Compact Compressed Coin', value: 'compact' },
              { name: 'Compressed End Coin', value: 'end' },
            ),
        )
        .addNumberOption(opt => opt.setName('rate').setDescription('Value in Compressed Coins (CC)').setRequired(true).setMinValue(0.01)),
    )
    .addSubcommand(sub =>
      sub.setName('set-fee')
        .setDescription('Update the global middleman fee percentage (10–20% policy)')
        .addNumberOption(opt => opt.setName('percent').setDescription('Fee % (e.g. 15)').setRequired(true).setMinValue(0).setMaxValue(50)),
    )
    .addSubcommand(sub =>
      sub.setName('queue').setDescription('Check pending item reviews, open disputes & middleman requests'),
    ),

  async autocomplete(interaction, { db }) {
    const focused = interaction.options.getFocused().trim().toLowerCase();
    const items = await db.prepare('SELECT name, value FROM value_items ORDER BY value DESC').all();
    const matches = items
      .filter(i => !focused || i.name.toLowerCase().includes(focused))
      .slice(0, 25)
      .map(i => ({ name: `${i.name} (${formatNum(i.value)} CC)`, value: i.name }));
    await interaction.respond(matches);
  },

  async execute(interaction, { db, config }) {
    if (!isAdminUser(interaction, config)) {
      return interaction.reply({ content: '⛔ Administrator access required.', ephemeral: true });
    }

    const sub = interaction.options.getSubcommand();
    const staff = await ensureStaffAccount(db, interaction.user);

    if (sub === 'set-value') {
      const name = interaction.options.getString('item', true).trim().slice(0, 80);
      const newVal = round2(interaction.options.getNumber('value_cc', true));
      const demand = interaction.options.getString('demand') || null;
      const category = interaction.options.getString('category') || 'Rare';
      const note = (interaction.options.getString('note') || 'Updated via Discord admin command').trim().slice(0, 240);

      const existing = await db.prepare('SELECT * FROM value_items WHERE LOWER(name) = LOWER(?)').get(name);
      if (existing) {
        const trend = newVal > existing.value ? 'up' : newVal < existing.value ? 'down' : 'stable';
        const nextDemand = demand || existing.demand;
        await transaction(db, async () => {
          await db.prepare('UPDATE value_items SET value = ?, demand = ?, trend = ?, updated = unixepoch() WHERE id = ?')
            .run(newVal, nextDemand, trend, existing.id);
          await db.prepare('INSERT INTO value_changes(item_id, item_name, old_value, new_value, note, actor) VALUES(?, ?, ?, ?, ?, ?)')
            .run(existing.id, existing.name, existing.value, newVal, note, staff.id);
        });
        return interaction.reply({
          embeds: [
            baseEmbed(config, COLORS.GREEN)
              .setTitle(`✅ Updated ${existing.name}`)
              .setDescription(`**${formatNum(existing.value)} CC → ${formatNum(newVal)} CC** · Demand: **${nextDemand}**\n*${note}*`),
          ],
        });
      }

      const nextDemand = demand || 'Mid';
      const res = await db.prepare('INSERT INTO value_items(name, category, value, demand, trend) VALUES(?, ?, ?, ?, ?)')
        .run(name, category, newVal, nextDemand, 'stable');
      await db.prepare('INSERT INTO value_changes(item_id, item_name, old_value, new_value, note, actor) VALUES(?, ?, ?, ?, ?, ?)')
        .run(Number(res.lastInsertRowid), name, newVal, newVal, note, staff.id);
      return interaction.reply({
        embeds: [
          baseEmbed(config, COLORS.GREEN)
            .setTitle(`✅ Added ${name}`)
            .setDescription(`Category: **${category}** · Value: **${formatNum(newVal)} CC** · Demand: **${nextDemand}**`),
        ],
      });
    }

    if (sub === 'set-rate') {
      const target = interaction.options.getString('currency', true);
      const rate = round2(interaction.options.getNumber('rate', true));
      const { currencies } = await getCurrenciesAndFee(db);
      const cur = target === 'compact' ? currencies[1] : currencies[2];
      if (!cur) return interaction.reply({ content: '❌ Currency not found.', ephemeral: true });

      await db.prepare('UPDATE currencies SET rate = ? WHERE id = ?').run(rate, cur.id);
      return interaction.reply({
        embeds: [
          baseEmbed(config, COLORS.GOLD)
            .setTitle(`💱 Currency Rate Updated`)
            .setDescription(`**1 ${cur.name}** = **${formatNum(rate)} Compressed Coins (CC)**`),
        ],
      });
    }

    if (sub === 'set-fee') {
      const pct = round2(interaction.options.getNumber('percent', true));
      await db.prepare("INSERT INTO app_meta(key, value) VALUES('middleman_fee_percent', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
        .run(String(pct));
      return interaction.reply({
        embeds: [
          baseEmbed(config, COLORS.GOLD)
            .setTitle('⚖️ Middleman Fee Updated')
            .setDescription(`Global middleman fee is now **${formatNum(pct)}%** (synced live with the website and calculator).`),
        ],
      });
    }

    if (sub === 'queue') {
      const [review, disputes, mm] = await Promise.all([
        db.prepare("SELECT count(*) AS total FROM listings WHERE status = 'review'").get(),
        db.prepare("SELECT count(*) AS total FROM disputes WHERE status = 'open'").get(),
        db.prepare("SELECT count(*) AS total FROM middleman_requests WHERE status IN ('pending', 'claimed')").get(),
      ]);
      const embed = baseEmbed(config, COLORS.AMBER)
        .setTitle('🛡️ Admin Moderation Queue')
        .setURL(`${config.siteUrl}/admin`)
        .addFields(
          { name: 'Item Reviews', value: `**${review.total}** waiting`, inline: true },
          { name: 'Open Disputes', value: `**${disputes.total}** open`, inline: true },
          { name: 'Active Middleman', value: `**${mm.total}** pending/claimed`, inline: true },
        );
      return interaction.reply({ embeds: [embed], ephemeral: true });
    }
  },
};
