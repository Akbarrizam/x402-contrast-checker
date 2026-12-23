# x402 Contrast Checker

A paid API on Stellar that checks WCAG color contrast for $0.01 per call, using the [x402](https://www.x402.org/) payment protocol. It is tested with [Wasit](https://github.com/wasit-labs/wasit). Built from [wasit-starter](https://github.com/wasit-labs/wasit-starter) for the "Workshop and Build a Mini Agent" program.

## What it does

An app, a designer's tool, or an AI agent that generates user interfaces sends two colors to `POST /paid`. It pays $0.01 USDC in the same request, with no account and no API key, and gets back:

- the WCAG 2.x contrast ratio,
- whether the pair passes AA and AAA, for normal and large text.

Request:

```json
{ "foreground": "#1a1a1a", "background": "#ffffff" }
```

Response (after payment):

```json
{
  "foreground": "#1a1a1a",
  "background": "#ffffff",
  "ratio": 17.4,
  "aa": { "normalText": true, "largeText": true },
  "aaa": { "normalText": true, "largeText": true },
  "network": "stellar:testnet"
}
```

A request with invalid colors gets `400` and is **not charged**. The payment middleware settles only answers below 400.

## How a call works

1. The client calls `POST /paid` without paying and gets `402 Payment Required` with the price and the receiving address.
2. The client signs a payment and repeats the request.
3. The facilitator verifies and settles the payment on Stellar.
4. The server answers `200` with the contrast result.

## Project layout

| File | Purpose |
| --- | --- |
| `server.mjs` | Starts the seller (testnet on port 4413, mainnet on 4414). |
| `src/routes.mjs` | The paid route and the contrast calculation. |
| `src/settings.mjs` | Reads the network, the facilitator key and the receiving address. |
| `wasit.config.json` | Wasit configuration: environments, the route, and a request that must be refused. |
| `test/` | Offline tests. |
| `.github/workflows/wasit.yml` | Runs Wasit in GitHub Actions. |

## Run it

Requires Node.js 22 or later.

```sh
npm ci
npm test
npm start
```

Set your own receiving address in `wasit.config.json` (`environments.testnet.pinned.payTo`). It must be a Stellar testnet account with XLM and a USDC trustline.

Without a payment the route must answer 402:

```sh
curl -i -X POST -H "content-type: application/json" -d '{"foreground":"#1a1a1a","background":"#ffffff"}' http://127.0.0.1:4413/paid
```

On Windows use `curl.exe`.

## Check it with Wasit

Free checks (X402-01 to X402-05), no key needed:

```sh
npx -y @wasit-dev/cli@0.8.0 run --read-only --start
```

Payment checks on testnet (X402-01 to X402-11), with a testnet-only payer key in `STELLAR_PRIVATE_KEY`:

```sh
npx -y @wasit-dev/cli@0.8.0 run --start
```

Free checks on mainnet, with the seller started on `stellar:pubnet` and an OpenZeppelin mainnet key in `OZ_API_KEY`:

```sh
npx -y @wasit-dev/cli@0.8.0 run --read-only --env mainnet
```

## Test results

- Offline tests: 29 of 29 pass (`npm test`).
- Wasit 0.8.0 on Stellar testnet, free tier: X402-01 to X402-05 pass.
- Wasit 0.8.0 on Stellar testnet, payment tier: X402-01 to X402-11 pass. One payment of $0.01 was settled and verified on-chain, and the invalid request was refused without being charged.

## Security

- The seller holds no Stellar secret key. The facilitator settles payments and pays the network fee.
- Keys live in the shell or in GitHub secrets. Never commit a key or a `.env` file.
- Use test-only keys on testnet.
- Run Wasit only against a service you operate.

## License

MIT. See `LICENSE`.

Tested on Stellar testnet with Wasit 0.8.0.