"""Optional end-to-end readback using the app's own downloaded sample archive."""
import argparse
import base64
import json
import zipfile
from pathlib import Path
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument("path", type=Path, nargs="?", default=Path("dist/MipHarbor.html"))
parser.add_argument("--channel")
parser.add_argument("--save", type=Path)
args = parser.parse_args()
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel=args.channel, args=["--enable-gpu", "--force_high_performance_gpu"])
    page = browser.new_page(offline=True)
    page.goto(args.path.resolve().as_uri())
    page.add_script_tag(path=str(Path(__file__).with_name("gpu.js")))
    with page.expect_download() as result:
        page.locator("#save").click()
    archive = result.value
    if args.save:
        archive.save_as(args.save)
    with zipfile.ZipFile(archive.path()) as z:
        assert z.testzip() is None
        manifest = json.loads(z.read("manifest.json"))
        encoded = base64.b64encode(z.read("layers.rgba")).decode()
        src = z.read("load.mjs").decode()
    summary = page.evaluate("""async ([src,meta,encoded])=>{
        const mod=await import(URL.createObjectURL(new Blob([src],{type:"text/javascript"})))
        const raw=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))
        return checkArray(mod.uploadMipHarbor,meta,raw.buffer)
    }""", [src,manifest,encoded])
    print(json.dumps(summary, indent=2))
    assert summary["rawDiff"] > 0
    assert summary["layerDiff"] == 0
    browser.close()
