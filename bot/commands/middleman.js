const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { isAdminUser } = require('../config');
const { ensureStaffAccount, getCurrenciesAndFee, getLinkedUser } = require('../db');
const { COLORS, baseEmbed, formatNum, round2 } = require('../embeds');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('middleman')
    .setDescription('Request or manage an official BananaSMP staff middleman')
    .addSubcommand(sub =>
      sub.setName('request')
        .setDescription('Open a new staff middleman request')
        .addStringOption(opt => opt.setName('counterpart_ign').setDescription("Other player's Minecraft IGN").setRequired(true))
        .addStringOption(opt => opt.setName('items').setDescription('Items being traded (e.g. "2x Elytra for Dragon Egg")').setRequired(true))
        .addNumberOption(opt => opt.setName('estimated_cc').setDescription('Estimated trade value in Compressed Coins').setMinValue(0))
        .addStringOption(opt =>
          opt.setName('fee_payer')
            .setDescription('Who pays the middleman fee (10–20% policy)')
            .addChoices(
              { name: 'Split 50/50', value: 'split' },
              { name: 'I pay full fee', value: 'requester' },
              { name: 'Other player pays full fee', value: 'counterpart' },
            ),
        )
        .addStringOption(opt => opt.setName('notes').setDescription('Optional warp / meeting time notes')),
    )
    .addSubcommand(sub =>
      sub.setName('list').setDescription('View your active and recent middleman requests'),
    )
    .addSubcommand(sub =>
      sub.setName('roster').setDescription('View Official Verified BananaSMP Staff Middlemen'),
    )
    .addSubcommand(sub =>
      sub.setName('claim')
        .setDescription('[Staff] Claim a pending middleman request')
        .addIntegerOption(opt => opt.setName('id').setDescription('Middleman request ID').setRequired(true).setMinValue(1)),
    )
    .addSubcommand(sub =>
      sub.setName('complete')
        .setDescription('[Staff] Mark a middleman deal as completed')
        .addIntegerOption(opt => opt.setName('id').setDescription('Middleman request ID').setRequired(true).setMinValue(1))
        .addStringOption(opt => opt.setName('note').setDescription('Optional completion note')),
    )
    .addSubcommand(sub =>
      sub.setName('cancel')
        .setDescription('Cancel a pending middleman request')
        .addIntegerOption(opt => opt.setName('id').setDescription('Middleman request ID').setRequired(true).setMinValue(1))
        .addStringOption(opt => opt.setName('note').setDescription('Optional reason')),
    ),

  async execute(interaction, { db, config, client }) {
    const sub = interaction.options.getSubcommand();
    const admin = isAdminUser(interaction, config);

    if (sub === 'roster') {
      const staff = await db.prepare(`
        SELECT u.id, u.ign, d.username,
               (SELECT count(*) FROM middleman_requests m WHERE m.assigned_admin = u.id AND m.status = 'completed') AS completed_deals
        FROM users u
        LEFT JOIN discord_links d ON d.user_id = u.id
        WHERE u.role = 'admin' AND u.suspended = 0
        ORDER BY completed_deals DESC, u.id ASC
      `).all();

      const embed = baseEmbed(config, COLORS.GREEN)
        .setTitle('🛡️ Official Verified Staff Middlemen')
        .setURL(`${config.siteUrl}/middleman`)
        .setDescription(
          staff.length === 0
            ? 'No staff middlemen registered yet. Never trust unverified players claiming to be staff!'
            : staff.map(s => `• **${s.ign || `@${s.username}`}** — \`${s.completed_deals}\` completed deals`).join('\n'),
        );
      return interaction.reply({ embeds: [embed] });
    }

    if (sub === 'request') {
      const user = await getLinkedUser(db, interaction.user.id);
      if (!user || !user.ign) {
        return interaction.reply({
          content: '🔗 Link your Minecraft Java IGN first using `/link <your_ign>`, then run `/middleman request` again.',
          ephemeral: true,
        });
      }
      if (user.suspended) {
        return interaction.reply({ content: '⛔ Your trading account is currently suspended.', ephemeral: true });
      }

      const counterpartIgn = interaction.options.getString('counterpart_ign', true).trim();
      if (!/^[A-Za-z0-9_]{3,16}$/.test(counterpartIgn)) {
        return interaction.reply({ content: '❌ Counterpart IGN must be 3–16 letters, numbers, or underscores.', ephemeral: true });
      }
      if (counterpartIgn.toLowerCase() === user.ign.toLowerCase()) {
        return interaction.reply({ content: '❌ You cannot request a middleman with yourself.', ephemeral: true });
      }

      const itemsSummary = interaction.options.getString('items', true).trim().slice(0, 500);
      const est = round2(interaction.options.getNumber('estimated_cc') || 0);
      const feePayer = interaction.options.getString('fee_payer') || 'split';
      const notes = (interaction.options.getString('notes') || '').trim().slice(0, 500);
      const { middlemanFeePercent } = await getCurrenciesAndFee(db);
      const estFee = round2(est * (middlemanFeePercent / 100));

      const res = await db.prepare(`
        INSERT INTO middleman_requests(requester_id, requester_ign, counterpart_ign, items_summary, estimated_value, fee_payer, notes)
        VALUES(?, ?, ?, ?, ?, ?, ?)
      `).run(user.id, user.ign, counterpartIgn, itemsSummary, est, feePayer, notes);
      const reqId = Number(res.lastInsertRowid);

      const embed = baseEmbed(config, COLORS.GOLD)
        .setTitle(`⚖️ Middleman Request #${reqId} Opened`)
        .setURL(`${config.siteUrl}/middleman/${reqId}`)
        .addFields(
          { name: 'Players', value: `\`${user.ign}\` ↔ \`${counterpartIgn}\``, inline: true },
          { name: 'Fee Payer', value: `${feePayer} (${middlemanFeePercent}% policy)`, inline: true },
          { name: 'Items', value: itemsSummary, inline: false },
        );

      if (est > 0) {
        embed.addFields({
          name: 'Estimated Value & Fee',
          value: `**${formatNum(est)} CC** · Est. ${middlemanFeePercent}% fee: **${formatNum(estFee)} CC**${feePayer === 'split' ? ` (${formatNum(estFee / 2)} CC each)` : ''}`,
          inline: false,
        });
      }
      if (notes) embed.addFields({ name: 'Notes', value: notes, inline: false });

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setLabel('Open Live Middleman Room')
          .setStyle(ButtonStyle.Link)
          .setURL(`${config.siteUrl}/middleman/${reqId}`),
      );

      // Optional staff alert channel
      if (config.middlemanChannelId && client?.channels) {
        client.channels.fetch(config.middlemanChannelId)
          .then(ch => ch?.isTextBased?.() && ch.send({ content: `🔔 New Middleman Request **#${reqId}** ready to claim (\`/middleman claim ${reqId}\`)`, embeds: [embed], components: [row] }))
          .catch(() => {});
      }

      return interaction.reply({ embeds: [embed], components: [row] });
    }

    if (sub === 'list') {
      const user = await getLinkedUser(db, interaction.user.id);
      if (!user) {
        return interaction.reply({ content: '🔗 Link your Minecraft IGN first with `/link <your_ign>`.', ephemeral: true });
      }
      const rows = await db.prepare(`
        SELECT * FROM middleman_requests
        WHERE requester_id = ? OR LOWER(counterpart_ign) = LOWER(?)
        ORDER BY id DESC LIMIT 10
      `).all(user.id, user.ign || '');

      const embed = baseEmbed(config, COLORS.GOLD)
        .setTitle(`⚖️ Your Middleman Requests (${user.ign})`)
        .setURL(`${config.siteUrl}/middleman`)
        .setDescription(
          rows.length === 0
            ? 'You have no middleman requests yet. Use `/middleman request` to open one.'
            : rows.map(r => `**#${r.id}** [\`${r.status.toUpperCase()}\`] · ${r.requester_ign} ↔ ${r.counterpart_ign}\n└ ${r.items_summary} · [Open Room](${config.siteUrl}/middleman/${r.id})`).join('\n\n'),
        );
      return interaction.reply({ embeds: [embed], ephemeral: true });
    }

    const reqId = interaction.options.getInteger('id', true);
    const req = await db.prepare('SELECT * FROM middleman_requests WHERE id = ?').get(reqId);
    if (!req) {
      return interaction.reply({ content: `❌ Middleman request #${reqId} not found.`, ephemeral: true });
    }

    if (sub === 'claim') {
      if (!admin) return interaction.reply({ content: '⛔ Only authorized BananaSMP staff can claim middleman requests.', ephemeral: true });
      if (req.status !== 'pending') {
        return interaction.reply({ content: `❌ Request #${reqId} is already \`${req.status}\`.`, ephemeral: true });
      }
      const staffUser = await ensureStaffAccount(db, interaction.user);
      await db.prepare("UPDATE middleman_requests SET status='claimed', assigned_admin=?, updated=unixepoch() WHERE id=?")
        .run(staffUser.id, reqId);
      return interaction.reply({
        embeds: [
          baseEmbed(config, COLORS.GOLD)
            .setTitle(`✅ Claimed Middleman Request #${reqId}`)
            .setDescription(`**${staffUser.ign}** is now assigned to **${req.requester_ign} ↔ ${req.counterpart_ign}**.\n[Open Room](${config.siteUrl}/middleman/${reqId})`),
        ],
      });
    }

    if (sub === 'complete') {
      if (!admin) return interaction.reply({ content: '⛔ Only authorized BananaSMP staff can complete middleman requests.', ephemeral: true });
      if (!['pending', 'claimed'].includes(req.status)) {
        return interaction.reply({ content: `❌ Request #${reqId} is already \`${req.status}\`.`, ephemeral: true });
      }
      const staffUser = await ensureStaffAccount(db, interaction.user);
      const note = (interaction.options.getString('note') || 'Completed via Discord staff command.').trim().slice(0, 500);
      await db.prepare("UPDATE middleman_requests SET status='completed', assigned_admin=COALESCE(assigned_admin, ?), resolution_note=?, updated=unixepoch() WHERE id=?")
        .run(staffUser.id, note, reqId);
      return interaction.reply({
        embeds: [
          baseEmbed(config, COLORS.GREEN)
            .setTitle(`🎉 Middleman Deal #${reqId} Completed`)
            .setDescription(`**${req.requester_ign} ↔ ${req.counterpart_ign}**\nItems: ${req.items_summary}\nStaff note: *${note}*`),
        ],
      });
    }

    if (sub === 'cancel') {
      const user = await getLinkedUser(db, interaction.user.id);
      const isOwner = user && user.id === req.requester_id;
      if (!admin && !isOwner) {
        return interaction.reply({ content: '⛔ Only the requester or BananaSMP staff can cancel this request.', ephemeral: true });
      }
      if (!admin && req.status !== 'pending') {
        return interaction.reply({ content: '❌ Once claimed by staff, only staff can cancel this request.', ephemeral: true });
      }
      if (!['pending', 'claimed'].includes(req.status)) {
        return interaction.reply({ content: `❌ Request #${reqId} is already \`${req.status}\`.`, ephemeral: true });
      }
      const note = (interaction.options.getString('note') || 'Cancelled via Discord.').trim().slice(0, 500);
      await db.prepare("UPDATE middleman_requests SET status='cancelled', resolution_note=?, updated=unixepoch() WHERE id=?")
        .run(note, reqId);
      return interaction.reply({
        embeds: [
          baseEmbed(config, COLORS.RED)
            .setTitle(`❌ Middleman Request #${reqId} Cancelled`)
            .setDescription(`Reason: *${note}*`),
        ],
      });
    }
  },
};
