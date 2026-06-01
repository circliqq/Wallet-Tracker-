const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const db = require('./database');

// ─── /addwallet ───────────────────────────────────────────────────────────────
const addWallet = {
  data: new SlashCommandBuilder()
    .setName('addwallet')
    .setDescription('Track a wallet for NFT buy/sell alerts')
    .addStringOption(opt =>
      opt.setName('address')
        .setDescription('Wallet address (ETH 0x... or Solana base58)')
        .setRequired(true))
    .addStringOption(opt =>
      opt.setName('nickname')
        .setDescription('A friendly name for this wallet')
        .setRequired(true)),

  async execute(interaction) {
    const address  = interaction.options.getString('address').trim();
    const nickname = interaction.options.getString('nickname').trim();
    const guildId  = interaction.guildId;
    const channelId = interaction.channelId;

    // Basic validation
    const isEVM = /^0x[a-fA-F0-9]{40}$/.test(address);
    const isSOL = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address);

    if (!isEVM && !isSOL) {
      return interaction.reply({
        content: '❌ Invalid address. Provide a valid ETH address (0x...) or Solana address.',
        ephemeral: true
      });
    }

    const chain = isSOL ? 'solana' : 'all';
    const result = db.addWallet(address, nickname, guildId, channelId, chain);

    if (!result.success) {
      return interaction.reply({ content: `❌ ${result.error}`, ephemeral: true });
    }

    const chainLabel = isSOL ? '◎ Solana' : '🔷 ETH + 🔵 Base + 🟣 Polygon';

    const embed = new EmbedBuilder()
      .setColor(0x44FF88)
      .setTitle('✅ Wallet Added!')
      .addFields(
        { name: '👤 Nickname', value: nickname,    inline: true },
        { name: '📋 Address',  value: `\`${address.slice(0, 10)}...${address.slice(-6)}\``, inline: true },
        { name: '⛓️ Chains',   value: chainLabel,  inline: true },
      )
      .setDescription('Alerts will appear in this channel when this wallet buys or sells NFTs.')
      .setTimestamp();

    return interaction.reply({ embeds: [embed] });
  }
};

// ─── /removewallet ────────────────────────────────────────────────────────────
const removeWallet = {
  data: new SlashCommandBuilder()
    .setName('removewallet')
    .setDescription('Stop tracking a wallet')
    .addStringOption(opt =>
      opt.setName('address')
        .setDescription('Wallet address to remove')
        .setRequired(true)),

  async execute(interaction) {
    const address = interaction.options.getString('address').trim();
    const guildId = interaction.guildId;

    const removed = db.removeWallet(address, guildId);

    if (!removed) {
      return interaction.reply({
        content: `❌ Wallet \`${address.slice(0, 10)}...\` not found in tracking list.`,
        ephemeral: true
      });
    }

    return interaction.reply({
      content: `✅ Wallet \`${address.slice(0, 10)}...\` removed from tracking.`,
      ephemeral: true
    });
  }
};

// ─── /listwallet ──────────────────────────────────────────────────────────────
const listWallets = {
  data: new SlashCommandBuilder()
    .setName('listwallet')
    .setDescription('Show all tracked wallets in this server'),

  async execute(interaction) {
    const guildId = interaction.guildId;
    const wallets = db.listWallets(guildId);

    if (wallets.length === 0) {
      return interaction.reply({
        content: '📭 No wallets tracked yet. Use `/addwallet` to start tracking.',
        ephemeral: true
      });
    }

    const embed = new EmbedBuilder()
      .setColor(0x5865F2)
      .setTitle(`📋 Tracked Wallets (${wallets.length})`)
      .setTimestamp();

    for (const w of wallets) {
      const short = `${w.address.slice(0, 8)}...${w.address.slice(-6)}`;
      const chainLabel = w.chain === 'solana' ? '◎ Solana' : '🔷 ETH/Base/Polygon';
      embed.addFields({
        name: `${w.nickname}  ·  ${chainLabel}`,
        value: `\`${short}\``,
        inline: false
      });
    }

    return interaction.reply({ embeds: [embed], ephemeral: true });
  }
};

// ─── /setalertchannel ─────────────────────────────────────────────────────────
const setChannel = {
  data: new SlashCommandBuilder()
    .setName('setalertchannel')
    .setDescription('Set the current channel as alert channel for a wallet')
    .addStringOption(opt =>
      opt.setName('address')
        .setDescription('Wallet address')
        .setRequired(true)),

  async execute(interaction) {
    const address   = interaction.options.getString('address').trim().toLowerCase();
    const guildId   = interaction.guildId;
    const channelId = interaction.channelId;

    const wallets = db.listWallets(guildId);
    const wallet  = wallets.find(w => w.address === address);

    if (!wallet) {
      return interaction.reply({
        content: '❌ Wallet not found. Add it first with `/addwallet`.',
        ephemeral: true
      });
    }

    db.updateChannel(address, guildId, channelId);

    return interaction.reply({
      content: `✅ Alerts for \`${wallet.nickname}\` will now appear in <#${channelId}>.`,
      ephemeral: true
    });
  }
};

module.exports = { addWallet, removeWallet, listWallets, setChannel };
