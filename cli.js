#!/usr/bin/env node

import { Command } from 'commander';
import { batchBridge } from './index.js';
import { getLogger } from './utils/logger.js';
import dotenv from 'dotenv';

dotenv.config();

const logger = getLogger();

const program = new Command();

program
  .name('orbiter-bridge')
  .description('CLI tool for batch bridging tokens via Orbiter bridge')
  .version('1.0.0');

program
  .command('batch')
  .description('Execute batch bridge transfers to multiple wallets derived from KMS-encrypted seed')
  .option('-c, --count <number>', 'Number of recipient wallets to generate', '10')
  .option('-s, --start-index <number>', 'Starting derivation index', '0')
  .option('-a, --amount <amount>', 'Amount per transfer (in wei or smallest unit)')
  .option('--source-chain <chainId>', 'Source chain ID')
  .option('--dest-chain <chainId>', 'Destination chain ID')
  .option('--source-token <address>', 'Source token address')
  .option('--dest-token <address>', 'Destination token address')
  .option('--delay <ms>', 'Delay between transfers in milliseconds', '1000')
  .action(async (options) => {
    try {
      const config = {
        fundingPrivateKey: process.env.FUNDING_PRIVATE_KEY,
        sourceChainId: options.sourceChain || process.env.SOURCE_CHAIN_ID,
        destChainId: options.destChain || process.env.DEST_CHAIN_ID,
        sourceToken: options.sourceToken || process.env.SOURCE_TOKEN,
        destToken: options.destToken || process.env.DEST_TOKEN,
        amount: options.amount || process.env.AMOUNT,
        count: parseInt(options.count),
        startIndex: parseInt(options.startIndex),
        delayMs: parseInt(options.delay),
      };

      // Validation
      if (!config.fundingPrivateKey) {
        throw new Error('FUNDING_PRIVATE_KEY environment variable is required');
      }
      if (!process.env.SEED_ENCRYPTED) {
        throw new Error('SEED_ENCRYPTED environment variable is required (KMS encrypted seed)');
      }
      if (!process.env.AWS_ACCESS_KEY_ID || !process.env.AWS_SECRET_ACCESS_KEY) {
        throw new Error('AWS credentials (AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY) are required');
      }
      if (!config.sourceChainId || !config.destChainId) {
        throw new Error('Source and destination chain IDs are required');
      }
      if (!config.sourceToken || !config.destToken) {
        throw new Error('Source and destination token addresses are required');
      }
      if (!config.amount) {
        throw new Error('Amount is required');
      }

      logger.info('Starting batch bridge operation...');
      logger.info(`Count: ${config.count}`);
      logger.info(`Start Index: ${config.startIndex}`);
      logger.info(`Amount per transfer: ${config.amount}\n`);

      const results = await batchBridge(config);

      logger.info('\n=== Batch Bridge Summary ===');
      logger.info(`Total: ${results.length}`);
      logger.success(`Successful: ${results.filter(r => r.success).length}`);
      logger.error(`Failed: ${results.filter(r => !r.success).length}`);

      const failed = results.filter(r => !r.success);
      if (failed.length > 0) {
        logger.warn('\nFailed transfers:');
        failed.forEach(f => {
          logger.error(`  - Wallet ${f.index} (${f.recipient}): ${f.error}`);
        });
      }

      process.exit(failed.length > 0 ? 1 : 0);
    } catch (error) {
      logger.error(`Error: ${error.message}`);
      if (error.message.includes('KMS') || error.message.includes('AWS')) {
        logger.warn('Check your AWS KMS configuration in .env');
      }
      process.exit(1);
    }
  });

program.parse();