## insights 

Service for gathering insights during event preparing created for
[clubvent](https://github.com/dupreehkuda/clubvent). 

`/restore` lets people paste an old event or summary link and copy or open its
updated address. Conversion happens in the browser and preserves the event ID;
it does not modify events or reopen closed ones. Share this page when an old
Telegram link no longer opens. It cannot redirect a request sent to a retired IP.

Check the link converter with `node --test tests/restore-link.test.mjs`.

`/santa/new` runs a Secret Santa. The organizer creates a game, gets a private
admin page and one link for the chat. Whoever wants to play enters their name
and a wishlist at that link and gets a personal link for other devices. The
organizer can put people who only know each other into groups (names are drawn
inside each group), adds rules for who must not draw whom (e.g. couples) and
draws names. Everyone then sees their recipient and that person's wishlist at
the same link. Apply `scheme.sql` before deploying. Check the draw with
`cargo test`.

`/wrapped/<key>` is a one-off year recap for one book club. While the survey is open the link asks eight questions and stores the answers in `wrapped_answers`. `/wrapped/<key>/admin/<admin_token>` shows who has answered and the totals, edits the list of people and opens the results. After that the same link plays a timed story of the year built from the votes.

The page holds no club data. Names of people live in the `wrapped` table, quotes, photos and video are loaded from object storage by the key in the link, so only people with the link can open it. A recap is created by hand: add a row to `wrapped` with the key, an admin token and the club id.
