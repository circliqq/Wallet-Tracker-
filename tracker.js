const fetch = require('node-fetch');
const db = require('./database');

// ─── ALCHEMY CHAIN CONFIG ─────────────────────────────────────────────────────

const ALCHEMY_CHAINS = {
  ethereum: { name: 'Ethereum', symbol: 'ETH', host: 'eth-mainnet.g.alchemy.com',     explorer: 'https://etherscan.io/tx/',      icon: '🔷' },
  base:     { name: 'Base',     symbol: 'ETH', host: 'base-mainnet.g.alchemy.com',    explorer: 'https://basescan.org/tx/',      icon: '🔵' },
  polygon:  { name: 'Polygon',  symbol: 'POL', host: 'polygon-mainnet.g.alchemy.com', explorer: 'https://polygonscan.com/tx/',   icon: '🟣' },
};

const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000';

// ─── ALCHEMY — NFT SALES (buy/sell) ──────────────────────────────────────────

async function fetchAlchemySales(walletAddress, chainKey, apiKey, type) {
  if (!apiKey) return [];
  const chain = ALCHEMY_CHAINS[chainKey];
  const param = type === 'sell' ? 'sellerAddress' : 'buyerAddress';
  const url = `https://${chain.host}/nft/v3/${apiKey}/getNFTSales?${param}=${walletAddress}&limit=20&order=desc`;
  try {
    const res = await fetch(url);
    const data = await res.json();
    if (!res.ok) { console.log(`[Alchemy Sales Error] ${chainKey}:`, data.error?.message); return []; }
    return data.nftSales || [];
  } catch (e) {
    console.log(`[Alchemy Sales Exception] ${chainKey}:`, e.message);
    return [];
  }
}

function formatAlchemySaleAlert(sale, wallet, chainKey, type) {
  const chain = ALCHEMY_CHAINS[chainKey];
  const isSell = type === 'sell';

  const priceWei = BigInt(sale.sellerFee?.amount || sale.royaltyFee?.amount || '0');
  // Use taker price for actual sale price
  const rawPrice = sale.sellerFee?.amount || '0';
  const decimals = sale.sellerFee?.decimals ?? 18;
  const price = Number(BigInt(rawPrice)) / Math.pow(10, decimals);

  const marketplace = sale.marketplace || 'Unknown';
  const txHash = sale.transactionHash || '';
  const contract = sale.contractAddress || '';
  const tokenId = sale.tokenId || '?';
  const amount = parseInt(sale.quantity || '1');
  const timestamp = sale.blockTimestamp ? Math.floor(new Date(sale.blockTimestamp).getTime() / 1000) : Math.floor(Date.now() / 1000);

  return {
    type,
    isSell,
    isMint: false,
    wallet,
    collection: sale.collectionName || contract.slice(0, 10) + '...',
    tokenId,
    price,
    priceSymbol: chain.symbol,
    usd: 0,
    amount,
    source: marketplace,
    txHash,
    explorerLink: chain.explorer + txHash,
    openseaLink: `https://opensea.io/assets/${chainKey}/${contract}/${tokenId}`,
    chain: chain.name,
    chainIcon: chain.icon,
    timestamp,
    image: null,
  };
}

// ─── ALCHEMY — ASSET TRANSFERS (mint detection) ───────────────────────────────

async function fetchAlchemyMints(walletAddress, chainKey, apiKey) {
  if (!apiKey) return [];
  const chain = ALCHEMY_CHAINS[chainKey];
  const url = `https://${chain.host}/v2/${apiKey}`;

  const body = {
    id: 1,
    jsonrpc: '2.0',
    method: 'alchemy_getAssetTransfers',
    params: [{
      fromAddress: ZERO_ADDRESS,
      toAddress: walletAddress,
      category: ['erc721', 'erc1155'],
      order: 'desc',
      maxCount: '0x14', // 20
      withMetadata: true,
    }]
  };

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const data = await res.json();
    if (data.error) { console.log(`[Alchemy Mint Error] ${chainKey}:`, data.error.message); return []; }
    const transfers = data.result?.transfers || [];
    console.log(`[Alchemy] ${walletAddress.slice(0,8)} ${chainKey} mints=${transfers.length}`);
    return transfers;
  } catch (e) {
    console.log(`[Alchemy Mint Exception] ${chainKey}:`, e.message);
    return [];
  }
}

function formatAlchemyMintAlert(transfer, wallet, chainKey) {
  const chain = ALCHEMY_CHAINS[chainKey];
  const txHash = transfer.hash || '';
  const contract = transfer.rawContract?.address || '';
  const tokenId = transfer.tokenId || transfer.erc1155Metadata?.[0]?.tokenId || '?';
  const timestamp = transfer.metadata?.blockTimestamp
    ? Math.floor(new Date(transfer.metadata.blockTimestamp).getTime() / 1000)
    : Math.floor(Date.now() / 1000);

  return {
    type: 'mint',
    isSell: false,
    isMint: true,
    wallet,
    collection: transfer.asset || contract.slice(0, 10) + '...',
    tokenId,
    price: 0,
    priceSymbol: chain.symbol,
    usd: 0,
    amount: 1,
    source: 'Mint',
    txHash,
    explorerLink: chain.explorer + txHash,
    openseaLink: `https://opensea.io/assets/${chainKey}/${contract}/${tokenId}`,
    chain: chain.name,
    chainIcon: chain.icon,
    timestamp,
    image: null,
  };
}

// ─── HELIUS (SOLANA) ──────────────────────────────────────────────────────────

async function fetchHeliusSales(walletAddress, apiKey) {
  if (!apiKey) return [];
  const url = `https://api.helius.xyz/v0/addresses/${walletAddress}/transactions?api-key=${apiKey}&type=NFT_SALE&limit=20`;
  try {
    const res = await fetch(url);
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch { return []; }
}

async function fetchHeliusMints(walletAddress, apiKey) {
  if (!apiKey) return [];
  const url = `https://api.helius.xyz/v0/addresses/${walletAddress}/transactions?api-key=${apiKey}&type=NFT_MINT&limit=20`;
  try {
    const res = await fetch(url);
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch { return []; }
}

function formatHeliusAlert(tx, wallet, type = null) {
  const events = tx.events?.nft ?? {};
  const isMint = type === 'mint';
  const isSell = !isMint && events.seller?.toLowerCase() === wallet.address.toLowerCase();
  const alertType = isMint ? 'mint' : (isSell ? 'sell' : 'buy');
  const price = (events.amount ?? 0) / 1e9;

  return {
    type: alertType,
    isSell,
    isMint,
    wallet,
    collection: events.nfts?.[0]?.name ?? tx.description ?? 'Unknown',
    tokenId: events.nfts?.[0]?.mint ?? '?',
    price,
    priceSymbol: 'SOL',
    usd: 0,
    amount: events.nfts?.length ?? 1,
    source: isMint ? 'Mint' : (tx.source ?? 'Unknown'),
    txHash: tx.signature,
    explorerLink: `https://solscan.io/tx/${tx.signature}`,
    openseaLink: `https://magiceden.io`,
    chain: 'Solana',
    chainIcon: '◎',
    timestamp: tx.timestamp ?? Math.floor(Date.now() / 1000),
    image: null,
  };
}

// ─── HELPERS ──────────────────────────────────────────────────────────────────

function getMarketplaceLabel(source) {
  if (!source) return '🛒 Unknown';
  const s = source.toLowerCase();
  if (s.includes('opensea'))   return '🌊 OpenSea';
  if (s.includes('blur'))      return '🌫️ Blur';
  if (s.includes('seaport'))   return '⚓ Seaport';
  if (s.includes('looksrare')) return '👀 LooksRare';
  if (s.includes('x2y2'))      return '✖️ X2Y2';
  if (s.includes('magiceden') || s.includes('magic eden')) return '🪄 Magic Eden';
  if (s.includes('tensor'))    return '⚡ Tensor';
  if (s === 'mint')            return '🪙 Mint';
  return '🛒 ' + source;
}

// ─── MAIN POLLING ─────────────────────────────────────────────────────────────

async function pollWallets(client, config) {
  const wallets = db.getAllWallets();
  if (wallets.length === 0) return;

  const guildWallets = {};
  for (const w of wallets) {
    if (!guildWallets[w.guild_id]) guildWallets[w.guild_id] = [];
    guildWallets[w.guild_id].push(w);
  }

  for (const [guildId, gWallets] of Object.entries(guildWallets)) {
    for (const wallet of gWallets) {
      await checkWallet(client, wallet, guildId, config);
      await sleep(800);
    }
  }

  if (Math.random() < 0.01) db.cleanup();
}

async function checkWallet(client, wallet, guildId, config) {
  const alerts = [];

  if (config.ALCHEMY_API_KEY) {
    for (const chainKey of ['ethereum', 'base', 'polygon']) {
      // Sales
      const sells = await fetchAlchemySales(wallet.address, chainKey, config.ALCHEMY_API_KEY, 'sell');
      for (const s of sells) {
        const alert = formatAlchemySaleAlert(s, wallet, chainKey, 'sell');
        alerts.push({ ...alert, txKey: `${s.transactionHash}-sell-${guildId}` });
      }

      // Buys
      const buys = await fetchAlchemySales(wallet.address, chainKey, config.ALCHEMY_API_KEY, 'buy');
      for (const s of buys) {
        const alert = formatAlchemySaleAlert(s, wallet, chainKey, 'buy');
        alerts.push({ ...alert, txKey: `${s.transactionHash}-buy-${guildId}` });
      }

      // Mints
      const mints = await fetchAlchemyMints(wallet.address, chainKey, config.ALCHEMY_API_KEY);
      for (const m of mints) {
        const alert = formatAlchemyMintAlert(m, wallet, chainKey);
        alerts.push({ ...alert, txKey: `${m.hash}-mint-${guildId}` });
      }

      await sleep(300);
    }
  }

  // Solana
  if (config.HELIUS_API_KEY) {
    const solSales = await fetchHeliusSales(wallet.address, config.HELIUS_API_KEY);
    for (const tx of solSales) {
      const alert = formatHeliusAlert(tx, wallet);
      alerts.push({ ...alert, txKey: `${tx.signature}-${alert.type}-${guildId}` });
    }
    const solMints = await fetchHeliusMints(wallet.address, config.HELIUS_API_KEY);
    for (const tx of solMints) {
      const alert = formatHeliusAlert(tx, wallet, 'mint');
      alerts.push({ ...alert, txKey: `${tx.signature}-mint-${guildId}` });
    }
  }

  for (const alert of alerts) {
    const isNew = db.markSeen(alert.txKey, guildId);
    if (!isNew) continue;
    try {
      const channel = await client.channels.fetch(wallet.channel_id);
      if (channel) {
        const { embed, row } = buildEmbed(alert);
        await channel.send({ embeds: [embed], components: [row] });
      }
    } catch (e) {
      console.error(`[Tracker] Send failed: ${e.message}`);
    }
  }
}

function buildEmbed(alert) {
  const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');

  let color, actionWord;
  if (alert.isMint)       { color = 0xFFAA00; actionWord = 'MINTED'; }
  else if (alert.isSell)  { color = 0xFF4444; actionWord = 'SOLD';   }
  else                    { color = 0x44FF88; actionWord = 'BOUGHT'; }

  const amountStr = alert.amount > 1 ? `${alert.amount}x ` : '';
  const priceStr  = alert.price > 0 ? `${alert.price.toFixed(4)} ${alert.priceSymbol}` : 'Free / Gas only';
  const usdStr    = alert.usd > 0   ? ` ($${alert.usd.toFixed(0)})` : '';

  const embed = new EmbedBuilder()
    .setColor(color)
    .setTitle(`${alert.wallet.nickname} ${actionWord} ${amountStr}${alert.collection}`)
    .addFields(
      { name: '👤 Trader',     value: `\`${alert.wallet.nickname}\``,          inline: true },
      { name: '🎨 Collection', value: alert.collection,                         inline: true },
      { name: '💰 Price',      value: `${priceStr}${usdStr}`,                  inline: true },
      { name: '📦 Amount',     value: `${alert.amount} NFT${alert.amount > 1 ? 's' : ''}`, inline: true },
      { name: '🏪 Source',     value: getMarketplaceLabel(alert.source),        inline: true },
      { name: `${alert.chainIcon} Chain`, value: alert.chain,                   inline: true },
    )
    .setTimestamp(new Date(alert.timestamp * 1000))
    .setFooter({ text: 'Powered by Wallet Tracker' });

  if (alert.image) embed.setThumbnail(alert.image);

  // Buttons
  const buttons = [];
  if (alert.openseaLink) {
    buttons.push(new ButtonBuilder().setLabel('OpenSea').setEmoji('🌊').setStyle(ButtonStyle.Link).setURL(alert.openseaLink));
  }
  const traderUrl = alert.chain === 'Solana'
    ? `https://solscan.io/account/${alert.wallet.address}`
    : `https://etherscan.io/address/${alert.wallet.address}`;
  buttons.push(new ButtonBuilder().setLabel('Trader').setEmoji('👤').setStyle(ButtonStyle.Link).setURL(traderUrl));
  if (alert.explorerLink && alert.txHash) {
    buttons.push(new ButtonBuilder().setLabel('TX').setEmoji('📋').setStyle(ButtonStyle.Link).setURL(alert.explorerLink));
  }

  const row = new ActionRowBuilder().addComponents(buttons);
  return { embed, row };
}

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

module.exports = { pollWallets };
