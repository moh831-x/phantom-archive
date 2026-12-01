# Phantom Archive

**Give vanished websites one more night.**

Phantom Archive is a small, atmospheric research tool for finding public captures of websites in the Internet Archive's Wayback Machine. Search a domain, scan its timeline, and open a capture directly at its source.

## Run locally

This app has no build step, dependencies, or API key. From this directory run:

```sh
node server.js
```

Open <http://localhost:4173> in a browser. Search requires an internet connection to the Internet Archive CDX API. The local Node server proxies that fixed endpoint because CDX responses cannot be read directly by cross-origin browser code.

## How to use

1. Enter a URL such as `example.com` or `https://example.com/about`.
2. Select **Tune the archive**.
3. Review the earliest and latest captures, year-by-year signal, and dated snapshots.
4. Open any capture at `web.archive.org`.

Phantom Archive does not host or alter archived pages and does not save search history. Results are supplied by the Internet Archive; not every URL has captures.

## Data source

Searches use the public Internet Archive CDX API. Captures open through the Internet Archive Wayback Machine. See the [Internet Archive Terms of Use](https://archive.org/about/terms.php).

## Development checks

```sh
node --check app.js
```

Manual end-to-end check: run the local server, search a known domain, verify the timeline and capture count, open a snapshot in a new tab, then test an invalid URL and a domain with no results. Check keyboard navigation and a 360px viewport.

## Built with Kiro

The project was developed with Kiro IDE using spec-driven tasks. Product and engineering steering live in `.kiro/steering/`, the feature spec and acceptance criteria live in `.kiro/specs/`, and a file-save hook runs the JavaScript syntax check. These files are included for reviewers.

## License

MIT. See [LICENSE](LICENSE).
