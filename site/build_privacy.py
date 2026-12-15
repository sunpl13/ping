# docs/ping-mvp/privacy-policy.md 5절 본문을 공개용 HTML로 만든다.
# 사용: python3 -I site/build_privacy.py docs/ping-mvp/privacy-policy.md site/privacy/index.html
# 공개는 gh-pages 브랜치. [이메일]은 공개 전에 직접 채운다(레포에 적지 않음).
import re,sys,html
md=open(sys.argv[1]).read()
body=md.split("## 5. 본문",1)[1].split("```text\n",1)[1].split("\n```",1)[0]
lines=body.split("\n"); title=lines[0]; out=[]; inlist=False
def link(t):
    t=html.escape(t)
    return re.sub(r'(https?://[^\s)]+|(?<![\w.])(?:privacy\.kisa\.or\.kr|www\.kopico\.go\.kr|www\.spo\.go\.kr|ecrm\.police\.go\.kr))',lambda m:f'<a href="{m.group(0) if m.group(0).startswith("http") else "https://"+m.group(0)}">{m.group(0)}</a>',t)
for l in lines[1:]:
    s=l.strip()
    is_li=s.startswith("- ") or s.startswith("·")
    if inlist and not is_li: out.append("</ul>"); inlist=False
    if not s: continue
    if re.match(r'^\d+\. ',s): out.append(f"<h2>{html.escape(s)}</h2>")
    elif re.match(r'^\(\d\) ',s): out.append(f"<h3>{html.escape(s)}</h3>")
    elif is_li:
        if not inlist: out.append("<ul>"); inlist=True
        cls=' class="sub"' if s.startswith("·") else ""
        out.append(f"<li{cls}>{link(s.lstrip('-· ').strip())}</li>")
    elif s.startswith("공고일") or s.startswith("시행일"): out.append(f'<p class="date">{html.escape(s)}</p>')
    else: out.append(f"<p>{link(s)}</p>")
if inlist: out.append("</ul>")
page=f'''<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Ping 개인정보 처리방침</title>
<style>
:root{{--bg:#ffffff;--fg:#1b1e23;--muted:#5d646e;--line:#e3e6ea;--accent:#4d7a00}}
@media (prefers-color-scheme:dark){{:root{{--bg:#111418;--fg:#e9ecef;--muted:#9aa3ad;--line:#262b31;--accent:#C8F25A}}}}
*{{box-sizing:border-box}}body{{margin:0;background:var(--bg);color:var(--fg);font:16px/1.75 -apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Noto Sans KR",sans-serif;word-break:keep-all}}
main{{max-width:720px;margin:0 auto;padding:40px 16px 64px}}h1{{font-size:1.6rem;margin:0 0 24px}}
h2{{font-size:1.1rem;margin:36px 0 8px;padding-top:20px;border-top:1px solid var(--line)}}h3{{font-size:1rem;margin:20px 0 6px}}
p,li{{margin:6px 0}}ul{{padding-left:1.2em}}li.sub{{list-style:circle;margin-left:1em}}a{{color:var(--accent)}}.date{{color:var(--muted);margin:0}}h2+.date{{margin-top:0}}
</style></head><body><main><h1>{html.escape(title)}</h1>
{chr(10).join(out)}
</main></body></html>
'''
open(sys.argv[2],"w").write(page)
