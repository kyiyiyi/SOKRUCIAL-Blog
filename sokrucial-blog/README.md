# SoKrucial Sims

Blog for sokrucial.com, running on a Cloudflare Worker


## Admin studio (updated)

The admin area is available at `/admin`. It continues to use the existing Cloudflare Worker, R2 `data.json` store, and `ADMIN_PASSWORD` secret; no new runtime dependency is required.

- The post editor has a visual formatting surface and a Markdown/source toggle.
- Drafts autosave privately after a short pause when the title is present. **Save draft** saves the current text and metadata without publishing; edits to an already-published post remain in a separate pending edit until you publish them.
- **Preview** saves a private draft and opens `/admin/preview/<slug>`. Preview pages require an active admin session and send `noindex,nofollow` plus `private, no-store` headers.
- The dashboard separates drafts and published posts and links to the existing About, FAQs, and Privacy page editors.
- Existing post records, slugs, public routes, image storage, and the public site stylesheet are retained. Markdown posts continue to render, with image, list, and blockquote support.

### Deployment notes

1. Point the `BUCKET` binding at the existing R2 bucket, set `ADMIN_PASSWORD` as a Worker secret, and set `GOOGLE_CLIENT_ID` if you want Google sign-in.
2. Deploy from this project using the existing `npm run deploy` workflow.
3. Sign in at `https://sokrucial.com/admin` and test a draft, preview, publish, and upload before relying on the editor for production content.

## SOKRUCIAL Studio extensions

The updated admin includes a reusable R2 image library (`/admin/media`), image drag-and-drop into the visual editor, insertable heading/quote/list/image blocks, custom category and tag management (`/admin/taxonomy`), scheduled publication, and a moderated comment queue (`/admin/comments`). Existing content is kept in the same `data.json` object; the added fields are backward-compatible.

### Scheduled posts

The Wrangler configuration includes a one-minute Cron Trigger. A post with a publication date is held as a draft until the scheduled handler publishes it. Confirm the Cron Trigger is enabled after deployment. The editor converts the selected local date/time to UTC before saving.

### Comments and Google sign-in

Comments are held for moderation by default. Anonymous comments are assigned a generated `KRU Member #NNNNNN` display label. Google commenters can supply a public nickname; the Google account email/name is not displayed. To enable Google sign-in, create a Google OAuth 2.0 Web application client ID, add `sokrucial.com` (and your preview/development host) to Authorized JavaScript origins, then set the Worker variable `GOOGLE_CLIENT_ID` to that client ID. If it is not configured, anonymous comments remain available. The Worker verifies Google ID tokens against Google's tokeninfo endpoint before accepting Google-identified comments.

### Important operational notes

- Keep `ADMIN_PASSWORD` configured as a Worker secret (12+ characters).
- The existing R2 binding must point to the same bucket that contains the current `data.json` and uploaded files.
- New public comments are not visible until approved in Studio.
- This implementation stores comments and taxonomy in the existing R2 JSON store; it does not require Firebase or a separate database.
- Anonymous posting is intentionally available without Google sign-in. Use moderation and Cloudflare rate limiting/WAF rules to reduce spam before opening comments widely.


### Before deploying this updated repository

In `wrangler.jsonc`, set the `bucket_name` for the existing R2 bucket on the `BUCKET` binding (keep the bucket that already contains your live `data.json` and media). The original uploaded repository omitted that required binding value, so I have not guessed or replaced your bucket name. Also verify `GOOGLE_CLIENT_ID` is set as a normal Worker variable if you want Google sign-in; anonymous comments do not depend on it.


Review the Privacy Policy page in Studio before enabling public comments. The source default privacy page now describes anonymous KRU Member labels, optional Google nickname sign-in, moderation, and R2 comment storage; if your live Privacy Policy text is already saved in `data.json`, update that page manually in `/admin/page?name=privacy` so the live page includes the new details.
