require('dotenv').config();
const { Client, GatewayIntentBits, REST, Routes, Collection } = require('discord.js');
const { addWallet, removeWallet, listWallets, setChannel } = require('./commands');
const { pollWallets } = require('./tracker');

// ─── CONFIG ───────────────────────────────────────────────────────────────────
const config = {
  DISCORD_TOKEN:      process.env.DISCORD_TOKEN,
  CLIENT_ID:          process.env.CLIENT_ID,
  ALCHEMY_API_KEY:    process.env.ALCHEMY_API_KEY || '',
  HELIUS_API_KEY:     process.env.HELIUS_API_KEY || '',
  POLL_INTERVAL_MS:   parseInt(process.env.POLL_INTERVAL_MS || '60000'), // 60 seconds default
};

if (!config.DISCORD_TOKEN || !config.CLIENT_ID) {
  console.error('❌ Missing DISCORD_TOKEN or CLIENT_ID in .env file!');
  console.error('   Copy .env.example to .env and fill in the values.');
  process.exit(1);
}

// ─── DISCORD CLIENT ───────────────────────────────────────────────────────────
const client = new Client({
  intents: [GatewayIntentBits.Guilds]
});

// Register commands
const commands = new Collection();
for (const cmd of [addWallet, removeWallet, listWallets, setChannel]) {
  commands.set(cmd.data.name, cmd);
}

// ─── REGISTER SLASH COMMANDS ──────────────────────────────────────────────────
async function registerCommands() {
  const rest = new REST().setToken(config.DISCORD_TOKEN);
  const commandData = commands.map(c => c.data.toJSON());

  try {
    console.log('⏳ Registering slash commands...');
    await rest.put(Routes.applicationCommands(config.CLIENT_ID), { body: commandData });
    console.log('✅ Slash commands registered globally.');
  } catch (e) {
    console.error('❌ Failed to register commands:', e.message);
  }
}

// ─── EVENT: READY ─────────────────────────────────────────────────────────────
client.once('ready', async () => {
  console.log(`\n🤖 Wallet Tracker Bot is online as: ${client.user.tag}`);
  console.log(`📡 Tracking NFTs on: ETH, Base, Polygon, Solana`);
  console.log(`⏱️  Poll interval: ${config.POLL_INTERVAL_MS / 1000}s\n`);

  await registerCommands();

  // Start polling loop
  console.log('🔍 Starting wallet polling loop...');
  pollWallets(client, config); // first run immediately
  setInterval(() => pollWallets(client, config), config.POLL_INTERVAL_MS);
});

// ─── EVENT: INTERACTION ───────────────────────────────────────────────────────
client.on('interactionCreate', async interaction => {
  if (!interaction.isChatInputCommand()) return;

  const command = commands.get(interaction.commandName);
  if (!command) return;

  try {
    await command.execute(interaction);
  } catch (e) {
    console.error(`[Command Error] /${interaction.commandName}:`, e);
    const msg = { content: '❌ An error occurred. Please try again.', ephemeral: true };
    if (interaction.replied || interaction.deferred) {
      await interaction.followUp(msg);
    } else {
      await interaction.reply(msg);
    }
  }
});

// ─── LOGIN ────────────────────────────────────────────────────────────────────
client.login(config.DISCORD_TOKEN);
