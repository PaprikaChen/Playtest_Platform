"""Builds talk-script.html (phone-friendly, one file) from talk-script.md. Run: python3 docs/demo-day/build-talk-script.py"""
import html, pathlib, re, markdown

here = pathlib.Path(__file__).parent
md = markdown.Markdown(extensions=["tables", "toc", "sane_lists", "nl2br"])
src = (here / "talk-script.md").read_text()
# Python-Markdown needs a blank line before a list that follows a paragraph line
src = re.sub(r"(?m)^([^\n\-\d|>#][^\n]*)\n(- |\d+\. )", r"\1\n\n\2", src)
body = md.convert(src)
# wrap tables so they scroll sideways on their own instead of widening the page
body = body.replace("<table>", '<div class="scroll"><table>').replace("</table>", "</table></div>")

def short(name):
    m = re.match(r"(\d+) · ", name)
    if m: return m.group(1)
    n = re.split(r"[（(：:，]", name)[0].strip()
    return {"现场演示": "演示", "不同听众，不同角度": "听众", "30 秒展台版": "展台", "分工建议": "分工", "被问到时": "Q&A"}.get(n, n.replace("附录", "附录"))

chips = []
tops = [c for t in md.toc_tokens for c in (t["children"] if t["level"] == 1 else [t])]
for t in tops:
    chips.append(f'<a class="part" href="#{t["id"]}">{html.escape(short(t["name"]))}</a>')
    for c in t["children"]:
        if re.match(r"\d+ · ", c["name"]):
            chips.append(f'<a href="#{c["id"]}">{html.escape(short(c["name"]))}</a>')

page = f"""<!doctype html><html lang="zh"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Playmur Talk Script</title>
<meta name="claude:search" content="A phone-friendly speaker script for a demo-day talk, page by page. Spoken lines stand out as large quotes, stage notes are quieter, and a sticky bar jumps between pages. Like a teleprompter or cue cards.">
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Nunito:wght@400;600;800&display=swap" rel="stylesheet">
<style>
/* VOICE everyday: cue cards read under stage light
   IDEA speaker cue cards; what you say is big, what you do is small
   PICTURE the spoken quotes themselves, set large on a sky card
   COLOUR sky #e9f3ff ground, ink #13233a, sky blue #3575d4, lantern amber #f2a93b
   TYPE Nunito 800 + Nunito
   LAYOUT one column up to 720px, sticky jump bar; same on a phone */
:root{{color-scheme:light dark;--bg:light-dark(#f4f8ff,#0e1726);--card:light-dark(#ffffff,#16233a);--ink:light-dark(#13233a,#e8eefb);--mute:light-dark(#55657d,#9fb0cc);--sky:light-dark(#3575d4,#7eb0ff);--say:light-dark(#e6f0ff,#1b2f52);--amber:light-dark(#b86b00,#f2b75b);--line:light-dark(#d6e2f3,#26375a)}}
:root[data-theme=light]{{color-scheme:light}}:root[data-theme=dark]{{color-scheme:dark}}
*{{box-sizing:border-box;min-width:0}}
html{{scroll-padding-top:calc(64px + env(safe-area-inset-top,0px))}}
body{{margin:0;background:var(--bg);color:var(--ink);font:17px/1.6 Nunito,system-ui,sans-serif;overflow-x:clip;-webkit-text-size-adjust:100%}}
body::before{{content:"";position:fixed;inset:0 0 auto;height:env(safe-area-inset-top,0px);background:var(--bg);z-index:3}}
nav{{position:sticky;top:env(safe-area-inset-top,0px);z-index:2;background:color-mix(in srgb,var(--bg) 92%,transparent);backdrop-filter:blur(8px);border-bottom:1px solid var(--line);display:flex;gap:6px;overflow-x:auto;padding:10px max(16px,env(safe-area-inset-right,0px)) 10px max(16px,env(safe-area-inset-left,0px));scrollbar-width:none}}
nav a{{flex:none;min-width:40px;text-align:center;padding:7px 11px;border-radius:999px;background:var(--card);border:1px solid var(--line);color:var(--ink);text-decoration:none;font-weight:800;font-size:15px}}
nav a.part{{background:var(--sky);border-color:var(--sky);color:#fff}}
main{{max-width:720px;margin:0 auto;padding:20px max(16px,env(safe-area-inset-right,0px)) calc(60px + env(safe-area-inset-bottom,0px)) max(16px,env(safe-area-inset-left,0px))}}
h1{{font-size:clamp(30px,8vw,44px);line-height:1.08;letter-spacing:-.02em;font-weight:800;margin:8px 0 12px}}
h2{{font-size:26px;line-height:1.15;font-weight:800;margin:44px 0 12px;padding-top:16px;border-top:3px solid var(--sky)}}
h3{{font-size:21px;line-height:1.25;font-weight:800;margin:30px 0 8px;color:var(--sky)}}
p,li{{overflow-wrap:anywhere}}
blockquote{{margin:12px 0;padding:14px 16px;background:var(--say);border-radius:14px;font-size:20px;line-height:1.5;font-weight:600}}
blockquote p{{margin:.35em 0}}
em{{color:var(--mute);font-style:normal;font-size:15px}}
p>em:only-child{{display:block;border-left:3px solid var(--amber);padding-left:10px}}
blockquote em{{font-size:16px}}
code{{font:inherit;font-weight:800;color:var(--amber)}}
strong{{font-weight:800}}
hr{{border:0;margin:28px 0}}
.scroll{{overflow-x:auto;margin:12px -4px;padding:0 4px}}
table{{border-collapse:collapse;font-size:15px;line-height:1.45;min-width:560px;background:var(--card);border-radius:10px;overflow:hidden}}
th,td{{text-align:left;vertical-align:top;padding:8px 10px;border-bottom:1px solid var(--line)}}
th{{font-weight:800;background:var(--say)}}
a{{color:var(--sky)}}
@media(max-width:600px){{.scroll{{overflow:visible;margin:12px 0;padding:0}}table{{min-width:0;width:100%;background:none}}thead{{display:none}}tr{{display:block;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:6px 12px;margin-bottom:10px}}td{{display:block;border:0;padding:5px 0}}td::before{{content:attr(data-l);display:block;font-size:13px;font-weight:800;color:var(--sky)}}td:first-child{{font-weight:800}}}}
#top{{position:fixed;right:max(16px,env(safe-area-inset-right,0px));bottom:calc(16px + env(safe-area-inset-bottom,0px));width:46px;height:46px;border-radius:50%;background:var(--sky);color:#fff;display:grid;place-items:center;text-decoration:none;font-weight:800;font-size:20px;box-shadow:0 2px 8px rgb(0 0 0/.2)}}
</style></head><body>
<nav aria-label="Jump to a page">{''.join(chips)}</nav>
<main>{body}</main>
<script>{{for(const t of document.querySelectorAll("table")){{const h=[...t.querySelectorAll("th")].map(x=>x.textContent);for(const r of t.querySelectorAll("tbody tr"))[...r.cells].forEach((c,i)=>c.dataset.l=h[i]||"")}}}}</script>
<a id="top" href="#" aria-label="Back to top">↑</a>
</body></html>"""
(here / "talk-script.html").write_text(page)
print("wrote", here / "talk-script.html", len(page))
