const fetch = require('node-fetch');
const db = require('./database');

// ─── MORALIS CHAIN IDs ────────────────────────────────────────────────────────

const MORALIS_CHAINS = {
  ethereum: { name: 'Ethereum', symbol: 'ETH', id: '0x1',  explorer: 'https://etherscan.io/tx/',    icon: '🔷' },
  base:     { name: 'Base',     symbol: 'ETH', id: '0x2105', explorer: 'https://basescan.org/tx/',  icon: '🔵' },
  polygon:  { name: 'Polygon',  symbol: 'MATIC', id: '0x89', explorer: 'https://polygonscan.com/tx/', icon: '🟣' },
};

const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000';

// ─── MORALIS — NFT TRANSFERS (mint detection) ─────────────────────────────────

async function fetchMoralisTransfers(walletAddress, chainId, apiKey) {
  if (!apiKey) { console.log('[Moralis] No API key!'); return []; }
  const url = `https://deep-index.moralis.io/api/v2.2/${walletAddress}/nft/transfers?chain=${chainId}&limit=20&order=DESC`;
  try {
    const res = await fetch(url, { headers: { 'X-API-Key': apiKey } });
    const data = await res.json();
    if (!res.ok) { console.log('[Moralis Transfers Error]', data); return []; }
    const mints = (data.result || []).filter(t => t.from_address?.toLowerCase() === ZERO_ADDRESS);
    console.log(`[Moralis] ${walletAddress.slice(0,8)} chain=${chainId} transfers=${data.result?.length ?? 0} mints=${mints.length}`);
    return data.result || [];
  } catch (e) {
    console.log('[Moralis Transfers Exception]', e.message);
    return [];
  }
}

// ─── MORALIS — NFT TRADES (buy/sell) ─────────────────────────────────────────

async function fetchMoralisTrades(walletAddress, chainId, apiKey) {
  if (!apiKey) return [];
  const url = `https://deep-index.moralis.io/api/v2.2/wallets/${walletAddress}/nfts/trades?chain=${chainId}&limit=20&order=DESC`;
  try {
    const res = await fetch(url, { headers: { 'X-API-Key': apiKey } });
    const data = await res.json();
    if (!res.ok) { console.log('[Moralis Trades Error]', data); return []; }
    console.log(`[Moralis] ${walletAddress.slice(0,8)} trades=${data.result?.length ?? 0}`);
    return data.result || [];
  } catch (e) {
    console.log('[Moralis Trades Exception]', e.message);
    return [];
  }
}

function formatMoralisTradeAlert(trade, wallet, chainKey) {
  const chain = MORALIS_CHAINS[chainKey];
  const isSell = trade.seller_address?.toLowerCase() === wallet.address.toLowerCase();
  const type = isSell ? 'sell' : 'buy';

  const priceWei = BigInt(trade.price || '0');
  const price = Number(priceWei) / 1e18;
  const usd = parseFloat(trade.price_formatted || '0') || 0;

  return {
    type,
    isSell,
    wallet,
    collection: trade.token_name || trade.collection_name || 'Unknown Collection',
    tokenId: trade.token_id || '?',
    price,
    priceSymbol: chain.symbol,
    usd,
    amount: parseInt(trade.token_amount || '1'),
    source: trade.marketplace_name || 'Unknown',
    txHash: trade.transaction_hash || '',
    explorerLink: chain.explorer + (trade.transaction_hash || ''),
    openseaLink: `https://opensea.io/assets/${chainKey}/${trade.token_address}/${trade.token_id}`,
    chain: chain.name,
    chainIcon: chain.icon,
    timestamp: trade.block_timestamp ? Math.floor(new Date(trade.block_timestamp).getTime() / 1000) : Math.floor(Date.now() / 1000),
    image: trade.token_logo || null,
    isMint: false,
  };
}

function formatMoralisMintAlert(transfer, wallet, chainKey) {
  const chain = MORALIS_CHAINS[chainKey];

  return {
    type: 'mint',
    isSell: false,
    isMint: true,
    wallet,
    collection: transfer.name || transfer.token_name || 'Unknown Collection',
    tokenId: transfer.token_id || '?',
    price: 0,
    priceSymbol: chain.symbol,
    usd: 0,
    amount: parseInt(transfer.amount || '1'),
    source: 'Mint',
    txHash: transfer.transaction_hash || '',
    explorerLink: chain.explorer + (transfer.transaction_hash || ''),
    openseaLink: `https://opensea.io/assets/${chainKey}/${transfer.token_address}/${transfer.token_id}`,
    chain: chain.name,
    chainIcon: chain.icon,
    timestamp: transfer.block_timestamp ? Math.floor(new Date(transfer.block_timestamp).getTime() / 1000) : Math.floor(Date.now() / 1000),
    image: transfer.token_logo || null,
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
  } catch {
    return [];
  }
}

async function fetchHeliusMints(walletAddress, apiKey) {
  if (!apiKey) return [];
  const url = `https://api.helius.xyz/v0/addresses/${walletAddress}/transactions?api-key=${apiKey}&type=NFT_MINT&limit=20`;
  try {
    const res = await fetch(url);
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

function formatHeliusAlert(tx, wallet, type = null) {
  const events = tx.events?.nft ?? {};
  const isMint = type === 'mint' || tx.type === 'NFT_MINT';
  const isSell = !isMint && events.seller?.toLowerCase() === wallet.address.toLowerCase();
  const alertType = isMint ? 'mint' : (isSell ? 'sell' : 'buy');

  const price = (events.amount ?? 0) / 1e9;

  return {
    type: alertType,
    isSell,
    isMint,
    wallet,
    collection: events.nfts?.[0]?.name ?? tx.description ?? 'Unknown Collection',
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

function getMarketplaceIcon(source) {
  if (!source) return '🛒';
  const s = source.toLowerCase();
  if (s.includes('opensea'))   return '🌊 OpenSea';
  if (s.includes('blur'))      return '🌫️ Blur';
  if (s.includes('seaport'))   return '⚓ Seaport';
  if (s.includes('looksrare')) return '👀 LooksRare';
  if (s.includes('x2y2'))      return '✖️ X2Y2';
  if (s.includes('magiceden') || s.includes('magic eden')) return '🪄 Magic Eden';
  if (s.includes('tensor'))    return '⚡ Tensor';
  if (s.includes('sudoswap'))  return '🔄 Sudoswap';
  if (s === 'mint')            return '🪙 Mint';
  return '🛒 ' + source;
}

// ─── MAIN POLLING LOOP ────────────────────────────────────────────────────────

async function pollWallets(client, config) {
  const wallets = db.getAllWallets();

  const guildWallets = {};
  for (const w of wallets) {
    if (!guildWallets[w.guild_id]) guildWallets[w.guild_id] = [];
    guildWallets[w.guild_id].push(w);
  }

  for (const [guildId, gWallets] of Object.entries(guildWallets)) {
    for (const wallet of gWallets) {
      await checkWallet(client, wallet, guildId, config);
      await sleep(500);
    }
  }

  if (Math.random() < 0.01) db.cleanup();
}

async function checkWallet(client, wallet, guildId, config) {
  const alerts = [];

  // EVM chains via Moralis
  if (config.MORALIS_API_KEY) {
    for (const [chainKey, chain] of Object.entries(MORALIS_CHAINS)) {
      // Sales & Buys
      const trades = await fetchMoralisTrades(wallet.address, chain.id, config.MORALIS_API_KEY);
      for (const trade of trades) {
        const alert = formatMoralisTradeAlert(trade, wallet, chainKey);
        alerts.push({ ...alert, txKey: `${trade.transaction_hash}-${alert.type}-${guildId}` });
      }

      // Mints
      const transfers = await fetchMoralisTransfers(wallet.address, chain.id, config.MORALIS_API_KEY);
      for (const transfer of transfers) {
        if (transfer.from_address?.toLowerCase() === ZERO_ADDRESS) {
          const alert = formatMoralisMintAlert(transfer, wallet, chainKey);
          alerts.push({ ...alert, txKey: `${transfer.transaction_hash}-mint-${guildId}` });
        }
      }

      await sleep(300);
    }
  }

  // Solana via Helius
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

  // Send new alerts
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
      console.error(`[Tracker] Failed to send alert: ${e.message}`);
    }
  }
}

function buildEmbed(alert) {
  const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');

  let color, action;
  if (alert.isMint) {
    color = 0xFFAA00;
    action = '🟡 MINTED';
  } else if (alert.isSell) {
    color = 0xFF4444;
    action = '🔴 SOLD';
  } else {
    color = 0x44FF88;
    action = '🟢 BOUGHT';
  }

  const priceStr = alert.price > 0 ? `${alert.price.toFixed(4)} ${alert.priceSymbol}` : 'Free / Gas only';
  const usdStr   = alert.usd > 0 ? ` ($${alert.usd.toFixed(0)})` : '';
  const amountStr = alert.amount > 1 ? `${alert.amount}x ` : '';

  const actionWord = alert.isMint ? 'MINTED' : (alert.isSell ? 'SOLD' : 'BOUGHT');
  const title = `${alert.wallet.nickname} ${actionWord} ${amountStr}${alert.collection}`;

  const embed = new EmbedBuilder()
    .setColor(color)
    .setTitle(title)
    .addFields(
      { name: '👤 Trader',     value: `\`${alert.wallet.nickname}\``,       inline: true },
      { name: '🎨 Collection', value: alert.collection,                      inline: true },
      { name: '💰 Price',      value: `${priceStr}${usdStr}`,               inline: true },
      { name: '📦 Amount',     value: `${alert.amount} NFT${alert.amount > 1 ? 's' : ''}`, inline: true },
      { name: '🏪 Source',     value: getMarketplaceIcon(alert.source),     inline: true },
      { name: `${alert.chainIcon} Chain`, value: alert.chain,               inline: true },
    )
    .setTimestamp(new Date(alert.timestamp * 1000))
    .setFooter({ text: 'Powered by Wallet Tracker' });

  if (alert.image) embed.setThumbnail(alert.image);

  // Buttons row
  const buttons = [];

  if (alert.openseaLink) {
    buttons.push(
      new ButtonBuilder()
        .setLabel('OpenSea')
        .setEmoji('🌊')
        .setStyle(ButtonStyle.Link)
        .setURL(alert.openseaLink)
    );
  }

  const traderUrl = alert.chain === 'Solana'
    ? `https://solscan.io/account/${alert.wallet.address}`
    : `https://etherscan.io/address/${alert.wallet.address}`;

  buttons.push(
    new ButtonBuilder()
      .setLabel('Trader')
      .setEmoji('👤')
      .setStyle(ButtonStyle.Link)
      .setURL(traderUrl)
  );

  if (alert.explorerLink && alert.txHash) {
    buttons.push(
      new ButtonBuilder()
        .setLabel('TX')
        .setEmoji('📋')
        .setStyle(ButtonStyle.Link)
        .setURL(alert.explorerLink)
    );
  }

  const row = new ActionRowBuilder().addComponents(buttons);

  return { embed, row };
}

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

module.exports = { pollWallets };
