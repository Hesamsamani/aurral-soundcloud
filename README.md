# SoundCloud and links, an Aurral plugin

An [Aurral](https://github.com/lklynet/aurral) download source that finds songs on SoundCloud and downloads them with the `yt-dlp` that ships in the Aurral image. It also works from a pasted link, so a song from SoundCloud, Bandcamp, Aparat or any other page `yt-dlp` understands can be fetched from Manual Search.

It was written for music that the usual sources do not carry, such as Persian and other non-Western artists whose releases are missing from MusicBrainz, Soulseek and the torrent sites.

## Install

Needs an Aurral with plugins (3.x).

1. In **Settings > Plugins**, select **Install from link**, paste `https://github.com/Hesamsamani/aurral-soundcloud` and select **Check**.
2. Install **SoundCloud and links**, open it and press **Test**, then turn it on.

Or copy `manifest.json` and `index.js` into `/config/plugins/soundcloud/` and open **Settings > Plugins**.

## How it works

- **Automatic search:** for each missing song it asks SoundCloud (`scsearch`) for `artist title`, scores the results on title, artist and duration, and returns the best ones. Aurral then checks the downloaded file like any other source and sends doubtful matches to the review queue.
- **Manual Search with a link:** pick the plugin, paste a link in the **Link** box and press search. A playlist or album link returns one result per track.
- **Download:** `yt-dlp` fetches SoundCloud's own MP3 (or the best audio it has) and `ffmpeg -c copy` writes title, artist and album tags without re-encoding.

## Settings

| Setting | Default | What it does |
| --- | --- | --- |
| Only use pasted links | off | Off: also searches by itself. On: only works when you paste a link. |
| Results per search | 10 | How many SoundCloud results to look at (1 to 25). |

The plugin starts at priority 60, after the other sources, because SoundCloud is usually 128 kbps MP3 or AAC and not lossless. Change it in **Settings > Plugins**.

## Notes

- It needs no account and no API key.
- SoundCloud uploads are often remixes, covers or live versions with different titles; the duration check and Aurral's own review queue catch most of them.
- Use it only for music you have the right to download. SoundCloud's terms and the artists' rights are yours to respect.
- Tested with Aurral 3.x and `yt-dlp` 2026.12.06.

## Privacy

The plugin talks to soundcloud.com (through `yt-dlp`) and to the links you paste. It sends the artist and title of the song it is looking for.

## License

MIT
