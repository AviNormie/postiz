# Fork changes

This repository is a public fork of [gitroomhq/postiz-app](https://github.com/gitroomhq/postiz-app) (AGPL-3.0), based on `v2.31.0` (moved from `v2.30.0`; v2.31.0 adds `PUT /public/v1/posts/:id/date`). Since 2026-12-29 it also has upstream's `main` up to `98ecd96` (54 commits after v2.31.0, merged without conflicts; no release tag yet). It runs as the posting engine behind a separate app; customers only see the pages that connect a social account. Every change from upstream is listed here. When merging an upstream release, re-check each entry's files and the "Re-check" notes.

## 1. Brand on the connect pages

**Why:** customers see the engine only on the connect pages, and those must show our brand, not Postiz. The rest of the app is never shown to customers and keeps the upstream branding.

**How:** the brand name comes from `NEXT_PUBLIC_BRAND_NAME` (default `Marketer`), read on the server at runtime and handed to the browser through the variables context (`brandName`), so one image serves any brand. The texts use the existing translations with a `{{brand}}` value instead of the word Postiz.

Customer-visible pages:
- `/integrations/connect/<token>` (connect link)
- `/integrations/social/<provider>` (OAuth return), including its page picker, confirmation, success and error screens

Files:
- `apps/frontend/src/components/launches/brand.tsx` (new): `brandName`, and the source link of change 3
- `apps/frontend/src/app/(app)/layout.tsx`: passes `brandName` to the variables context
- `libraries/react-shared-libraries/src/helpers/variable.context.tsx`: optional `brandName`
- `apps/frontend/src/app/(app)/integrations/connect/layout.tsx`, `apps/frontend/src/app/(app)/integrations/social/layout.tsx`: page title `<brand> - Connect Channel`
- `apps/frontend/src/components/launches/connect.link.tsx`: brand in the texts; the Postiz logo tile shows the brand's first letter; "Secured by" shows the brand name instead of the Postiz wordmark
- `apps/frontend/src/components/launches/continue.integration.tsx`: brand in the confirmation title
- `apps/frontend/src/components/new-launch/providers/continue-provider/with-continue-provider.tsx`, `.../facebook/facebook.continue.tsx`, `.../instagram/instagram.continue.tsx`: brand in the page picker
- `apps/frontend/src/app/(app)/integrations/connect/[token]/page.tsx`: comment only
- `libraries/react-shared-libraries/src/translation/locales/*/translation.json` (15 languages, 8 lines each): `Postiz` replaced by `{{brand}}` in `connect_link_title`, `connect_link_automate`, `connect_link_system`, `connect_link_redirect`, `connect_confirm_title`; keys renamed `back_to_postiz` -> `back_to_brand`, `not_selectable_page_not_granted_to_postiz` -> `not_selectable_page_not_granted_to_brand`, `you_did_not_grant_postiz_access_to_this_page` -> `you_did_not_grant_brand_access_to_this_page`
- `apps/frontend/public/favicon.ico`: replaced by a plain purple rounded square (the whole app uses this file)

Re-check after a merge:
- New or changed text on those pages, in the components above or any component they start rendering, and in the translation files. Upstream translation changes to the keys above will conflict; keep `{{brand}}` and the renamed keys.
- Any new `t()` call that uses one of the keys above must pass `brand` in its values, or the page shows a literal `{{brand}}`.
- `grep -rni "postiz\|gitroom" ` over the files above, ignoring `@gitroom/` import paths.

## 2. Polotno removed

**Why:** Polotno is a paid commercial SDK and cannot ship in this fork.

**How:** the `polotno` dependency, the design editor and its two entry points ("Design Media" in the media toolbar, "Editor" next to a media setting) are removed. `plontoKey` / `NEXT_PUBLIC_POLOTNO` is no longer read.

Files:
- `package.json`, `pnpm-lock.yaml` (lockfile regenerated with pnpm 10.6.1 `--lockfile-only`; this also drops Polotno's transitive packages such as `@blueprintjs/*`, `konva`, `mobx`)
- `apps/frontend/src/components/launches/polonto.tsx`, `apps/frontend/src/components/launches/polonto/polonto.picture.generation.tsx` (deleted)
- `apps/frontend/src/components/media/media.component.tsx`
- `libraries/react-shared-libraries/src/helpers/variable.context.tsx`, `apps/frontend/src/app/(app)/layout.tsx`, `apps/frontend/src/app/(provider)/layout.tsx`, `apps/frontend/src/app/(extension)/layout.tsx`

Left in place: `apps/frontend/src/app/polonto.css` (Blueprint CSS, not Polotno code), `NEXT_PUBLIC_POLOTNO` in `.env.example` and `docker-compose.yaml` (unused).

Re-check after a merge: `grep -rn "polotno" --include=package.json --include='*.ts*' .` and `grep -c polotno pnpm-lock.yaml` must find nothing. Upstream changes to the editor files or to the media toolbar will conflict; keep them removed. If upstream adds `polotno` back to `package.json`, remove it and regenerate the lockfile.

## 3. Source code link

**Why:** AGPL-3.0 section 13 requires offering the source to users who interact with the program over a network.

**How:** a "Source code" link at the bottom of both connect layouts, pointing at `NEXT_PUBLIC_SOURCE_URL` (default `https://github.com/AviNormie/postiz`). Set it in the deployment to the commit the image was built from (`https://github.com/AviNormie/postiz/tree/<sha>`).

Files: `apps/frontend/src/components/launches/brand.tsx`, `apps/frontend/src/app/(app)/integrations/connect/layout.tsx`, `apps/frontend/src/app/(app)/integrations/social/layout.tsx`

Re-check after a merge: the two layouts still render `<SourceLink />`.

## 4. Container image name

**Why:** images must be published to this fork's registry, not upstream's.

**How:** `.github/workflows/build-containers.yml` pushes to `ghcr.io/<owner>/<repo>` in lowercase (`ghcr.io/avinormie/postiz`) instead of `ghcr.io/gitroomhq/postiz-app`, and adds a tag with the commit SHA next to the version tag and `latest`.

Files: `.github/workflows/build-containers.yml`

Re-check after a merge: upstream edits to this workflow will conflict, and any new step must use `$IMAGE`, not `ghcr.io/gitroomhq/postiz-app`.

## 5. Moving a scheduled post back to draft could still publish it

**Why:** going from scheduled to draft stopped the post's publish workflow only when Temporal's search index already listed it, about a second after the workflow started. A draft switched sooner was either marked ERROR "Already posted" or kept its workflow, which published the draft at the old date.

**How:**
- `startWorkflow` (draft path) and `deletePost` in `posts.service.ts` also terminate the workflow by its known id, `post_<postId>`, after the search-index lookup; not-found is ignored. Every draft path goes through `startWorkflow` (status change, change date of a draft, re-save as draft). The schedule path was already safe: its start uses `TERMINATE_EXISTING` on the same id.
- `postWorkflowV113` returns quietly when it starts on a post that is already DRAFT (instead of marking it ERROR "Already posted"; the schedule call starts the workflow without waiting, so it can land after the draft switch), and returns after its sleep unless the post is still QUEUE. Both changes sit behind `patched()` (`post-draft-before-start`, `post-state-after-sleep`) so runs started before the change replay unchanged.

Files: `libraries/nestjs-libraries/src/database/prisma/posts/posts.service.ts`, `apps/orchestrator/src/workflows/post-workflows/post.workflow.v1.1.3.ts`

Re-check after a merge: if upstream adds a new post workflow version, move the two `patched()` checks into it (no `patched()` needed in a brand-new version) and keep the id-based terminate wherever `startWorkflow` / `deletePost` still look workflows up with `postId="..."`. Drop this entry if upstream fixes it.

Upstream bug report:
> **Switching a scheduled post to draft right after scheduling marks it ERROR or still publishes it**
>
> `PUT /public/v1/posts/:id/status` with `draft` (and any other path that turns a post into a draft) stops the post's workflow by searching Temporal for `postId="..." AND ExecutionStatus="Running"`. The visibility index lags about 1 to 1.5 s behind a workflow start, so a workflow started moments earlier is not found. Within ~100 ms the workflow then reads the post as DRAFT and marks it ERROR "Already posted" (20 of 20 tries); between ~0.1 and 1 s the post shows DRAFT but `post_<id>` keeps running and, after its sleep, publishes the draft at the old date, because `postWorkflowV113` does not re-read the state after sleeping. `deletePost` has the same lookup, so a just-scheduled post that is deleted keeps a sleeping workflow.
>
> Reproduce: create a post with `type: "schedule"` and a future date, then immediately `PUT /public/v1/posts/<id>/status` `{"status":"draft"}`. The post ends as ERROR "Already posted". With a 0.5 s gap it ends as DRAFT, but `temporal workflow describe -w post_<id>` shows it Running.
>
> Fix: also terminate by the known id (`client.workflow.getHandle(\`post_${postId}\`).terminate()`, ignoring not-found) in `startWorkflow`'s draft path and in `deletePost`; in the workflow, return without an error when the post is DRAFT at start, and return after the sleep unless the post is still QUEUE (behind `patched()` for running workflows).

## 6. nginx answers 502 "no live upstreams" after the container starts

**Why:** `var/docker/nginx.conf` proxied to `localhost:3000` and `localhost:4200`. `localhost` resolves to 127.0.0.1 and ::1, so nginx builds a two-server upstream; a request that arrives before the backend listens marks both addresses failed for `fail_timeout` (10 s), and that worker then answers 502 "no live upstreams" even after the backend is up. A single-address upstream is never marked failed.

**How:** proxy to `127.0.0.1:3000` and `127.0.0.1:4200`. The backend and frontend listen on all addresses, so IPv4 loopback reaches both.

Files: `var/docker/nginx.conf`

Re-check after a merge: upstream changes to `proxy_pass` lines conflict; keep `127.0.0.1`.

Upstream bug report:
> **Docker image returns 502 "no live upstreams" for a while after start**
>
> `var/docker/nginx.conf` uses `proxy_pass http://localhost:3000/` and `http://localhost:4200/`. In the image `localhost` resolves to both 127.0.0.1 and ::1, so each location gets an implicit upstream with two servers. A request that arrives before the backend listens gets "connection refused" on both, nginx marks both unavailable for 10 s, and further requests handled by that worker fail with `502` and `no live upstreams while connecting to upstream` in the log, even once the backend is listening.
>
> Reproduce: start the container and poll `/api/public/v1/is-connected` (or any API path) in a loop from the moment port 5000 opens, then fire a burst of parallel requests as soon as one succeeds; some of the burst return 502 and the log shows `no live upstreams`.
>
> Fix: `proxy_pass http://127.0.0.1:3000/;` and `proxy_pass http://127.0.0.1:4200/;`. With one address nginx never marks the upstream unavailable.

## 7. The connect pages wear the app's looks

**Why:** the connect link and the return from a platform are the only engine pages a customer sees. They were upstream's black and purple, which reads as a different product from the app that sends people here. The app has two looks, founder (glass over a painting) and cool (cream paper, forest green), each by day and by night, and these pages now show whichever one the person is using.

**How:** the app ends its link with the look, as `#founder-dark-empire` (look, day or night, painting). `ConnectSkin` wraps both layouts: a script that runs before paint copies the hash to `localStorage.connectLook` (the return from the platform carries no hash) and puts `data-look` and `data-wall` on the wrapper. `.connect-skin` in `global.scss` holds the four sets of colours as `--cs-*` variables, with founder by night as the default when no look arrives. The two components use `connect-*` classes instead of fixed colours, and the purple glow behind each screen is gone. The three paintings are copies of the app's `public/wallpapers` (public domain), referenced from the stylesheet so they are served under `/_next/static`, which the proxy already allows. Fonts are Geist (founder), Outfit and Fraunces (cool) through `next/font/google`, so the image build needs to reach Google Fonts.

Files: `apps/frontend/src/components/launches/connect.skin.tsx` (new), `apps/frontend/src/app/global.scss`, `apps/frontend/src/app/connect-walls/` (new), `apps/frontend/src/app/(app)/integrations/connect/layout.tsx`, `apps/frontend/src/app/(app)/integrations/social/layout.tsx`, `apps/frontend/src/components/launches/connect.link.tsx`, `apps/frontend/src/components/launches/continue.integration.tsx`, `apps/frontend/src/components/launches/brand.tsx`

Re-check after a merge: upstream edits to the two components bring back fixed colours (`bg-[#1A1919]`, `text-white`, the "Background gradient decoration" blocks); swap them for the `connect-*` classes again. If the app's colours or paintings change (its `globals.css`, `public/wallpapers`), copy them to `.connect-skin` and `connect-walls`. The page picker inside `continue.integration.tsx` is upstream's and only recoloured through `--color-forth`, `--color-third`, `--color-seventh` and `--color-input`.

## 8. Published posts can be deleted and edited on the platform

**Why:** upstream's delete only marks the post deleted here; the published copy stays on the platform, and nothing in upstream ever removes or changes one. People deleting or correcting a post in the app expect that to happen on their account.

**How:** providers get two optional methods, `deletePost(accessToken, releaseId, integration)` and `editPost(accessToken, releaseId, message, integration)`. Both go through `SocialAbstract.changePublished`, a single request with no retries where a 401 means reconnect.

- `DELETE /public/v1/posts/:id?platform=true` first calls `deletePost` for every published post of the group, then deletes as before. Without the parameter nothing changes.
- `PUT /public/v1/posts/:id/content` (`{ content }`, new) calls `editPost` for one published post and then saves the text here. The media of the post is not changed.
- When the platform refuses, or the provider lacks the method, the request answers 400 with the platform's reason and nothing changes here, so it can be tried again.

| Provider | Delete | Edit |
|---|---|---|
| Mastodon (and custom instances) | `DELETE /api/v1/statuses/:id` | `PUT /api/v1/statuses/:id`, sending the current media ids again or the instance drops them |
| X | `DELETE /2/tweets/:id` | not built: X edits only for Premium accounts, within an hour |
| LinkedIn, LinkedIn Page | `DELETE /rest/posts/{urn}` | `PARTIAL_UPDATE` of `commentary` |

All of them use scopes the channels already have. Not built: Facebook (its documentation limits deleting to selected developers), Instagram (`instagram_manage_contents`) and Threads (`threads_delete`) need permissions the providers do not ask for, and neither can change a caption.

Files: `libraries/nestjs-libraries/src/integrations/social.abstract.ts` (`changePublished`), `.../social/social.integrations.interface.ts`, `.../social/mastodon.provider.ts`, `.../social/mastodon.custom.provider.ts`, `.../social/x.provider.ts`, `.../social/linkedin.provider.ts`, `libraries/nestjs-libraries/src/database/prisma/posts/posts.service.ts` (`changeOnPlatform`, `deleteFromPlatform`, `editPublishedPost`, `deletePost`), `.../posts/posts.repository.ts` (`updateContent`), `libraries/nestjs-libraries/src/dtos/posts/edit.published.post.dto.ts` (new), `apps/backend/src/public-api/routes/v1/public.integrations.controller.ts`

Re-check after a merge: `PostsService.deletePost` keeps its third argument and the call to `deleteFromPlatform` before the repository delete. To add a platform, implement the methods in its provider; the app lists the platforms it offers each action for in its `platforms.ts`. When this was written none of these calls had run against a real account, only the refusal path with a bad token.

## 9. A LinkedIn profile connects without the reviewed product

**Why:** upstream's LinkedIn provider asks for seven permissions, four of which (`r_basicprofile`, `rw_organization_admin`, `w_organization_social`, `r_organization_social`) only come with the "Advertising API" product, which LinkedIn reviews and may refuse. Without them the connection is rejected with `NotEnoughScopes`, although posting to a profile needs only `w_member_social`.

**How:** `LinkedinProvider.scopes` is `openid`, `profile`, `w_member_social`, plus the four when `LINKEDIN_ADVERTISING_API` is `true`. `LinkedinPageProvider` keeps all seven. Without the product LinkedIn issues no refresh token (the token lasts 60 days, then the channel asks to be reconnected), the profile's handle is not read (`/v2/me`) and the company mention lookup fails.

Files: `libraries/nestjs-libraries/src/integrations/social/linkedin.provider.ts`, `.env.example`

Re-check after a merge: upstream changes to `scopes` in `linkedin.provider.ts`. When this was written no LinkedIn app existed to try it with.

## 10. Local storage publishes media when the engine's address is private

**Why:** with `STORAGE_PROVIDER=local` an upload is saved under its public address, `FRONTEND_URL/uploads/...`, and publishing downloads it from there through the SSRF-safe client. On a development machine `FRONTEND_URL` is `http://localhost:...`, which that client refuses ("Blocked IP"), so every post with an image or a video failed with "Could not publish after several attempts". Production stores media in R2 and is not affected.

**How:** `SocialAbstract.storedOnDisk(path)` turns such an address into the file's path under `UPLOAD_DIRECTORY`, and `readOrFetch`, `mediaSize` and `mediaChunk` start with it, so they read the file from disk; `localMediaPath` still refuses anything outside the upload directory. Mastodon streams its upload itself, so `uploadFile` does the same there. Providers that download `media.path` on their own (not through these helpers) still fail on a private address.

Files: `libraries/nestjs-libraries/src/integrations/social.abstract.ts`, `libraries/nestjs-libraries/src/integrations/social/mastodon.provider.ts`

Re-check after a merge: the three readers keep `path = this.storedOnDisk(path)` as their first line.

Checked on 2026-12-28 with a real LinkedIn profile: a post with an image was published, edited and deleted (changes 8 and 9 with it). Mastodon's branch of the change has not run against a real account.

## 11. X says when its API credits are used up

**Why:** X sells API use as prepaid credits. With none left it answers 402 `credits-depleted`, which upstream's X provider does not recognise, so the post failed with "Unknown Error" and nobody could tell why.

**How:** `XProvider.handleErrors` maps that answer to a plain message ("the X API credits of this service are used up"), which is what the notification and the failed post then show.

Files: `libraries/nestjs-libraries/src/integrations/social/x.provider.ts`

Re-check after a merge: the `credits-depleted` branch in `handleErrors`. Seen for real on 2026-12-27 (the answer is quoted from that failure); the new message itself has not been seen on a failed post yet.

## 12. A guard against private files and planted malware

**Why:** other repositories of this account were rewritten by an attacker in 2026 (a loader file named `init` run from a package script, code hidden after hundreds of spaces in config files, fake fonts run by an editor task, `.env` taken out of `.gitignore`). This fork is public, so nothing private may reach it either.

**How:** `scripts/repo-guard.mjs` (plain node, no packages) refuses a tree with: an env file or a private note, a key by its shape, any value from the local env files, a file named `init`, a lifecycle script that is not on its list, code after 200 spaces or a line over 5000 characters, a config file that runs code, an editor task that runs on opening the folder, local font files, a workflow naming a bare IP address, or a `.gitignore` that no longer ignores `.env`. It runs in the `Guard` workflow on every push and pull request, before anything is installed, and as `.githooks/pre-push` on the commit being pushed. `scripts/repo-guard.test.mjs` plants each problem and checks it is refused.

Files (all new): `scripts/repo-guard.mjs`, `scripts/repo-guard.test.mjs`, `.githooks/pre-push`, `.github/workflows/guard.yml`

Per clone, once: `git config core.hooksPath .githooks`. `git push --no-verify` skips the hook; the workflow still runs.

Re-check after a merge: the guard's `config` names upstream's own install scripts (`postinstall` in `package.json` and `apps/frontend/package.json`, `publish` in `apps/sdk/package.json`) word for word and skips one upstream file with a long line; when upstream changes one of them, read the new command before putting it on the list.

## 13. The dashboard's features on the public API

**Why:** upstream offers tags, signatures, sets, channel settings, customer groups, media clean-up, webhooks, auto-post from a feed and per-post numbers only to its own dashboard, which signs in with a user. An app that works through an organization's API key could not reach any of them.

**How:** new routes in the public controller. Each is one call into the service the dashboard's own controller already uses, always with the key's organization. No plan or policy is checked: limits are the calling app's business.

| Area | Routes under `/public/v1` | Service |
|---|---|---|
| One post, with every item of its thread, its tags and settings | `GET /posts/:id` | `PostsService.getPost` |
| Tags | `GET /tags`, `POST /tags`, `PUT /tags/:id`, `DELETE /tags/:id` | `PostsService` |
| Signatures | `GET /signatures`, `POST /signatures`, `PUT /signatures/:id`, `DELETE /signatures/:id` | `SignatureService` |
| Sets (saved composer contents) | `GET /sets`, `POST /sets`, `PUT /sets`, `DELETE /sets/:id` | `SetsService` |
| Channel settings | `POST /integrations/:id/time`, `PUT /integrations/:id/name`, `POST /integrations/:id/enable`, `POST /integrations/:id/disable`, `POST /integrations/:id/settings` | `IntegrationService` |
| Customer groups | `PUT /integrations/:id/group` (`{ name }`; makes the group, an empty name leaves it), `PUT /groups/:id` (rename) | `IntegrationService.updateOnCustomerName`, `updateCustomerName` |
| Media | `DELETE /media/:id`, `POST /media/information` (alternative text, thumbnail) | `MediaService` |
| Webhooks | `GET /webhooks`, `POST /webhooks`, `PUT /webhooks`, `DELETE /webhooks/:id` | `WebhooksService` |
| Auto-post from a feed | `GET /autopost`, `POST /autopost`, `PUT /autopost/:id`, `DELETE /autopost/:id`, `POST /autopost/:id/active` | `AutopostService` |
| Numbers per published post | `GET /analytics/:integration/posts?date=` | `PostsService.getChannelPostsAnalytics` |

`GET /integrations` also returns `platformName` (the name the platform gave, next to the one set here), `time` (posting times) and `additionalSettings`.

Three things differ from the dashboard's routes, on purpose:

- A row of another organization answers 404 `{ msg: 'Not found' }` (the private `own` helper turns prisma's "no row" into it) instead of a 500.
- The services behind `PUT /signatures/:id`, `PUT /sets` and `PUT /autopost/:id` write a new row when they do not find the id, so these routes look the id up among the organization's own first and answer 404.
- A channel joins a group by the group's name only. `IntegrationRepository.updateIntegrationGroup` (by group id) does not check whose group it is, so it is not offered. `updateOnCustomerName` makes the group before it looks for the channel, so the route checks the channel first.

Not offered: `IntegrationRepository.updateNameAndUrl` (it filters by id alone).

Files: `apps/backend/src/public-api/routes/v1/public.integrations.controller.ts`

Re-check after a merge: the routes still compile against the services' signatures, and the app's `pnpm test:contract` passes (`test/contract/dashboard.test.ts` uses every route as its own organization and as another one). `AutopostDto.lastUrl` is optional in the DTO and required by the database: callers send `''`.

## 14. A file's own name and alternative text on the public media routes

**Why:** an app that keeps a media library through the public API could not show a file under the name it was uploaded with, nor search by it (`GET /media?search=` matches `originalName`, which the public upload never stored), and could not read back the alternative text it saved with `POST /media/information`.

**How:** `POST /upload` passes the uploaded file's own name on to `MediaService.saveFile` / `saveUploadedFile`, which already take it. Multer reads the name from the header as latin1 while clients send UTF-8, so it is decoded as UTF-8 first (and left as it was when that does not give valid text). `GET /media` also returns `alt`.

Files: `apps/backend/src/public-api/routes/v1/public.integrations.controller.ts`

Re-check after a merge: the app's `pnpm test:contract` passes (`test/contract/media-library.test.ts` uploads a file and finds it by its name, and reads its alternative text from the list).

## 15. The connect pages read in the app's new font

**Why:** the app's founder look changed its font from Geist to Plus Jakarta Sans. The connect pages (change 7) load their own copy of the app's fonts, so they kept the old one and no longer matched the app that sends people here.

**How:** `ConnectSkin` loads Plus Jakarta Sans in place of Geist, and the founder look in `global.scss` reads `--font-jakarta`. The cool look (Outfit, Fraunces headings) is unchanged.

Files: `apps/frontend/src/components/launches/connect.skin.tsx`, `apps/frontend/src/app/global.scss`

Re-check after a merge: nothing upstream touches these lines. When the app changes a font again (`src/app/[locale]/layout.tsx` and `--body-font` in its `globals.css`), change it here too.

## 16. Automations and typed-credential connects on the public API

**Why:** upstream offers "plugs" (repost or comment when a post reaches N likes; other channels reposting or commenting after a post) and the connect flows of platforms without an OAuth redirect (Bluesky, Nostr, Lemmy, Dev.to, Hashnode, WordPress, Listmonk, Medium with typed fields; Telegram and Moltbook with small flows of their own) only to its own dashboard, which signs in as a user. An app that works through an organization's API key could reach none of them.

**How:** new routes in the public controller, each one a thin call into what the dashboard already uses, always with the key's organization. Connecting does not copy the connect code: `PublicApiModule` also provides `NoAuthIntegrationsController`, and the credentials routes make a state in Redis (as `GET /integrations/social/:integration` does), then call its `connectSocialInternal` (the handler behind `POST /integrations/social-connect/:integration`, now public instead of private) with `confirmed: true`. So the same `authenticate`, channel limit, "already connected as another channel" refusal, reconnect rules and refresh workflow apply. The typed fields become `code` the way the dashboard's form does it: base64 of the JSON of the provider's `customFields` keys (a missing one takes the form's default); Moltbook's key is the code as it is.

| Area | Routes under `/public/v1` | Service |
|---|---|---|
| Automations | `GET /plugs`, `GET /integrations/:id/plugs`, `POST /integrations/:id/plugs`, `PUT /plugs/:id/activate`, `GET /internal-plugs/:identifier` | `IntegrationManager`, `IntegrationService` |
| How each platform connects | `GET /providers` | `IntegrationManager` |
| Typed credentials | `POST /integrations/:provider/credentials` (`{ fields, refresh? }`) | `connectSocialInternal` |
| Telegram | `GET /integrations/telegram/link`, `GET /integrations/telegram/updates?word=`, `POST /integrations/telegram/connect` (`{ state, chatId }`) | `TelegramProvider`, `connectSocialInternal` |
| Moltbook | `POST /integrations/moltbook/register`, `POST /integrations/moltbook/status` (`{ apiKey }`; the dashboard's route takes the key in the query string, this one in the body so it stays out of access logs) | `MoltbookProvider` |

Post automations ("internal plugs") are not a route: they are keys in a post's `settings` (`plug--<identifier>--integrations`, `--delay`, `--active`), which the public `POST /posts` already keeps (checked on the live engine: no settings DTO strips unknown keys, and `GET /posts/:id` gives them back). The workflow does not read `--active`: a plug runs whenever `--integrations` is not empty.

Care points:

- A channel of another organization answers 404 `{ msg: 'Not found' }`. `IntegrationRepository.createOrUpdatePlug` filters by organization only inside `where`, so for a channel of another organization it would create a row owned by the caller on that channel: the route checks the channel first. `changePlugActivation` filters by organization and id (404 through `own`).
- The post workflow runs a saved plug's function by name on the provider, so `POST /integrations/:id/plugs` only accepts a `func` that is one of the channel's provider's plugs (400).
- `refresh` in the credentials route must be a channel of the organization and of the same platform (404 / 400). Anything else the shared connect refuses (a different account on reconnect, another provider's channel with the same id, the channel limit) comes back as 400 `{ msg }`.
- What the person typed is never put in a message or a log by these routes, and the state in Redis is deleted after every try. Errors are the provider's own plain reasons. The provider's own `authenticate` may log (Bluesky prints the error it caught); that is upstream's code and was not changed.
- Providers that take a server address go through their own `authenticate` (Bluesky checks it with the SSRF guard first); there is no HTTP call of ours.
- Telegram: the bot is one for the whole engine, and `updates` reads all its updates, as the dashboard's route does. What keeps one organization from another's chat is the word: 10 random characters made by `link` and known only to the caller; the chat comes back only for the word asked about, and `connect` needs the `state` that `link` made for the same organization (another organization's state answers 404).
- The channel limit is the dashboard's: `@CheckPolicies` on the routes, and `connectSocialInternal` checks it again for a channel that is new.

Files: `apps/backend/src/public-api/routes/v1/public.integrations.controller.ts`, `apps/backend/src/public-api/public.api.module.ts`, `apps/backend/src/api/routes/no.auth.integrations.controller.ts` (`connectSocialInternal` public)

Re-check after a merge: `connectSocialInternal` keeps the body `{ state, code, timezone, refresh, confirmed }` and the Redis keys `organization:`, `login:`, `provider:`, `refresh:` (the credentials routes make them), `getAllPlugs` still lists `methodName`, and the app's `pnpm test:contract` passes.
