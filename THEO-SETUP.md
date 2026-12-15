# Turning Theo on

Do one step at a time. Each source works on its own, so Theo shows whatever is connected so far.
All settings go in Netlify: **theodash > Project configuration > Environment variables**.
Never paste a key into a chat, an email or a file in this folder.
After adding settings, redeploy once (**Deploys > Trigger deploy**) so Theo can see them.

## 1. Password
Add `THEO_PASSWORD`: a long password you choose. Theo stays locked until this exists.

## 2. Form leads (Netlify)
In Netlify, click your avatar > **User settings > Applications > New access token**.
Add it as `NETLIFY_TOKEN`. This token can change your Netlify sites, so treat it like a password.
Theo only reads with it.

## 3. Visitors and Google searches
Sign in to Google as the account that owns Analytics and Search Console.

1. At console.cloud.google.com, create a project named `theo`.
2. Under **APIs & Services > Library**, enable **Google Analytics Data API**,
   **Google Analytics Admin API** and **Google Search Console API**.
3. Under **IAM & Admin > Service Accounts**, create one named `theo`. Give it no roles.
4. Open it, then **Keys > Add key > JSON**. A file downloads.
5. From that file, add `GOOGLE_CLIENT_EMAIL` (the `client_email` value) and
   `GOOGLE_PRIVATE_KEY` (the `private_key` value, without the surrounding quotes).
   Then delete the downloaded file.
6. In Analytics: **Admin > Account access management > +**, add that email as **Viewer**.
   One time covers all six sites.
7. Search Console: adding the service account (**Settings > Users and permissions > Add user**,
   **Restricted**) is the simple way, but Google rejected brand-new service accounts with
   "email not found". If that happens, use step 8.
8. Search data through your own Google account (read-only):
   - In the same Google Cloud project: **APIs & Services > OAuth consent screen**, set it up as
     **External**, add yourself as a test user, then **Publish app** (in "Testing" the key below
     expires after 7 days; published, it does not).
   - **Credentials > Create credentials > OAuth client ID > Web application**. Under authorized
     redirect URIs add `https://developers.google.com/oauthplayground`. Note the client ID and secret.
   - At developers.google.com/oauthplayground, click the gear, tick **Use your own OAuth credentials**,
     paste the client ID and secret. In Step 1 pick **Search Console API v3 > webmasters.readonly**,
     authorize with the account that owns Search Console, then **Exchange authorization code for tokens**
     and copy the **refresh token**.
   - Add `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET` and `GOOGLE_OAUTH_REFRESH_TOKEN`
     in Netlify, then redeploy. Theo then reads search data this way instead of the service account.

## 4. Receptionist calls (Dilger L.L.C. and Alex)
In Vercel, open the ai-receptionist project's environment variables.
Copy `KV_REST_API_URL` into `CALLS_REDIS_URL`, and `KV_REST_API_READ_ONLY_TOKEN` into `CALLS_REDIS_TOKEN`.

## 5. Ask Theo (chat)
At platform.claude.com, add billing, set a monthly spend limit, and create an API key.
Add it as `ANTHROPIC_API_KEY`. It uses Claude Opus 5.5 and is billed per question.

## Adding a client later
Add one line to `netlify/lib/sites.mjs`.

## What Theo does not see
- Calls made straight to a client's own phone (only taps on the number on their website).
- Emails customers send directly, since Theo reads website forms from Netlify, not Gmail.
- Google indexing warnings (Google still emails you those).
