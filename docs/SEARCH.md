# Search in Arbor

## Choose any search engine
**Security Center → Protection → Search** lists the built-in engines (DuckDuckGo, Brave, Startpage, Google, Bing, Ecosia, Kagi) and any you add. To add one, click **Add search engine** and enter:

| Field | Example |
|---|---|
| Name | `Perplexity` |
| URL | `https://www.perplexity.ai/search?q=%s` (`%s` marks where the search terms go) |
| Keyword | `p` (optional) |

To find an engine's URL, search for `test` on its website and copy the address. Then replace `test` with `%s`.

## Keyword shortcuts
Type a keyword and a space in the address bar to search that engine once: `w mycelium` searches Wikipedia, `gh arbor` GitHub, `yt lofi` YouTube. A leading `!` also works (`!w mycelium`). Built-in keywords: `d` DuckDuckGo, `b` Brave, `sp` Startpage, `g` Google, `bi` Bing, `e` Ecosia, `k` Kagi, `w` Wikipedia, `gh` GitHub, `yt` YouTube.

## Your own results first
As you type, the address bar suggests matches from your **open tabs, history and saved trails**, ranked on your device. Nothing you type is sent anywhere until you press Enter on a web search.

## Run your own search engine (SearXNG)
[SearXNG](https://docs.searxng.org) is a free, open-source metasearch engine. It queries many engines for you, strips tracking, and keeps no logs, so the search engine is yours.

```bash
docker run -d --name searxng -p 8888:8080 \
  -e SEARXNG_BASE_URL=http://localhost:8888/ \
  --restart unless-stopped searxng/searxng
```
In Arbor add **Name** `SearXNG`, **URL** `http://localhost:8888/search?q=%s`, **Keyword** `sx`, then click **Make default**. Run it on a home server or VPS to use it from every device.

## For IT: managed engines
`policies.json` can add engines users can't remove (IDs `managed-0`, `managed-1`, … in list order) and lock the default:
```json
{
  "searchEngine": "managed-0",
  "searchEngines": [{ "name": "Intranet", "url": "https://search.corp.example/?q=%s", "keyword": "corp" }]
}
```
