import { ethers } from 'ethers';
import { KMSClient, DecryptCommand } from '@aws-sdk/client-kms';
import dotenv from 'dotenv';
import { getLogger } from './logger.js';

dotenv.config();

const logger = getLogger();

// Global variable to cache the decrypted seed
let cachedSeed = null;

class WalletManager {
    constructor() {
        this.provider = new ethers.JsonRpcProvider(process.env.ARBITRUM_RPC_URL);
        this.kmsClient = new KMSClient({
            region: process.env.AWS_DEFAULT_REGION,
            credentials: {
                accessKeyId: process.env.AWS_ACCESS_KEY_ID,
                secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
            }
        });
    }

    async decryptSeedOnce() {
        if (cachedSeed) {
            logger.info('Using cached seed (KMS already called)');
            return cachedSeed;
        }

        try {
            logger.info('Decrypting seed phrase with AWS KMS (first time only)...');

            const command = new DecryptCommand({
                CiphertextBlob: Buffer.from(process.env.SEED_ENCRYPTED, 'base64')
            });

            const response = await this.kmsClient.send(command);
            cachedSeed = Buffer.from(response.Plaintext).toString('utf-8');

            logger.success('Seed phrase decrypted and cached successfully');
            return cachedSeed;
        } catch (error) {
            logger.error('AWS KMS decryption failed', { error: error.message });
            throw new Error(`AWS KMS decryption failed: ${error.message}`);
        }
    }

    async getWallet(index) {
        const seed = await this.decryptSeedOnce();
        
        try {
            // Create the mnemonic object from the seed phrase
            const mnemonic = ethers.Mnemonic.fromPhrase(seed);
            
            // Standard Ethereum derivation path: m/44'/60'/0'/0/i
            const derivationPath = `m/44'/60'/0'/0/${index}`;
            
            // Create wallet directly from mnemonic with specific path
            const hdWallet = ethers.HDNodeWallet.fromMnemonic(mnemonic, derivationPath);
            const connectedWallet = hdWallet.connect(this.provider);
            
            return {
                index: index,
                wallet: connectedWallet,
                address: connectedWallet.address,
                derivationPath: derivationPath
            };
            
        } catch (error) {
            throw new Error(`Failed to derive wallet ${index}: ${error.message}`);
        }
    }

    // Clear cached seed from memory (for security)
    clearCachedSeed() {
        if (cachedSeed) {
            // Overwrite the cached seed with zeros
            const seedArray = cachedSeed.split('');
            for (let i = 0; i < seedArray.length; i++) {
                seedArray[i] = '0';
            }
            cachedSeed = null;
            logger.info('Cached seed cleared from memory');
        }
    }
}

// Utility function for backward compatibility
export async function getDecryptedSeed() {
    const walletManager = new WalletManager();
    return await walletManager.decryptSeedOnce();
}

export { WalletManager };