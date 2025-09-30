# Orbiter Bridge Batch Transfer CLI

A Node.js CLI tool for batch bridging tokens via Orbiter bridge to multiple wallets derived from a BIP39 mnemonic encrypted with AWS KMS.

## Features

- ✅ Batch bridge to multiple recipient wallets
- 🔐 AWS KMS encryption for seed phrase security
- 🔑 BIP39 wallet derivation (standard Ethereum path: `m/44'/60'/0'/0/{index}`)
- 💰 Single funding wallet pays for all transactions
- ⏱️ Configurable delay between transfers
- 📊 Detailed logging with timestamps and colors
- 📈 Progress tracking and error handling

## Architecture

- **Funding Wallet**: Uses private key from env to pay for all bridge transactions
- **Recipient Wallets**: Derived from KMS-encrypted mnemonic seed (no private keys needed)
- **Bridge Process**: Gets quote from Orbiter API → Submits tx with recipient as `targetRecipient`

## Prerequisites

- Node.js 18+
- AWS KMS key for encrypting seed phrase
- AWS credentials (Access Key ID & Secret Access Key)
- Funding wallet with sufficient balance

## Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment

```bash
cp .env.example .env
```

Edit `.env` with your configuration:

```env
# Funding wallet private key (pays for all transactions)
FUNDING_PRIVATE_KEY=0xYOUR_PRIVATE_KEY

# AWS KMS Configuration
AWS_ACCESS_KEY_ID=your_aws_access_key_id
AWS_SECRET_ACCESS_KEY=your_aws_secret_access_key
AWS_DEFAULT_REGION=us-east-1

# KMS-encrypted seed phrase (base64 encoded)
SEED_ENCRYPTED=base64_encoded_encrypted_seed_here

# Bridge Configuration
SOURCE_CHAIN_ID=1          # Ethereum mainnet
DEST_CHAIN_ID=42161        # Arbitrum One
SOURCE_TOKEN=0x...         # Token address on source chain
DEST_TOKEN=0x...           # Token address on dest chain
AMOUNT=1000000000000000000 # Amount per transfer (in wei)

# RPC Configuration
ARBITRUM_RPC_URL=https://arb1.arbitrum.io/rpc
```

### 3. Encrypt your seed phrase with AWS KMS

```bash
# Encrypt seed phrase using AWS KMS
aws kms encrypt \
  --key-id YOUR_KMS_KEY_ID \
  --plaintext "your twelve or twenty four word mnemonic phrase here" \
  --output text \
  --query CiphertextBlob
```

Copy the output and set it as `SEED_ENCRYPTED` in your `.env` file.

## Usage

### Basic Command

```bash
npm start batch -- [options]
```

### Command Options

| Option | Description | Default |
|--------|-------------|---------|
| `-c, --count <number>` | Number of recipient wallets | 10 |
| `-s, --start-index <number>` | Starting derivation index | 0 |
| `-a, --amount <amount>` | Amount per transfer (overrides .env) | from .env |
| `--source-chain <chainId>` | Source chain ID (overrides .env) | from .env |
| `--dest-chain <chainId>` | Destination chain ID (overrides .env) | from .env |
| `--source-token <address>` | Source token address (overrides .env) | from .env |
| `--dest-token <address>` | Destination token address (overrides .env) | from .env |
| `--delay <ms>` | Delay between transfers in ms | 1000 |

### Examples

**Bridge to 10 wallets starting from index 0:**
```bash
npm start batch -- --count 10 --start-index 0
```

**Bridge to 5 wallets with 2 second delay:**
```bash
npm start batch -- --count 5 --delay 2000
```

**Bridge to wallets 10-19:**
```bash
npm start batch -- --count 10 --start-index 10
```

**Bridge with custom amount:**
```bash
npm start batch -- --count 5 --amount 2000000000000000000
```

## Output Example

```
2025-09-30T12:00:00.000Z [INFO] Starting batch bridge operation...
2025-09-30T12:00:00.001Z [INFO] Count: 10
2025-09-30T12:00:00.002Z [INFO] Start Index: 0
2025-09-30T12:00:00.003Z [INFO] Amount per transfer: 1000000000000000000

2025-09-30T12:00:01.000Z [INFO] Decrypting seed phrase with AWS KMS (first time only)...
2025-09-30T12:00:02.000Z [SUCCESS] Seed phrase decrypted and cached successfully
2025-09-30T12:00:02.100Z [INFO] Funding wallet: 0x742d35Cc6634C0532925a3b844Bc9e7595f0bEb
2025-09-30T12:00:02.200Z [INFO] Balance: 1.5 ETH

2025-09-30T12:00:03.000Z [INFO] [1/10] Processing wallet 0: 0xabc...123
2025-09-30T12:00:05.000Z [INFO] Transaction sent { hash: '0xtx123...' }
2025-09-30T12:00:08.000Z [SUCCESS] Transaction confirmed { hash: '0xtx123...', block: 12345 }
2025-09-30T12:00:08.001Z [SUCCESS] Success - TX: 0xtx123...

=== Batch Bridge Summary ===
2025-09-30T12:05:00.000Z [INFO] Total: 10
2025-09-30T12:05:00.001Z [SUCCESS] Successful: 10
2025-09-30T12:05:00.002Z [ERROR] Failed: 0
```

## Wallet Derivation

Wallets are derived using standard Ethereum BIP44 derivation path:
```
m/44'/60'/0'/0/{index}
```

Where `{index}` is the wallet number (0, 1, 2, ...).

## Security

- ⚠️ **Never commit `.env` file** - It contains sensitive credentials
- 🔐 **Use AWS KMS** - Seed phrase is encrypted at rest
- 🔑 **Separate funding wallet** - Funding private key is separate from derived wallets
- 🛡️ **Seed caching** - KMS is called only once per session, seed is cached in memory
- 🧹 **Memory cleanup** - Cached seed can be cleared with `clearCachedSeed()`

## How It Works

1. **Load Configuration**: Reads AWS credentials and config from `.env`
2. **Decrypt Seed**: Calls AWS KMS once to decrypt the seed phrase (cached for subsequent wallets)
3. **Derive Wallets**: Generates recipient addresses from mnemonic at specified indices
4. **Get Quote**: For each recipient, calls Orbiter API to get bridge quote
5. **Submit Transaction**: Funding wallet submits transaction with recipient as `targetRecipient`
6. **Wait & Repeat**: Waits for confirmation, delays, then processes next wallet

## Troubleshooting

### AWS KMS Errors

```
Error: AWS KMS decryption failed
```

**Solution**:
- Verify AWS credentials in `.env`
- Check KMS key permissions
- Ensure `SEED_ENCRYPTED` is valid base64

### Insufficient Balance

```
Error: insufficient funds for gas * price + value
```

**Solution**:
- Fund your funding wallet with ETH for gas
- Ensure funding wallet has enough tokens for all transfers

### Invalid Recipient

```
Error: No transaction data in quote response
```

**Solution**:
- Verify chain IDs are correct
- Check token addresses are valid
- Ensure Orbiter API supports the bridge route

## API Reference

See Orbiter Finance API docs: https://docs.orbiter.finance/developer/rest-api/api-reference

## License

MIT
