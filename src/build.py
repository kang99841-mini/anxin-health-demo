from pathlib import Path
root = Path(__file__).resolve().parent
template = (root / "index-template.html").read_text()
for placeholder, name in (("/* CSS */","style.css"),("/* DATA */","sample-data.json"),("/* SCRIPT */","app.js")):
    template = template.replace(placeholder, (root/name).read_text(), 1)
assert all(marker not in template for marker in ("/* CSS */","/* DATA */","/* SCRIPT */"))
(root.parent/"index.html").write_text(template)
