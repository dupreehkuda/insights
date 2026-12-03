## insights 

Service for gathering insights during event preparing created for
[clubvent](https://github.com/dupreehkuda/clubvent). 

`/restore` lets people paste an old event or summary link and copy or open its
updated address. Conversion happens in the browser and preserves the event ID;
it does not modify events or reopen closed ones. Share this page when an old
Telegram link no longer opens. It cannot redirect a request sent to a retired IP.

Check the link converter with `node --test tests/restore-link.test.mjs`.

`/santa/new` runs a Secret Santa. The organizer lists people (a couple goes on
one line, comma-separated, so they never draw each other), gets a private admin
page and one link for the chat. Everyone picks their own name once per device
and sees only their recipient. Apply the `santa_*` tables from `scheme.sql`
before deploying. Check the draw with `cargo test`.
