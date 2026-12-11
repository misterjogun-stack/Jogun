"""바다 손맛 앱 아이콘 생성 — 노을 바다 위로 뛰어오르는 참돔.
사용: python3 tools/make_icons.py  (public/ 에 PNG 생성, cairocffi 필요)"""
import math, os, io
import cairocffi as cairo
from PIL import Image

OUT = os.path.join(os.path.dirname(__file__), '..', 'public')
S = 1024

def hexc(h, a=1.0):
    h = h.lstrip('#'); return (int(h[0:2], 16) / 255, int(h[2:4], 16) / 255, int(h[4:6], 16) / 255, a)

def grad(g, stops):
    for o, c in stops: g.add_color_stop_rgba(o, *hexc(*c) if isinstance(c, tuple) else hexc(c))
    return g

def fish(ctx):
    # 몸통 (머리 +x)
    ctx.save()
    body = lambda: (ctx.move_to(330, 18), ctx.curve_to(300, -95, 160, -168, 40, -168), ctx.curve_to(-90, -168, -190, -95, -262, -38),
                    ctx.line_to(-262, 34), ctx.curve_to(-180, 98, -60, 150, 60, 150), ctx.curve_to(190, 150, 300, 105, 330, 18), ctx.close_path())
    # 꼬리
    ctx.move_to(-250, -30); ctx.curve_to(-300, -70, -350, -130, -400, -175); ctx.curve_to(-380, -90, -360, -30, -332, 2)
    ctx.curve_to(-360, 40, -380, 100, -400, 175); ctx.curve_to(-350, 130, -300, 70, -250, 30); ctx.close_path()
    ctx.set_source(grad(cairo.LinearGradient(-400, -170, -260, 170), [(0, '#e0485f'), (1, '#ff9aa6')])); ctx.fill_preserve()
    ctx.set_source_rgba(*hexc('#8e1f33')); ctx.set_line_width(7); ctx.stroke()
    # 등지느러미 (가시)
    ctx.move_to(190, -138)
    xs = [150, 110, 70, 30, -10, -50, -90, -130, -170, -205]
    for i, x in enumerate(xs):
        top = -168 + (x - 40) ** 2 / 1100 - (62 if i % 2 == 0 else 40) * (1 - abs(x - 0) / 260)
        ctx.line_to(x + 14, top); ctx.line_to(x, -150 + (x - 40) ** 2 / 900 * .9)
    ctx.line_to(-225, -80); ctx.line_to(190, -140); ctx.close_path()
    ctx.set_source_rgba(*hexc('#d9475c')); ctx.fill_preserve(); ctx.set_source_rgba(*hexc('#8e1f33')); ctx.set_line_width(5); ctx.stroke()
    # 몸
    body()
    g = grad(cairo.LinearGradient(0, -170, 0, 150), [(0, '#c8304a'), (.38, '#ff7686'), (.72, '#ffc2c6'), (1, '#fff1ee')])
    ctx.set_source(g); ctx.fill_preserve()
    ctx.save(); ctx.clip()
    # 푸른 점
    import random; rnd = random.Random(7)
    for i in range(34):
        x = rnd.uniform(-210, 250); y = rnd.uniform(-150, 10)
        if (x / 330) ** 2 + ((y + 10) / 160) ** 2 > .85: continue
        ctx.arc(x, y, rnd.uniform(5, 9), 0, 2 * math.pi); ctx.set_source_rgba(*hexc('#4fd2ff', .95)); ctx.fill()
    # 광택
    ctx.set_source(grad(cairo.LinearGradient(0, -170, 0, -40), [(0, ('#ffffff', 0)), (1, ('#ffffff', .0))]))
    ctx.move_to(270, -60); ctx.curve_to(150, -140, -60, -150, -200, -70); ctx.set_source_rgba(1, 1, 1, .28); ctx.set_line_width(14); ctx.stroke()
    ctx.restore()
    body(); ctx.set_source_rgba(*hexc('#8e1f33')); ctx.set_line_width(8); ctx.stroke()
    # 아가미
    ctx.move_to(175, -105); ctx.curve_to(140, -40, 140, 40, 180, 110); ctx.set_source_rgba(*hexc('#a3283f', .8)); ctx.set_line_width(7); ctx.stroke()
    # 가슴지느러미
    ctx.move_to(120, 40); ctx.curve_to(60, 30, 10, 60, -20, 100); ctx.curve_to(40, 95, 90, 80, 120, 40); ctx.close_path()
    ctx.set_source_rgba(*hexc('#ff8f9c', .95)); ctx.fill_preserve(); ctx.set_source_rgba(*hexc('#a3283f')); ctx.set_line_width(4); ctx.stroke()
    # 입
    ctx.move_to(330, 18); ctx.curve_to(310, 30, 290, 36, 268, 34); ctx.set_source_rgba(*hexc('#7a1628')); ctx.set_line_width(7); ctx.stroke()
    # 눈
    ctx.arc(236, -40, 31, 0, 2 * math.pi); ctx.set_source_rgba(*hexc('#ffe7b0')); ctx.fill_preserve(); ctx.set_source_rgba(*hexc('#7a1628')); ctx.set_line_width(5); ctx.stroke()
    ctx.arc(242, -40, 19, 0, 2 * math.pi); ctx.set_source_rgba(*hexc('#141018')); ctx.fill()
    ctx.arc(248, -47, 6, 0, 2 * math.pi); ctx.set_source_rgba(1, 1, 1, .95); ctx.fill()
    ctx.restore()

def draw(size, fish_scale=1.0, maskable=False):
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, S, S); ctx = cairo.Context(surf)
    H = 640  # 수평선
    ctx.rectangle(0, 0, S, H)
    ctx.set_source(grad(cairo.LinearGradient(0, 0, 0, H), [(0, '#0c2445'), (.45, '#3b3c70'), (.8, '#c46a6a'), (1, '#ff9b5e')])); ctx.fill()
    # 해
    ctx.save(); ctx.rectangle(0, 0, S, H); ctx.clip()
    rg = cairo.RadialGradient(512, H, 20, 512, H, 330); rg.add_color_stop_rgba(0, *hexc('#ffe2a8', 1)); rg.add_color_stop_rgba(.42, *hexc('#ffb36b', .95)); rg.add_color_stop_rgba(.43, *hexc('#ff9a5a', .35)); rg.add_color_stop_rgba(1, *hexc('#ff9a5a', 0))
    ctx.arc(512, H, 330, 0, 2 * math.pi); ctx.set_source(rg); ctx.fill(); ctx.restore()
    # 바다
    ctx.rectangle(0, H, S, S - H); ctx.set_source(grad(cairo.LinearGradient(0, H, 0, S), [(0, '#245b78'), (.4, '#123f5a'), (1, '#061d30')])); ctx.fill()
    # 해 반사
    for i in range(16):
        y = H + 10 + i * 22; w = 200 - i * 9 + (i % 3) * 18
        ctx.save(); ctx.translate(512 + (i % 2) * 14 - 7, y); ctx.scale(w, 5 + i * .3); ctx.arc(0, 0, 1, 0, 2 * math.pi); ctx.restore()
        ctx.set_source_rgba(*hexc('#ffc27a', max(0, .75 - i * .045))); ctx.fill()
    # 물결
    ctx.set_line_width(5)
    for i, y in enumerate([700, 770, 850, 940]):
        ctx.move_to(-20, y)
        for x in range(-20, S + 60, 80): ctx.curve_to(x + 20, y - 12, x + 60, y - 12, x + 80, y)
        ctx.set_source_rgba(1, 1, 1, .1 - i * .015); ctx.stroke()
    # 낚싯줄
    fx, fy, rot, sc = 512, 470, -.46, .98 * fish_scale
    mx = fx + math.cos(rot) * 330 * sc - math.sin(rot) * 20 * sc; my = fy + math.sin(rot) * 330 * sc + math.cos(rot) * 20 * sc
    ctx.move_to(S + 10, -10 if not maskable else 90); ctx.curve_to(S - 80, 120, mx + 60, my - 120, mx, my)
    ctx.set_source_rgba(1, 1, 1, .9); ctx.set_line_width(5); ctx.stroke()
    # 물보라
    import random; rnd = random.Random(3)
    for i in range(26):
        a = rnd.uniform(math.pi * 1.05, math.pi * 1.95); r = rnd.uniform(40, 190)
        x = 330 + math.cos(a) * r * 1.3; y = H + 6 + math.sin(a) * r * .55
        ctx.arc(x, y, rnd.uniform(5, 14), 0, 2 * math.pi); ctx.set_source_rgba(1, 1, 1, rnd.uniform(.55, .9)); ctx.fill()
    ctx.save(); ctx.translate(330, H + 8); ctx.scale(150, 22); ctx.arc(0, 0, 1, 0, 2 * math.pi); ctx.restore(); ctx.set_source_rgba(1, 1, 1, .35); ctx.fill()
    # 참돔
    ctx.save(); ctx.translate(fx, fy); ctx.rotate(rot); ctx.scale(sc, sc); fish(ctx); ctx.restore()
    buf = io.BytesIO(); surf.write_to_png(buf)
    im = Image.open(io.BytesIO(buf.getvalue())).convert('RGB')
    return im.resize((size, size), Image.LANCZOS)

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    big = draw(1024)
    for n in (512, 192, 180, 32):
        name = {180: 'apple-touch-icon.png', 32: 'favicon-32.png'}.get(n, f'icon-{n}.png')
        big.resize((n, n), Image.LANCZOS).save(os.path.join(OUT, name))
    draw(512, fish_scale=.78, maskable=True).save(os.path.join(OUT, 'icon-maskable-512.png'))
    print('icons ->', os.path.abspath(OUT))
