import re, sys, os
d = sys.argv[1]; out = sys.argv[2]
html = open(os.path.join(d, 'index.html'), encoding='utf-8').read()
def js(m):
    src = open(os.path.join(d, m.group(1).lstrip('./')), encoding='utf-8').read()
    assert '</script' not in src.lower(), 'script close tag inside bundle'
    return '<script type="module">' + src + '</script>'
def css(m):
    return '<style>' + open(os.path.join(d, m.group(1).lstrip('./')), encoding='utf-8').read() + '</style>'
html = re.sub(r'<script type="module" crossorigin src="([^"]+)"></script>', '', html)
scripts = re.findall(r'src="(\./assets/[^"]+\.js)"', open(os.path.join(d, 'index.html'), encoding='utf-8').read())
html = re.sub(r'<link rel="stylesheet" crossorigin href="([^"]+\.css)">', css, html)
body_js = ''.join('<script type="module">' + open(os.path.join(d, s.lstrip('./')), encoding='utf-8').read() + '</script>' for s in scripts)
html = html.replace('</body>', body_js + '\n</body>')
open(out, 'w', encoding='utf-8').write(html)
print(len(html.encode()), 'bytes')
