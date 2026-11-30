# Weight Tracker

An offline first app for tracking weight, sleep, and waist.

From a code perspective it is a progressive web app whose pages render in the
browser from IndexedDB and sync with the server, with a small service worker
that keeps it working offline. It shares its app layer with [soccer](https://github.com/jon49/soccer)
through `@jon49/web` and `@jon49/sw`.

The app can be found for free and without even logging in at <https://weight.jnyman.com/web/>.
Note that logging in will make it so you can back up your data.
