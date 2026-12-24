"""Desenha os esquemas dos documentos da Cazia. Entrada: JSON na entrada padrão; saída: <pasta>/<n>.png.

Cada unidade do desenho é uma polegada. O texto é medido e quebrado antes de desenhar, e a altura da
figura vem do conteúdo, então nada sai da caixa nem fica por cima de outra coisa.
"""
import json
import math
import os
import sys

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib import font_manager
from matplotlib.patches import FancyArrowPatch, FancyBboxPatch, Polygon
from matplotlib.textpath import TextPath

known = {f.name for f in font_manager.fontManager.ttflist}
FONT = next((f for f in ("Calibri", "Carlito", "Liberation Sans", "Arial", "Helvetica Neue", "DejaVu Sans") if f in known), "DejaVu Sans")
plt.rcParams["font.family"] = [FONT, "DejaVu Sans"]
plt.rcParams["text.parse_math"] = False
NAVY, INK, GRAY = "#1F3864", "#1E2A3A", "#6B7480"
COLORS = {
    "azul": ("#DCE8F7", "#2E5597"), "amarelo": ("#FDF0C8", "#BF9000"), "verde": ("#DDF0D5", "#4B8B3B"),
    "vermelho": ("#FADBDB", "#B83232"), "cinza": ("#ECEFF3", "#7B8794"), "roxo": ("#EADFF5", "#6B4A9B"),
}
ORDER = ["azul", "verde", "amarelo", "roxo", "vermelho", "cinza"]
W = 7.0
_cache = {}


def width(text, size, bold=False):
    key = (text, size, bold)
    if key not in _cache:
        prop = font_manager.FontProperties(family=[FONT, "DejaVu Sans"], weight="bold" if bold else "normal")
        _cache[key] = TextPath((0, 0), text or " ", size=size, prop=prop).get_extents().width / 72 if text.strip() else 0.05
    return _cache[key]


def wrap(text, room, size, bold=False):
    lines, line = [], ""
    for word in str(text).split():
        while width(word, size, bold) > room and len(word) > 3:  # palavra maior que a caixa: parte
            cut = len(word)
            while cut > 2 and width(word[:cut] + "-", size, bold) > room:
                cut -= 1
            if line:
                lines.append(line)
                line = ""
            lines.append(word[:cut] + "-")
            word = word[cut:]
        trial = f"{line} {word}".strip()
        if line and width(trial, size, bold) > room:
            lines.append(line)
            line = word
        else:
            line = trial
    return lines + [line] if line else lines or [""]


def step(size):
    return size * 1.24 / 72


class Card:
    """Caixa com rótulo em negrito e detalhe; a altura vem do texto."""

    def __init__(self, label, detail="", w=2.0, size=9.5, color="azul", solid=False, pad=0.1):
        self.w, self.size, self.solid, self.pad = w, size, solid, pad
        self.color = color or "azul"
        room = w - 2 * pad
        self.label = wrap(label, room, size, True) if label else []
        self.detail = wrap(detail, room, size - 1, False) if detail else []
        self.h = 2 * pad + len(self.label) * step(size) + len(self.detail) * step(size - 1) + (0.03 if detail and label else 0)

    def draw(self, ax, cx, cy, h=None):
        h = h or self.h
        fill, edge = COLORS[self.color]
        ax.add_patch(FancyBboxPatch((cx - self.w / 2, cy - h / 2), self.w, h, boxstyle="round,pad=0,rounding_size=0.06", fc=NAVY if self.solid else fill, ec=NAVY if self.solid else edge, lw=1.1, zorder=3))
        inner = self.h - 2 * self.pad
        y = cy + inner / 2
        for text, size, bold in [(t, self.size, True) for t in self.label] + [(t, self.size - 1, False) for t in self.detail]:
            ax.text(cx, y - step(size) / 2, text, ha="center", va="center", fontsize=size, fontweight="bold" if bold else "normal", color="white" if self.solid else INK, zorder=4)
            y -= step(size)


def canvas(h, w=W):
    fig = plt.figure(figsize=(w, h))
    ax = fig.add_axes([0, 0, 1, 1])
    ax.set_xlim(0, w)
    ax.set_ylim(0, h)
    ax.axis("off")
    return fig, ax


def arrow(ax, a, b, color=GRAY, rad=0.0, style="-|>", lw=1.3):
    ax.add_patch(FancyArrowPatch(a, b, arrowstyle=style, mutation_scale=11, color=color, lw=lw, shrinkA=0, shrinkB=0, connectionstyle=f"arc3,rad={rad}", zorder=2))


def tint(items):
    """Cor pedida ou, sem nenhuma, azul para todos."""
    return [i.get("color") or "azul" for i in items]


def with_children(item):
    extra = "; ".join(c["label"] + (f": {c['detail']}" if c["detail"] else "") for c in item["items"])
    return " ".join(x for x in (item["detail"], extra) if x)


def mapa(spec):
    items = spec["items"]
    center = Card(spec["center"] or spec["title"], w=1.75, size=10.5, solid=True)
    branch = lambda i, n: Card(i["label"], with_children(i), w=2.28, color=i.get("color") or ORDER[n % 5])
    left = [branch(i, n) for n, i in enumerate(items) if n % 2]
    right = [branch(i, n) for n, i in enumerate(items) if not n % 2]
    gap = 0.16
    tall = lambda cards: sum(c.h for c in cards) + gap * max(0, len(cards) - 1)
    h = max(tall(left), tall(right), center.h) + 0.2
    fig, ax = canvas(h)
    mid = (W / 2, h / 2)
    for cards, x, side in ((right, W - 0.08 - 1.14, 1), (left, 0.08 + 1.14, -1)):
        y = h / 2 + tall(cards) / 2
        for c in cards:
            cy = y - c.h / 2
            start, end = (mid[0] + side * 0.875, mid[1]), (x - side * 1.14, cy)
            bend = (start[0] + end[0]) / 2
            ax.plot([start[0], bend, bend, end[0]], [start[1], start[1], cy, cy], color=COLORS[c.color][1], lw=1.4, zorder=1, solid_joinstyle="round")
            c.draw(ax, x, cy)
            y -= c.h + gap
    center.draw(ax, *mid)
    return fig


def fluxograma(spec):
    items = spec["items"]
    short = all(len(i["label"] + i["detail"]) <= 34 and not i["items"] for i in items) and len(items) <= 5
    if short:  # poucos passos curtos: na horizontal
        gap = 0.3
        w = (W - 0.16 - gap * (len(items) - 1)) / len(items)
        cards = [Card(i["label"], i["detail"], w=w, color=c, size=9.5 if w > 1.25 else 8.5, pad=0.08) for i, c in zip(items, tint(items))]
        h = max(c.h for c in cards)
        fig, ax = canvas(h + 0.16)
        for n, c in enumerate(cards):
            x = 0.08 + w / 2 + n * (w + gap)
            c.draw(ax, x, h / 2 + 0.08, h)
            if n:
                arrow(ax, (x - w / 2 - gap + 0.03, h / 2 + 0.08), (x - w / 2 - 0.03, h / 2 + 0.08))
        return fig
    side = any(i["items"] for i in items)
    main = 3.5 if side else 5.0
    cards = [Card(i["label"], i["detail"], w=main, color=c) for i, c in zip(items, tint(items))]
    notes = [Card("", "; ".join(x["label"] + (f": {x['detail']}" if x["detail"] else "") for x in i["items"]), w=2.75, color="cinza") if i["items"] else None for i in items]
    rows = [max(c.h, n.h if n else 0) for c, n in zip(cards, notes)]
    gap = 0.24
    h = sum(rows) + gap * (len(rows) - 1) + 0.16
    fig, ax = canvas(h)
    x = 0.1 + main / 2 if side else W / 2
    y = h - 0.08
    for n, (c, note, r) in enumerate(zip(cards, notes, rows)):
        cy = y - r / 2
        if n:
            arrow(ax, (x, before), (x, cy + c.h / 2 + 0.02))
        c.draw(ax, x, cy)
        if note:
            nx = W - 0.1 - 1.375
            ax.plot([x + main / 2, nx - 1.375], [cy, cy], color=GRAY, lw=1, ls=(0, (3, 2)), zorder=1)
            note.draw(ax, nx, cy)
        before = cy - c.h / 2 - 0.02
        y -= r + gap
    return fig


def linha(spec):
    items = spec["items"]
    per = 5 if all(len(i["detail"]) < 70 for i in items) else 4
    if 5 < len(items) <= 8:
        per = math.ceil(len(items) / 2)
    rows = [items[i:i + per] for i in range(0, len(items), per)]
    built = []
    for row in rows:
        slot = (W - 0.2) / len(row)
        cards = [Card("", with_children(i), w=min(1.72, slot - 0.12), color=i.get("color") or "azul", size=9.2, pad=0.08) if with_children(i) else None for i in row]
        labels = [wrap(i["label"], slot - 0.1, 10, True) for i in row]
        built.append((row, slot, cards, labels, max(len(t) for t in labels) * step(10), max([c.h for c in cards if c] or [0])))
    h = sum(top + bottom + 0.5 for *_, top, bottom in built) + 0.05
    fig, ax = canvas(h)
    y = h
    for row, slot, cards, labels, top, bottom in built:
        axis = y - top - 0.2
        arrow(ax, (0.06, axis), (W - 0.06, axis), color=NAVY, lw=2.2)
        for n, (i, c, text) in enumerate(zip(row, cards, labels)):
            x = 0.1 + slot * (n + 0.5)
            edge = COLORS[i.get("color") or "azul"][1]
            ax.plot([x], [axis], "o", ms=9, color=edge, mec="white", mew=1.4, zorder=4)
            for k, t in enumerate(reversed(text)):
                ax.text(x, axis + 0.13 + (k + 0.5) * step(10), t, ha="center", va="center", fontsize=10, fontweight="bold", color=NAVY)
            if c:
                ax.plot([x, x], [axis, axis - 0.18], color=edge, lw=1, zorder=1)
                c.draw(ax, x, axis - 0.18 - c.h / 2)
        y -= top + bottom + 0.5
    return fig


def piramide(spec):
    items = spec["items"]
    n = len(items)
    base, each = 3.3, 0.52
    names = [wrap(i["label"], base * (k + 0.62) / n - 0.06 if k else 9, 9.4, True) for k, i in enumerate(items)]
    # O nome que não cabe na faixa vai para a caixa ao lado.
    fit = [all(width(t, 9.4, True) < base * (2 * k + 1) / n / 2 * 0.92 for t in names[k]) for k in range(n)]
    notes = [Card("" if ok else i["label"], with_children(i), w=3.2, color="cinza", size=9.6) if with_children(i) or not ok else None for i, ok in zip(items, fit)]
    each = max([each] + [c.h + 0.07 for c in notes if c] + [len(t) * step(9.4) + 0.14 for t, ok in zip(names, fit) if ok])
    h = each * n + 0.16
    fig, ax = canvas(h)
    cx = 0.1 + base / 2
    ramp = ["vermelho", "amarelo", "verde", "azul", "roxo", "cinza"]
    for k, item in enumerate(items):
        top, low = h - 0.08 - k * each, h - 0.08 - (k + 1) * each
        a, b = base * k / n / 2, base * (k + 1) / n / 2
        color = item.get("color") or ramp[k % len(ramp)]
        ax.add_patch(Polygon([(cx - a, top), (cx + a, top), (cx + b, low), (cx - b, low)], closed=True, fc=COLORS[color][0], ec="white", lw=2, zorder=2))
        lines = names[k]
        cy = (top + low) / 2 - (each * 0.12 if k == 0 else 0)
        if fit[k]:
            for j, t in enumerate(lines):
                ax.text(cx, cy + (len(lines) / 2 - j - 0.5) * step(9.4), t, ha="center", va="center", fontsize=9.4, fontweight="bold", color=INK, zorder=4)
        note = notes[k]
        if note:
            nx = W - 0.08 - 1.6
            ax.plot([cx + (a + b) / 2, nx - 1.6], [(top + low) / 2] * 2, color=GRAY, lw=0.9, ls=(0, (3, 2)), zorder=1)
            note.draw(ax, nx, (top + low) / 2)
    return fig


def camadas(spec):
    items = spec["items"]
    n = len(items)
    inset = min(0.34, 2.4 / max(n, 1))
    heads = [wrap(f"{i['label']}{': ' + with_children(i) if with_children(i) else ''}", W - 0.3 - 2 * inset * k, 9.2, True) for k, i in enumerate(items)]
    bands = [len(t) * step(9.2) + 0.14 for t in heads]
    h = sum(bands) + (n - 1) * 0.12 + 0.2
    fig, ax = canvas(h)
    top = h - 0.05
    for k, (item, text, band) in enumerate(zip(items, heads, bands)):
        x = 0.05 + k * inset
        color = item.get("color") or ORDER[k % len(ORDER)]
        low = 0.05 + k * 0.12
        ax.add_patch(FancyBboxPatch((x, low), W - 2 * x, top - low, boxstyle="round,pad=0,rounding_size=0.08", fc=COLORS[color][0], ec=COLORS[color][1], lw=1.3, zorder=2 + k))
        for j, t in enumerate(text):
            ax.text(W / 2, top - 0.07 - (j + 0.5) * step(9.2), t, ha="center", va="center", fontsize=9.2, fontweight="bold", color=INK, zorder=20 + k)
        top -= band
    return fig


def ciclo(spec):
    items = spec["items"]
    n = len(items)
    cards = [Card(i["label"], with_children(i), w=1.95, color=i.get("color") or ORDER[k % len(ORDER)]) for k, i in enumerate(items)]
    tall = max(c.h for c in cards)
    ry = max(1.0, tall * 0.62 + 0.32) if n <= 4 else max(1.35, tall * n / 4.6)
    h = 2 * ry + tall + 0.2
    rx = W / 2 - 1.06
    fig, ax = canvas(h)
    cx, cy = W / 2, h / 2
    pos = [(cx + rx * math.sin(2 * math.pi * k / n), cy + ry * math.cos(2 * math.pi * k / n)) for k in range(n)]

    def edge(card, p, q):
        dx, dy = q[0] - p[0], q[1] - p[1]
        t = min((card.w / 2 + 0.05) / abs(dx) if dx else 9, (card.h / 2 + 0.05) / abs(dy) if dy else 9)
        return p[0] + dx * t, p[1] + dy * t
    for k in range(n):
        a, b = pos[k], pos[(k + 1) % n]
        if n > 1:
            arrow(ax, edge(cards[k], a, b), edge(cards[(k + 1) % n], b, a), color=NAVY, rad=-0.12, lw=1.8)
    for c, p in zip(cards, pos):
        c.draw(ax, *p)
    if spec["center"] and n > 2:
        for j, t in enumerate(lines := wrap(spec["center"], 1.9, 11, True)):
            ax.text(cx, cy + (len(lines) / 2 - j - 0.5) * step(11), t, ha="center", va="center", fontsize=11, fontweight="bold", color=NAVY, zorder=5)
    return fig


def organograma(spec):
    roots = spec["items"]
    if len(roots) > 1:
        roots = [{"label": spec["center"] or spec["title"], "detail": "", "color": "", "items": roots}]
    root = roots[0]
    kids = root["items"] or [{"label": " ", "detail": "", "color": "", "items": []}]
    top = Card(root["label"], root["detail"], w=3.4, solid=True, size=10.5)
    per = len(kids) if len(kids) <= 4 else 4 if len(kids) > 6 else 3
    rows = [kids[i:i + per] for i in range(0, len(kids), per)]
    made = []
    for row in rows:
        slot = (W - 0.1) / len(row)
        cw = min(2.1, slot - 0.14)
        heads = [Card(k["label"], k["detail"], w=cw, color=k.get("color") or "azul", size=9.2, pad=0.08) for k in row]
        subs = [[Card(x["label"], with_children(x), w=cw - 0.2, color="cinza", size=8.6, pad=0.07) for x in k["items"]] for k in row]
        head = max(c.h for c in heads)
        made.append((slot, cw, heads, subs, head, head + max(sum(s.h + 0.09 for s in col) for col in subs)))
    h = top.h + sum(m[-1] + 0.36 for m in made) + 0.12
    fig, ax = canvas(h)
    top.draw(ax, W / 2, h - 0.05 - top.h / 2)
    y = h - 0.05 - top.h
    for r, (slot, cw, heads, subs, head, total) in enumerate(made):
        bus, xs = y - 0.18, [0.05 + slot * (n + 0.5) for n in range(len(heads))]
        ax.plot([min(xs + [W / 2]), max(xs + [W / 2])], [bus, bus], color=GRAY, lw=1.2, zorder=1)
        if r == 0:
            ax.plot([W / 2, W / 2], [y, bus], color=GRAY, lw=1.2, zorder=1)
        for x, c, col in zip(xs, heads, subs):
            ax.plot([x, x], [bus, bus - 0.18], color=GRAY, lw=1.2, zorder=1)
            c.draw(ax, x, bus - 0.18 - head / 2, head)
            yy = bus - 0.18 - head
            for s in col:
                yy -= 0.09
                s.draw(ax, x + 0.08, yy - s.h / 2)
                ax.plot([x - cw / 2 + 0.04, x - cw / 2 + 0.04, x + 0.08 - s.w / 2], [bus - 0.18 - head, yy - s.h / 2, yy - s.h / 2], color=GRAY, lw=0.9, zorder=1)
                yy -= s.h
        y = bus - 0.18 - total
    return fig


def ishikawa(spec):
    items = spec["items"]
    head = Card(spec["center"] or spec["title"], w=1.35, solid=True, size=9.8)
    cols = math.ceil(len(items) / 2)
    slot = (W - 1.6) / cols
    causes = [[t for c in (i["items"] or ([{"label": i["detail"], "detail": ""}] if i["detail"] else [])) for t in wrap("• " + c["label"] + (f": {c['detail']}" if c["detail"] else ""), slot - 0.42, 8.4)] for i in items]
    arm = max(len(c) for c in causes) * step(8.4) + 0.28
    names = [Card(i["label"], w=min(1.5, slot - 0.15), size=9, color=i.get("color") or "azul", pad=0.07) for i in items]
    tall = max(c.h for c in names)
    h = 2 * (arm + tall) + 0.2
    fig, ax = canvas(max(h, head.h + 0.2))
    mid = max(h, head.h + 0.2) / 2
    arrow(ax, (0.1, mid), (W - 1.42, mid), color=NAVY, lw=2.6)
    head.draw(ax, W - 0.72, mid)
    for k, (item, lines, name) in enumerate(zip(items, causes, names)):
        up = 1 if k % 2 == 0 else -1
        x = 0.1 + slot * (k // 2 + 0.5) - 0.1
        end = 0.1 + slot * (k // 2 + 1)
        ax.plot([x - 0.1, end], [mid + up * arm, mid], color=COLORS[name.color][1], lw=1.6, zorder=1)
        name.draw(ax, max(x - 0.1, name.w / 2 + 0.03), mid + up * (arm + tall / 2))
        for j, t in enumerate(lines):
            y = mid + up * arm - up * 0.12 - (j + 0.5) * step(8.4) if up > 0 else mid - 0.16 - (j + 0.5) * step(8.4)
            share = 1 - abs(y - mid) / arm
            ax.text(x - 0.1 + (end - x + 0.1) * share - 0.16, y, t, ha="right", va="center", fontsize=8.4, color=INK, zorder=3, bbox={"fc": "white", "ec": "none", "pad": 0.6})
    return fig


def matriz(spec):
    cols = spec["cols"]
    data = [(i["label"], [x.strip() for x in i["detail"].split("|")]) for i in spec["items"]]
    risk = not data
    if risk:
        data = [(r, [""] * len(cols)) for r in spec["rows"]]
    left, size = 1.35, 9
    cw = (W - left - 0.4) / max(1, len(cols))
    texts = [[wrap(c, cw - 0.14, size) if c else [] for c in (row + [""] * len(cols))[:len(cols)]] for _, row in data]
    heads = [wrap(c, cw - 0.1, size, True) for c in cols]
    sides = [wrap(r, left - 0.12, size, True) for r, _ in data]
    rh = [max([0.42, len(s) * step(size) + 0.14] + [len(t) * step(size) + 0.14 for t in line]) for s, line in zip(sides, texts)]
    hh = max(len(t) for t in heads) * step(size) + 0.14
    foot = 0.26 if spec["colTitle"] else 0
    h = hh + sum(rh) + foot + 0.12
    fig, ax = canvas(h)
    x0, y = 0.36 + left, h - 0.05
    for n, t in enumerate(heads):
        ax.add_patch(plt.Rectangle((x0 + n * cw, y - hh), cw, hh, fc=NAVY, ec="white", lw=1.2))
        for j, line in enumerate(t):
            ax.text(x0 + (n + 0.5) * cw, y - hh / 2 + (len(t) / 2 - j - 0.5) * step(size), line, ha="center", va="center", fontsize=size, fontweight="bold", color="white")
    y -= hh
    scale = [("#CDE8C4", "Baixo"), ("#FBEFB5", "Moderado"), ("#F8CF9E", "Alto"), ("#EFA3A0", "Crítico")]
    rows, total = len(data), len(cols)
    for r, (side, line, height) in enumerate(zip(sides, texts, rh)):
        ax.add_patch(plt.Rectangle((0.36, y - height), left, height, fc="#E3EAF4", ec="white", lw=1.2))
        for j, t in enumerate(side):
            ax.text(0.36 + left / 2, y - height / 2 + (len(side) / 2 - j - 0.5) * step(size), t, ha="center", va="center", fontsize=size, fontweight="bold", color=INK)
        for n in range(total):
            fill, words = ("#F5F8FC" if r % 2 else "#FFFFFF"), line[n]
            if risk:  # primeira linha = maior probabilidade; colunas da menor para a maior consequência
                score = (rows - r) / rows * (n + 1) / total
                fill, name = scale[0 if score <= 0.17 else 1 if score <= 0.37 else 2 if score <= 0.6 else 3]
                words = [name]
            ax.add_patch(plt.Rectangle((x0 + n * cw, y - height), cw, height, fc=fill, ec="white" if risk else "#BFC8D6", lw=1.2 if risk else 0.7))
            for j, t in enumerate(words):
                ax.text(x0 + (n + 0.5) * cw, y - height / 2 + (len(words) / 2 - j - 0.5) * step(size), t, ha="center", va="center", fontsize=size, color=INK)
        y -= height
    if spec["rowTitle"]:
        ax.text(0.17, y + sum(rh) / 2, spec["rowTitle"], rotation=90, ha="center", va="center", fontsize=9.5, fontweight="bold", color=NAVY)
    if spec["colTitle"]:
        ax.text(x0 + total * cw / 2, y - foot / 2 - 0.02, spec["colTitle"], ha="center", va="center", fontsize=9.5, fontweight="bold", color=NAVY)
    return fig


def barras(spec):
    rows = []
    for i in spec["items"]:
        digits = "".join(ch for ch in i["detail"].split(" ")[0] if ch.isdigit() or ch in ",.-")
        digits = digits.replace(".", "").replace(",", ".") if "," in digits else digits
        try:
            rows.append((wrap(i["label"], 2.1, 9.2, True), float(digits), i["detail"], i.get("color") or "azul"))
        except ValueError:
            raise ValueError(f"barras: “{i['label']}” precisa de um número depois dos dois-pontos")
    top = max(v for _, v, _, _ in rows) or 1
    each = [max(0.34, len(t) * step(9.2) + 0.1) for t, *_ in rows]
    h = sum(each) + 0.12
    fig, ax = canvas(h)
    y = h - 0.06
    for (text, value, shown, color), height in zip(rows, each):
        cy = y - height / 2
        for j, t in enumerate(text):
            ax.text(2.25, cy + (len(text) / 2 - j - 0.5) * step(9.2), t, ha="right", va="center", fontsize=9.2, fontweight="bold", color=INK)
        ax.add_patch(plt.Rectangle((2.35, cy - 0.11), max(0.02, 3.1 * value / top), 0.22, fc=COLORS[color][1], ec="none"))
        ax.text(2.43 + 3.1 * max(0, value) / top, cy, shown, ha="left", va="center", fontsize=9, color=INK)
        y -= height
    return fig


def main():
    out = sys.argv[1]
    for n, spec in enumerate(json.load(sys.stdin)):
        fig = globals()[spec["type"]](spec)
        if spec.get("note"):
            fig.text(0.5, -0.02, spec["note"], ha="center", va="top", fontsize=8.5, color=GRAY, style="italic", wrap=True)
        fig.savefig(os.path.join(out, f"{n}.png"), dpi=200, facecolor="white", bbox_inches="tight", pad_inches=0.05)
        plt.close(fig)


main()
