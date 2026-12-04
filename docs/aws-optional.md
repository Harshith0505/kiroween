# Optional AWS add-ons

Everything here is optional, off by default, and documentation only. The app has no AWS SDK dependency and works fully without AWS. **Raw transactions, merchant names, amounts and dates never leave the device** under any of these designs.

## What may be sent, and what may not

| Allowed | Never sent |
| --- | --- |
| Generated roast text with merchant names and amounts removed (for example "Your delivery habit is feeding me.") | Transactions, descriptions, merchants, amounts, dates, balances |
| Aggregate percentages and category or mutation names (the same data as the Haunting Report card) | CSV contents, exported data, ids |

## Amazon Polly goblin voice

The app speaks through a `VoiceProvider` (`src/interaction/voice.ts`). The default is the browser's SpeechSynthesis and makes no network calls (covered by `voice.test.ts`).

To opt in, you write your own provider and register it with `setVoiceProvider()`:

1. Create a Cognito identity pool with an unauthenticated role limited to `polly:SynthesizeSpeech` on the single voice resource you want. No wildcards.
2. In your own fork, implement `VoiceProvider.speak` to call Polly with the identity pool credentials, using the AWS SDK in your own build only. Pass the roast text as is. Do not append merchant names or amounts. Add your Polly regional endpoint to the CSP `connect-src` (see `deploy/README.md`).
3. Gate it behind an explicit user toggle and keep the browser provider as the fallback on any error.

## Amazon Bedrock flavor text

Bedrock could rewrite flavor text from the **aggregate-only** summary the Haunting Report uses: percentage shares and category or mutation names. Route the call through your own API Gateway and Lambda (or a Cognito-scoped client) so no model credentials reach the browser. Apply a Bedrock guardrail, keep the prompt free of amounts and merchants, and treat output as untrusted text (render as text, never HTML). The roast targets behavior, never the person, and carries no financial advice.

## Hosting

The live demo is hosted on Vercel, with security headers set in `vercel.json`, and does not use AWS. Optional static hosting through Amplify or S3 + CloudFront is documented in `deploy/README.md` with a template in `deploy/aws/template.yaml`.
