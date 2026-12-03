# Deploying Debt Goblin

Debt Goblin is a static site. There is no backend, database or API. Transactions never leave the browser.

## Build

```bash
npm ci
npm run build   # output in dist/
```

Set `VITE_BASE` when hosting under a sub-path, for example `VITE_BASE=/debt-goblin/ npm run build`. The default is `/`. The self-hosted MediaPipe WASM files are copied into `dist/mediapipe` and resolved through the same base path.

## AWS Amplify Hosting

Connect the repository. `amplify.yml` at the repo root runs `npm ci && npm run build`, publishes `dist`, and sets security headers.

## S3 + CloudFront (CloudFormation)

```bash
aws cloudformation deploy --stack-name debt-goblin --template-file deploy/aws/template.yaml
BUCKET=$(aws cloudformation describe-stacks --stack-name debt-goblin --query "Stacks[0].Outputs[?OutputKey=='BucketName'].OutputValue" --output text)
aws s3 sync dist/ "s3://$BUCKET" --delete
```

The bucket is private (public access blocked) and readable only by the CloudFront distribution through Origin Access Control. The IAM-style bucket policy grants one action (`s3:GetObject`) to the CloudFront service principal, scoped to this distribution. No wildcard actions or principals.

## Vercel

`vercel.json` adds a `headers` entry for every path (`/(.*)`) with the CSP and these companion headers: `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, and `Permissions-Policy: camera=(self), microphone=(self), geolocation=()`. There are no rewrites, so Vercel's default static behaviour is unchanged. Vercel serves `.wasm` files as `application/wasm`, so `nosniff` does not break the self-hosted MediaPipe WASM under `/mediapipe/`. `npm run verify:release` applies the CSP read from `vercel.json` to the page.

## Content Security Policy

The policy lives in one file, `deploy/csp.txt`. Edit it, then run `npm run sync-csp` to copy it into `amplify.yml`, `deploy/aws/template.yaml` and the `Content-Security-Policy` header in `vercel.json`. A unit test fails if any copy drifts.

| Directive | Value | Why |
| --- | --- | --- |
| `default-src` | `'self'` | Nothing loads from other origins by default |
| `script-src` | `'self' 'wasm-unsafe-eval'` | Bundled code and the self-hosted MediaPipe WASM |
| `style-src` | `'self' 'unsafe-inline'` | React inline style attributes |
| `connect-src` | `'self' https://storage.googleapis.com` | `'self'` for the app. The Google storage host serves only the optional hand model, fetched after a consent click |
| `object-src`, `frame-ancestors` | `'none'` | No plugins, no framing |

To enforce `connect-src 'self'` only, remove the storage host. The camera palm gesture then fails to load its model and the ritual falls back to the hold button. If you add the optional AWS adapters (see `docs/aws-optional.md`), add only your own Polly or API endpoint to `connect-src`.
