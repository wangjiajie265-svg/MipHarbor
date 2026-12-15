from pathlib import Path
import argparse
import json
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument("path", type=Path, nargs="?", default=Path("dist/MipHarbor.html"))
parser.add_argument("--channel")
parser.add_argument("--screens", type=Path)
args = parser.parse_args()
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel=args.channel)
    page = browser.new_page(offline=True, viewport={"width": 1400, "height": 950})
    page.set_default_timeout(7000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("request", lambda req: errors.append(req.url) if req.url.startswith("http") else None)
    page.goto(args.path.resolve().as_uri())
    loc = page.locator
    for width in (1400, 1024, 820, 320, 390):
        page.set_viewport_size({"width":width, "height":844})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), width
        if args.screens and width in (1400,390):
            args.screens.mkdir(exist_ok=True, parents=True)
            img = "preview.png" if width == 1400 else "mobile.png"
            page.screenshot(path=args.screens / img, full_page=True)
    import base64
    import zipfile
    assert loc("#n").inner_text() == "4"
    assert loc("#pairs").inner_text() == "16"
    with page.expect_download() as result:
        loc("#save").click()
    with zipfile.ZipFile(result.value.path()) as z:
        assert z.testzip() is None
        assert set(z.namelist()) == {"manifest.json","load.mjs","layers.rgba","README.txt"}
        m = json.loads(z.read("manifest.json"))
        assert len(z.read("layers.rgba")) == m["bytes"] == sum(q["size"] for q in m["levels"])
        assert m["layers"] == m["lower"] == 4
        assert m["clique"] == [2,3,6,7]
        assert z.read("load.mjs").startswith(b"export function uploadMipHarbor")
    loc("#neighbors button").first.click()
    assert loc("#frame").input_value() == "3"
    loc("#layers button").nth(3).click()
    assert loc("#where").inner_text() == "#02"
    loc("#lod").fill("2")
    assert loc("#n").inner_text() == "1"
    loc("#lod").fill("6")
    assert loc("#n").inner_text() == "9"
    loc("#reset").click()
    png = base64.b64decode(page.evaluate('document.querySelector("#atlas").toDataURL().split(",")[1]'))
    def upload(frames):
        loc("#files").set_input_files([
            {"name":"map.png","mimeType":"image/png","buffer":png},
            {"name":"test.json","mimeType":"application/json","buffer":json.dumps({"frames":frames}).encode()}])
    rect = {"frame":{"x":1,"y":1,"w":10,"h":20}}
    upload([rect,rect])
    page.wait_for_function('document.querySelector("#notice").textContent.includes("重叠")')
    assert loc("#source").inner_text() == "Island Stamps.png"
    key = "<script>never</script>"
    upload({key:rect})
    page.wait_for_function('document.querySelector("#source").textContent==="map.png"')
    assert loc("#frame option").text_content() == key
    assert loc("#n").inner_text() == "1"
    with page.expect_download() as result:
        loc("#manifest").click()
    m = json.loads(result.value.path().read_text(encoding="utf8"))
    assert m["frames"][0]["name"] == key
    assert m["frames"][0]["uv"] == [1/256,1/256,11/256,21/256]
    assert not errors, errors
    browser.close()
    print("PASS offline desktop, mobile, interactions and exports")
