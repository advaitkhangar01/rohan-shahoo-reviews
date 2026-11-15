import urllib.request

urls = [
    'http://localhost:3000/',
    'http://localhost:3000/css/styles.css',
    'http://localhost:3000/js/app.js',
    'http://localhost:3000/js/review-data.js',
    'http://localhost:3000/review-suggestions.json',
    'http://localhost:3000/assets/images/logo.png',
    'http://localhost:3000/assets/images/hero_bg.webp',
    'http://localhost:3000/assets/images/about_detail.webp',
    'http://localhost:3000/favicon.ico'
]

print("Testing HTTP endpoints:")
success = True
for url in urls:
    try:
        req = urllib.request.Request(url, headers={'User-Agent': 'TestClient'})
        with urllib.request.urlopen(req) as resp:
            content = resp.read()
            ct = resp.headers.get('Content-Type')
            print(f"[{resp.status} OK] {url} -> {len(content)} bytes ({ct})")
    except Exception as e:
        print(f"[FAIL] {url} -> {e}")
        success = False

if success:
    print("\nAll HTTP endpoints responded with 200 OK!")
else:
    print("\nSome endpoints failed!")
    exit(1)
