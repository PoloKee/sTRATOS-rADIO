#!/usr/bin/env python3
"""Build cloudflare/worker.deploy.js from worker.js + dist/ + synthetic seed.
Run after `bun run build`. Requires python3 + Pillow + bun (seed extraction).
"""
import base64, gzip, io, json, pathlib, subprocess, tempfile
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
CF = ROOT / "cloudflare"
DIST = ROOT / "dist"

def b64u(b): return base64.urlsafe_b64encode(b).decode().rstrip("=")

def extract_seed():
    text = (ROOT / "src/db/seed.ts").read_text()
    text = text[text.index("const ASSETS"):]
    header = f'''
import {{ LEGAL_DOCUMENT_SEEDS }} from "{ROOT}/src/db/legalSeeds.ts";
import {{ DEFAULT_SITE_CMS_CONFIG }} from "{ROOT}/src/lib/siteCmsDefaults.ts";
const captured = {{}}; const counters = {{}};
function table(name){{ return {{__name:name}}; }}
const stations=table("stations"),artists=table("artists"),producers=table("producers"),tracks=table("tracks"),playlists=table("playlists"),awardsNominees=table("awardsNominees"),communityPosts=table("communityPosts"),legalDocuments=table("legalDocuments"),broadcastSchedules=table("broadcastSchedules"),royaltySplits=table("royaltySplits"),trackComments=table("trackComments"),frontpageUploads=table("frontpageUploads"),assistantKnowledge=table("assistantKnowledge"),siteSettings=table("siteSettings"),stationFieldRegistry=table("stationFieldRegistry"),stationTemplates=table("stationTemplates"),promotionalItems=table("promotionalItems");
const sql = (s,...v)=>({{sql:s}});
function chain(rows){{ const p=Promise.resolve(rows); return {{limit:()=>chain(rows),where:()=>chain(rows),orderBy:()=>chain(rows),then:p.then.bind(p),catch:p.catch.bind(p)}}; }}
const db = {{
  select(arg){{ return {{ from(t){{ const rows=captured[t.__name]||[]; return chain(arg&&arg.count!==undefined?[{{count:rows.length}}]:rows); }} }}; }},
  insert(t){{ return {{ values(v){{ const arr=Array.isArray(v)?v:[v]; const name=t.__name; captured[name]=captured[name]||[];
    const inserted=arr.map(r=>{{ counters[name]=(counters[name]||0)+1; const row={{id:counters[name],...r}}; captured[name].push(row); return row; }});
    const p=Promise.resolve(inserted);
    return {{ onConflictDoUpdate:()=>Promise.resolve(inserted), onConflictDoNothing:()=>Promise.resolve(inserted), returning:()=>Promise.resolve(inserted), then:p.then.bind(p), catch:p.catch.bind(p) }}; }} }}; }},
  async execute(){{ return []; }}
}};
'''
    footer = '\nawait ensureDatabaseSeeded();\nconsole.log(JSON.stringify(captured));\n'
    with tempfile.NamedTemporaryFile("w", suffix=".ts", delete=False) as f:
        f.write(header + text + footer); path = f.name
    out = subprocess.run(["bun", path], capture_output=True, text=True, check=True)
    seed = json.loads(out.stdout.strip().splitlines()[-1])
    for coll in ("frontpageUploads", "promotionalItems"):
        for r in seed.get(coll, []):
            r.pop("submittedByEmail", None); r.pop("createdByEmail", None)
    return seed

def build_assets():
    assets = {}
    def add(path, data, ctype, gz=False):
        if gz: data = gzip.compress(data, 9)
        assets[path] = {"data": b64u(data), "type": ctype, "gz": gz}
    index = (DIST / "index.html").read_bytes()
    add("/index.html", index, "text/html; charset=utf-8", True)
    add("/", index, "text/html; charset=utf-8", True)
    for f in sorted((DIST / "assets").iterdir()):
        ctype = "text/javascript; charset=utf-8" if f.suffix == ".js" else "text/css; charset=utf-8"
        add("/assets/" + f.name, f.read_bytes(), ctype, True)
    for f in sorted((ROOT / "src/assets/images").iterdir()):
        im = Image.open(f).convert("RGB")
        if im.width > 768: im = im.resize((768, int(im.height * 768 / im.width)), Image.LANCZOS)
        buf = io.BytesIO(); im.save(buf, "JPEG", quality=68, optimize=True)
        add("/src/assets/images/" + f.name, buf.getvalue(), "image/jpeg")
    return assets

worker = (CF / "worker.js").read_text()
worker = worker.replace("__SEED_GZ__", b64u(gzip.compress(json.dumps(extract_seed(), separators=(",", ":")).encode(), 9)))
worker = worker.replace("__ASSETS_GZ__", b64u(gzip.compress(json.dumps(build_assets(), separators=(",", ":")).encode(), 9)))
out = CF / "worker.deploy.js"
out.write_text(worker)
print("wrote", out, len(worker), "bytes; gzip", len(gzip.compress(worker.encode(), 9)))
