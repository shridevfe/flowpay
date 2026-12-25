# FlowPay

FlowPay is a full-stack digital wallet platform built with React, TypeScript, NestJS, PostgreSQL, and Stripe. It demonstrates secure authentication, role-based access, wallet accounting, Stripe deposits, peer-to-peer transfers, refund approvals, and audit-friendly ledger transactions.

## Highlights

- Role-based access for Admin and User accounts
- JWT authentication with 15-minute access tokens and 7-day refresh cookies
- Automatic wallet creation for every user
- Stripe Checkout deposits in the INR test environment
- Verified Stripe webhook processing
- Atomic wallet-to-wallet transfers
- Debit and credit wallet ledger entries
- Pending, approved, and rejected refund requests
- Admin refund review workflow
- Axios API interceptors for automatic access-token refresh
- PostgreSQL with TypeORM
- Dockerized local database
- Material-inspired responsive interface

## Technology

### Frontend

- React
- TypeScript
- Vite
- Axios
- CSS

### Backend

- Node.js
- NestJS
- TypeORM
- PostgreSQL
- JWT
- Stripe SDK
- Stripe Webhooks
- bcrypt

### Infrastructure

- Docker Compose
- npm workspaces-style monorepo scripts

## Architecture

```text
React Client
    |
    | Axios + Bearer Access Token
    v
NestJS API
    |
    +--> JWT Guard and Role Authorization
    +--> TypeORM
    |       |
    |       v
    +--> PostgreSQL Wallet and Ledger Tables
    |
    +--> Stripe Checkout
            |
            v
        Stripe Webhooks
            |
            v
        PostgreSQL Transaction
```

## Core Workflows

### Authentication

1. A user logs in with email and password.
2. The server verifies a bcrypt password hash.
3. NestJS creates a 15-minute access token.
4. The server creates a 7-day refresh token and stores it in an HttpOnly cookie.
5. Axios sends the access token to protected endpoints.
6. When the access token expires, the interceptor calls `/users/refresh`.
7. `/users/me` restores the authenticated user after a page refresh.

### Wallet Deposit

1. A user creates a Stripe Checkout session.
2. The user completes payment in Stripe test mode.
3. Stripe sends a signed webhook event.
4. NestJS verifies the Stripe signature and payment intent.
5. A PostgreSQL transaction credits the wallet.
6. A matching wallet-ledger credit entry is stored.
7. Repeated webhook events are protected by idempotency.

### Wallet Transfer

1. The authenticated user enters a recipient email and amount.
2. The frontend requests confirmation before submission.
3. The backend derives the sender from the access-token payload.
4. The backend loads the recipient and both wallets.
5. PostgreSQL pessimistic locks prevent concurrent balance changes.
6. One transaction debits the sender and credits the recipient.
7. Two ledger entries are created for the debit and credit.
8. Any failure rolls the complete transaction back.

### Refund Approval

1. A user selects a completed transfer and submits a reason.
2. A pending refund request is created.
3. The Admin dashboard shows pending requests.
4. Admin approval or rejection updates the request.
5. Approval runs in a transaction:
   - Debit recipient wallet
   - Credit requester wallet
   - Add refund ledger entries
6. Rejection changes only the refund status.

## Database Model

Main entities:

- `users`
- `wallets`
- `wallet_payments`
- `wallet_ledger`
- `refund_requests`

The ledger stores balance before and balance after, entry type, amount, currency, reference type, reference ID, and timestamp. It is the accounting history for deposits, transfers, and refunds.

## API Overview

Authentication:

- `POST /users/login`
- `POST /users/refresh`
- `POST /users/logout`
- `GET /users/me`
- `POST /users/forgot-password`
- `POST /users/reset-password`

Users:

- `POST /users`
- `GET /users`

Wallets:

- `GET /wallets/user/:userId`
- `POST /wallets/checkout`
- `POST /wallets/transfer`
- `GET /wallets/ledger`
- `GET /wallets/ledger/user/:userId`

Refunds:

- `POST /wallets/refund/request`
- `GET /wallets/refund/user`
- `GET /wallets/refund/admin`
- `POST /wallets/refund/:refundId/approve`
- `POST /wallets/refund/:refundId/reject`

## Local Setup

Requirements:

- Node.js 20 or newer
- npm
- Docker Desktop
- Stripe account for Stripe test payments
- Stripe CLI for local webhook forwarding

Install dependencies:

```bash
npm install
npm install --prefix client
npm install --prefix server
```

Configure environment files:

```bash
copy server\.env.example server\.env
copy client\.env.example client\.env
```

Set real local values in `server/.env`:

- `JWT_SECRET`
- `STRIPE_SECRET_KEY`
- `STRIPE_WEBHOOK_SECRET`
- PostgreSQL credentials

Start PostgreSQL:

```bash
npm run docker:up
```

Start Stripe webhook forwarding:

```bash
stripe listen --events checkout.session.completed --forward-to localhost:3000/wallets/webhook
```

Copy the printed `whsec_...` value into `STRIPE_WEBHOOK_SECRET`, then restart the backend.

Start the frontend and backend:

```bash
npm run dev
```

Local URLs:

- Frontend: http://localhost:5173
- Backend: http://localhost:3000
- PostgreSQL: localhost:5433

## Build and Validation

Build both applications:

```bash
npm run build
```

Lint both applications:

```bash
npm run lint
```

## Testing

Run backend tests:

```bash
npm test --prefix server
```

Run frontend API tests:

```bash
npm test --prefix client
```

Test coverage includes:

- JWT bearer-token validation
- Invalid and expired access tokens
- Request-user payload attachment
- Invalid and negative transfer amounts
- Self-transfer prevention
- Insufficient wallet balance
- Duplicate pending refund prevention
- Login, refresh-session, and current-user API calls

Stop PostgreSQL:

```bash
npm run docker:down
```


