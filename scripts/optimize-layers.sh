#!/usr/bin/env bash
# 首页视差图层出图:把 3840 原档重编码,并生成 1280 / 1920 响应式档。
#
# 用法: bash scripts/optimize-layers.sh <原始图层目录>
#   原始目录里的文件须命名为 *-3840.webp(3840x2160),结果写回 public/layers/。
#   scene 层视为不透明,其余层保留 alpha。重跑时请始终指向原始目录,
#   否则已压缩的图会被二次压一遍。
set -euo pipefail
cd "$(dirname "$0")/.."

SRC="${1:?用法: bash scripts/optimize-layers.sh <原始图层目录>}"
OUT="public/layers"
SCENE_Q=80   # 不透明场景层
ALPHA_Q=82   # 前景 / 擦除层,边缘要干净
mkdir -p "$OUT"

SRC_DIR="$(cd "$SRC" && pwd -P)"
OUT_DIR="$(cd "$OUT" && pwd -P)"
if [[ "$SRC_DIR" == "$OUT_DIR" ]]; then
  echo "error: 原始图层目录不能是输出目录,避免覆盖 3840 原档" >&2
  exit 1
fi

encode() {
  local src="$1" dst="$2" size="$3" q="$4" alpha="$5"
  local pix=yuv420p
  [[ "$alpha" == "1" ]] && pix=yuva420p
  if [[ -n "$size" ]]; then
    ffmpeg -y -v error -i "$src" -vf "scale=${size}" \
      -c:v libwebp -quality "$q" -compression_level 6 -pix_fmt "$pix" "$dst"
  else
    ffmpeg -y -v error -i "$src" \
      -c:v libwebp -quality "$q" -compression_level 6 -pix_fmt "$pix" "$dst"
  fi
}

for src in "$SRC"/*-3840.webp; do
  name="$(basename "${src%-3840.webp}")"
  q=$ALPHA_Q
  alpha=1
  case "$name" in
    *-scene|*-scene-*) q=$SCENE_Q; alpha=0 ;;
  esac
  echo "== $name (q=$q alpha=$alpha)"
  encode "$src" "$OUT/${name}-3840.webp" ""          "$q" "$alpha"
  encode "$src" "$OUT/${name}-1920.webp" 1920:1080   "$q" "$alpha"
  encode "$src" "$OUT/${name}-1280.webp" 1280:720    "$q" "$alpha"
done
echo "done"
