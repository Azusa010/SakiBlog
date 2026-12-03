"""
把「AI 重绘结果」里指定区域的像素，贴回原图。

用途：直通式图片编辑模型改局部时总会顺带改坏别的地方（背景、竹凳、字幕、整体锐度）。
本脚本只保留它改对了的那一小块，其余像素一律用原图，从根上消除附带损伤。

用法：
  python scripts/paste_strip.py --original 原图.jpg --edited 结果.png \
      --box 900,660,1080,1000 --feather 28 --out 输出.png

box 用原图坐标系 x1,y1,x2,y2；feather 是羽化半径（像素）。
"""
import argparse
from PIL import Image, ImageDraw, ImageFilter


def build_mask(size, box, feather, radius_ratio=0.18):
    """在 box 内生成一个四周羽化的圆角矩形蒙版。"""
    w, h = size
    mask = Image.new("L", (w, h), 0)
    draw = ImageDraw.Draw(mask)

    x1, y1, x2, y2 = box
    x1, y1, x2, y2 = max(0, x1), max(0, y1), min(w, x2), min(h, y2)
    radius = int(min(x2 - x1, y2 - y1) * radius_ratio)
    draw.rounded_rectangle([x1, y1, x2, y2], radius=radius, fill=255)

    # 羽化：先缩小内缩再用高斯模糊，避免边缘出现一圈硬过渡
    if feather > 0:
        mask = mask.filter(ImageFilter.GaussianBlur(feather))
    return mask


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--original", required=True)
    ap.add_argument("--edited", required=True)
    ap.add_argument("--box", required=True, help="x1,y1,x2,y2 原图坐标")
    ap.add_argument("--feather", type=int, default=24)
    ap.add_argument("--radius", type=float, default=0.18)
    ap.add_argument("--out", required=True)
    args = ap.parse_args()

    box = tuple(int(v) for v in args.box.split(","))
    assert len(box) == 4, "box 需要 4 个数字"

    orig = Image.open(args.original).convert("RGB")
    edited = Image.open(args.edited).convert("RGB")

    # 尺寸不一致时强制对齐到原图，保证像素级重合
    if edited.size != orig.size:
        print(f"[i] 结果图 {edited.size} -> 对齐到 {orig.size}")
        edited = edited.resize(orig.size, Image.LANCZOS)

    mask = build_mask(orig.size, box, args.feather, args.radius)
    result = Image.composite(edited, orig, mask)
    result.save(args.out)
    print(f"[ok] 已输出 {args.out}  区域={box}  羽化={args.feather}")


if __name__ == "__main__":
    main()
