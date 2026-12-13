"""Pack a single-threaded Godot 4.8 Web export for offline desktop play."""
import argparse
from base64 import b64encode
from pathlib import Path
import gzip
import json

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("export", type=Path)
parser.add_argument("output", type=Path)
args = parser.parse_args()
html = (args.export / "index.html").read_text(encoding="utf-8")
engine = (args.export / "index.js").read_text(encoding="utf-8")
marker = '<script src="index.js"></script>'
if marker not in html or "</script" in engine.lower():
    raise ValueError("Unexpected Godot HTML template")

# AudioWorklet.addModule needs a URL. Embed both worklets in the loader.
for suffix in (".audio.worklet.js", ".audio.position.worklet.js"):
    data = b64encode((args.export / ("index" + suffix)).read_bytes()).decode()
    source = "`" + "${loadPath}" + suffix + "`"
    if source not in engine:
        raise ValueError("Check worklet URLs in the installed engine")
    engine = engine.replace(source, '"data:text/javascript;base64,' + data + '"')

assets = {}
for name in ("index.wasm", "index.pck"):
    payload = (args.export / name).read_bytes()
    assets[name] = b64encode(gzip.compress(payload, compresslevel=6, mtime=0)).decode()

# The fetch adapter is local to this loader, never installed on window.
loader = """
<script>
(function (embedded) {
    async function fetch(name) {
        if (!Object.hasOwn(embedded, name)) throw new Error('Missing file ' + name);
        const bytes = Uint8Array.fromBase64 ? Uint8Array.fromBase64(embedded[name]) : Uint8Array.from(atob(embedded[name]), c => c.charCodeAt(0));
        const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
        const type = name.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream';
        return new Response(stream, {headers: {'Content-Type': type}});
    }
""" + engine + "\n})(" + json.dumps(assets) + ");\n</script>"
args.output.parent.mkdir(exist_ok=True, parents=True)
args.output.write_text(html.replace(marker, loader), encoding="utf-8")
