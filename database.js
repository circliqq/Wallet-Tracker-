const fs = require('fs');
const path = require('path');

const DB_FILE = path.join(__dirname, 'data.json');

// Load or initialize data
function load() {
  if (!fs.existsSync(DB_FILE)) {
    const init = { wallets: [], seen_sales: {} };
    fs.writeFileSync(DB_FILE, JSON.stringify(init, null, 2));
    return init;
  }
  try {
    return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  } catch {
    return { wallets: [], seen_sales: {} };
  }
}

function save(data) {
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
}

module.exports = {
  addWallet(address, nickname, guildId, channelId, chain = 'all') {
    const data = load();
    const exists = data.wallets.find(
      w => w.address === address.toLowerCase() && w.guild_id === guildId
    );
    if (exists) return { success: false, error: 'Wallet already tracked in this server!' };

    data.wallets.push({
      id: Date.now(),
      address: address.toLowerCase(),
      nickname,
      chain,
      guild_id: guildId,
      channel_id: channelId,
      added_at: Math.floor(Date.now() / 1000)
    });
    save(data);
    return { success: true };
  },

  removeWallet(address, guildId) {
    const data = load();
    const before = data.wallets.length;
    data.wallets = data.wallets.filter(
      w => !(w.address === address.toLowerCase() && w.guild_id === guildId)
    );
    save(data);
    return data.wallets.length < before;
  },

  listWallets(guildId) {
    return load().wallets.filter(w => w.guild_id === guildId);
  },

  getAllWallets() {
    return load().wallets;
  },

  updateChannel(address, guildId, channelId) {
    const data = load();
    const w = data.wallets.find(
      w => w.address === address.toLowerCase() && w.guild_id === guildId
    );
    if (w) { w.channel_id = channelId; save(data); return true; }
    return false;
  },

  markSeen(txKey, guildId) {
    const data = load();
    const key = `${guildId}:${txKey}`;
    if (data.seen_sales[key]) return false;
    data.seen_sales[key] = Math.floor(Date.now() / 1000);
    save(data);
    return true;
  },

  cleanup() {
    const data = load();
    const cutoff = Math.floor(Date.now() / 1000) - 7 * 24 * 60 * 60;
    for (const key of Object.keys(data.seen_sales)) {
      if (data.seen_sales[key] < cutoff) delete data.seen_sales[key];
    }
    save(data);
  }
};
