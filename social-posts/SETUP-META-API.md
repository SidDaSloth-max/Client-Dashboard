# One-time setup for automatic Facebook + Instagram posting

You do this once. Never share the tokens in chat; paste them only into `meta-config.json`.

## 1. Create a Meta developer app (free)
1. Go to https://developers.facebook.com/apps and click **Create App**.
2. Use case: **Other** > type **Business**. Name it e.g. "Weekly Poster". Attach it to one of your business portfolios.
3. Leave the app in **Development mode**. You do not need App Review, because you are the app's admin and you only post to pages you manage.
4. If a client page lives in a portfolio you do not own (Castle is in "Katie G Dilger"), the other portfolio owner must add you as admin of that page, or create their own token.

## 2. Get a long-lived Page token for each business
Easiest route: https://developers.facebook.com/tools/explorer
1. Pick your app. Click **Generate Access Token** and tick these permissions:
   `pages_show_list, pages_read_engagement, pages_manage_posts, pages_manage_engagement, instagram_basic, instagram_content_publish, instagram_manage_comments, business_management`
2. Approve the pages: Dilger.LLC, Alex's Cords and Bundle, Castle Wedding Coordinating.
3. Open the **Access Token Debugger** (https://developers.facebook.com/tools/debug/accesstoken) and click **Extend Access Token** to make the user token long-lived (about 60 days).
4. In the Graph API Explorer, run `GET me/accounts`. Each page in the result has its own `access_token`: a Page token derived from a long-lived user token does **not expire**. Copy each page's `id` and `access_token`.
5. For each page's Instagram ID run `GET <page id>?fields=instagram_business_account`.

## 3. Create `meta-config.json` in this folder
```json
{
  "clients": [
    { "name": "Alex's Cords and Bundles", "pageId": "", "igUserId": "", "pageToken": "" },
    { "name": "Castle Coordinating & Event Planning", "pageId": "", "igUserId": "", "pageToken": "" },
    { "name": "Dilger L.L.C.", "pageId": "", "igUserId": "", "pageToken": "" }
  ]
}
```
This file holds secrets. It is excluded from git by `.gitignore`.

## 4. Test it (posts nothing)
```
powershell -NoProfile -File publish-meta.ps1 -Check
```
You should see one OK line per business with the right Page and Instagram names.
