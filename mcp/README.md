# The guide for AI assistants

An MCP server at `https://mcp.xnotary.digital/mcp`, on Cloudflare Workers. It lets a person's own
AI assistant lead them through a task: which route it needs, which provider can give them a
qualified signature, and the steps for signing, checking and timestamping on the site.

It is the one exception to "no backend", and holds only while all of this is true:

- **It never receives a document, a name or text.** Every input is a value from a list, a small
  number, a two-letter country code or, for a timestamp, a file's SHA-256. Unknown fields are refused, and a request over 8 KB is too.
- **It keeps nothing and logs nothing.** No session, no cookie, no database, no secret; Cloudflare's
  logs for it are off in `wrangler.toml`. As with any website, Cloudflare handles the connection.
- **It calls nobody, except for a timestamp.** It answers from the site's rules, bundled when it is
  built. A timestamp sends the fingerprint, salted and hashed again, to the site's three public
  calendars. They are run by volunteers, so `[[ratelimits]]` in `wrangler.toml` caps it for
  everybody together, without counting anybody's address.
- **The site works without it.**
- **It says what an assistant must not do:** no document in the chat, no password, PIN or code, and
  no signature approved for the person.

The tests in `src/` hold these. `how_to` quotes the labels on the screens, and a test fails when a
screen is renamed.

| Tool | Answers |
|---|---|
| `list_situations` | The warning, and the kinds of task |
| `next_step` | The next question or, after the last one, the outcome with its sources |
| `rank_providers` | Qualified providers that accept an ID card or passport from a country |
| `how_to` | The steps of a task, each marked as the person's or the assistant's |
| `timestamp` | A pending `.ots` for a SHA-256, for assistants that can run commands on the person's computer |

A person in a plain chat has no way to make a fingerprint there, so `how_to` leads them to the site,
which makes it in the browser and stamps in the same step.

## Work on it

Node 20 or newer; the site itself stays on 18.

```bash
npm ci
npm run check && npm test
npm run build                         # dist/worker.js
npx wrangler@4 dev --port 8799        # the real runtime, at http://localhost:8799/mcp
```

`./smoke.sh` starts the build in the real runtime and asks it one question; the release does it too.
Tests in Node cannot show a Worker that Cloudflare refuses to start.

The OpenTimestamps library (LGPL) runs only on the server here and is not handed to anybody; in the
browser it stays a separate file (`docs/relinking.md`).

## Deploy

Take `xnotary-vX.Y.Z-guide.zip` from the release: it holds the tested `dist/worker.js` and its
`wrangler.toml`. Unpack it and run `npx wrangler@4 deploy` there, with the account that has the
xnotary.digital zone; the custom domain is in `wrangler.toml`. Deploy it **before** the site, because
`/ai/` names its address, and again with every release, because the rules are inside it.

Any web page may call it (`Access-Control-Allow-Origin: *`): there is no session or secret to
borrow, and everybody gets the same answers.
