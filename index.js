import { ethers } from 'ethers';
import axios from 'axios';
import dotenv from 'dotenv';
import { WalletManager } from './utils/walletManager.js';
import { getLogger } from './utils/logger.js';

dotenv.config();

const logger = getLogger();

const ORBITER_API_BASE = 'https://api.orbiter.finance';
const ARBITRUM_RPC = process.env.ARBITRUM_RPC_URL || 'https://arb1.arbitrum.io/rpc';

// Global wallet manager instance for caching
let walletManager = null;

/**
 * Get or create wallet manager instance
 */
function getWalletManager() {
  if (!walletManager) {
    walletManager = new WalletManager();
  }
  return walletManager;
}

/**
 * Derive address from encrypted seed at specific index using KMS
 */
export async function deriveAddressFromKMS(index) {
  const manager = getWalletManager();
  const seed = await manager.decryptSeedOnce();

  const mnemonic = ethers.Mnemonic.fromPhrase(seed);
  const derivationPath = `m/44'/60'/0'/0/${index}`;
  const hdWallet = ethers.HDNodeWallet.fromMnemonic(mnemonic, derivationPath);

  return hdWallet.address;
}

/**
 * Get bridge quote from Orbiter API
 */
async function getQuote(params) {
  try {
    logger.debug('Requesting quote from Orbiter API', { params });
    const response = await axios.post(`${ORBITER_API_BASE}/quote`, params);
    logger.debug('Quote received', { quote: response.data });
    return response.data;
  } catch (error) {
    logger.error('Failed to get quote from Orbiter API', { error: error.message });
    throw new Error(`Failed to get quote: ${error.response?.data?.message || error.message}`);
  }
}

/**
 * Submit transaction to Arbitrum blockchain
 */
async function submitTransaction(privateKey, transactionData) {
  const provider = new ethers.JsonRpcProvider(ARBITRUM_RPC);
  const wallet = new ethers.Wallet(privateKey, provider);

  const tx = {
    to: transactionData.to,
    value: ethers.parseEther(transactionData.value || '0'),
    data: transactionData.data || '0x',
    gasLimit: transactionData.gasLimit || 200000,
  };

  logger.debug('Submitting transaction', { to: tx.to, value: tx.value.toString() });
  const txResponse = await wallet.sendTransaction(tx);
  logger.info('Transaction sent', { hash: txResponse.hash });

  logger.debug('Waiting for transaction confirmation...');
  const receipt = await txResponse.wait();
  logger.success('Transaction confirmed', { hash: receipt.hash, block: receipt.blockNumber });

  return receipt;
}

/**
 * Bridge token to a single recipient
 */
async function bridgeToRecipient(fundingPrivateKey, recipient, config) {
  const provider = new ethers.JsonRpcProvider(ARBITRUM_RPC);
  const fundingWallet = new ethers.Wallet(fundingPrivateKey, provider);

  logger.debug('Preparing bridge for recipient', { recipient });

  // Get bridge quote
  const quoteParams = {
    sourceChainId: config.sourceChainId,
    destChainId: config.destChainId,
    sourceToken: config.sourceToken,
    destToken: config.destToken,
    amount: config.amount,
    userAddress: fundingWallet.address,
    targetRecipient: recipient,
  };

  const quote = await getQuote(quoteParams);

  if (!quote.transaction) {
    logger.error('No transaction data in quote response');
    throw new Error('No transaction data in quote response');
  }

  // Submit transaction
  const receipt = await submitTransaction(fundingPrivateKey, quote.transaction);

  return {
    success: true,
    txHash: receipt.hash,
    recipient: recipient,
    blockNumber: receipt.blockNumber,
  };
}

/**
 * Execute batch bridge transfers using KMS-encrypted seed
 */
export async function batchBridge(config) {
  const {
    fundingPrivateKey,
    count,
    startIndex,
    delayMs,
  } = config;

  const provider = new ethers.JsonRpcProvider(ARBITRUM_RPC);
  const fundingWallet = new ethers.Wallet(fundingPrivateKey, provider);

  logger.info(`Funding wallet: ${fundingWallet.address}`);
  logger.info('Checking balance...');

  const balance = await provider.getBalance(fundingWallet.address);
  logger.info(`Balance: ${ethers.formatEther(balance)} ETH\n`);

  // Decrypt seed once for all wallets
  const manager = getWalletManager();
  await manager.decryptSeedOnce();

  const results = [];

  for (let i = 0; i < count; i++) {
    const index = startIndex + i;
    const recipient = await deriveAddressFromKMS(index);

    logger.info(`[${i + 1}/${count}] Processing wallet ${index}: ${recipient}`);

    try {
      const result = await bridgeToRecipient(fundingPrivateKey, recipient, config);
      logger.success(`Success - TX: ${result.txHash}`);

      results.push({
        success: true,
        index: index,
        recipient: recipient,
        txHash: result.txHash,
        blockNumber: result.blockNumber,
      });
    } catch (error) {
      logger.error(`Failed - ${error.message}`);

      results.push({
        success: false,
        index: index,
        recipient: recipient,
        error: error.message,
      });
    }

    // Delay between transfers (except for the last one)
    if (i < count - 1 && delayMs > 0) {
      logger.info(`Waiting ${delayMs}ms before next transfer...\n`);
      await new Promise(resolve => setTimeout(resolve, delayMs));
    }
  }

  return results;
}