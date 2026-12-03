"""上传图片的落盘与校验。

安全基线:
- 只认文件头魔数,不看客户端声明的 MIME——改扩展名、改 Content-Type 都无效。
- 拒绝 SVG(可内联脚本,与站点同源时等同于 XSS)。
- 文件名由服务端随机生成,不透传原始文件名,杜绝路径穿越与覆盖。
- 落在 MEDIA_ROOT 下按月份分目录,便于清理与备份。
"""

from __future__ import annotations

import secrets
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path

from app.config import get_settings


class MediaRejected(Exception):
    """上传被拒绝;status 与 detail 直接透传给前端。"""

    def __init__(self, status: int, detail: str) -> None:
        super().__init__(detail)
        self.status = status
        self.detail = detail


# 魔数 -> (MIME, 扩展名)
_ALLOWED: dict[str, tuple[str, str]] = {
    "image/png": (".png",),
    "image/jpeg": (".jpg",),
    "image/gif": (".gif",),
    "image/webp": (".webp",),
}

# 文件头特征;WebP 是 "RIFF" + 4 字节长度 + "WEBP",单独判断
_MAGIC: tuple[tuple[bytes, str], ...] = (
    (b"\x89PNG\r\n\x1a\n", "image/png"),
    (b"\xff\xd8\xff", "image/jpeg"),
    (b"GIF87a", "image/gif"),
    (b"GIF89a", "image/gif"),
)


@dataclass(frozen=True)
class StoredMedia:
    filename: str
    url: str
    size: int
    content_type: str


def sniff_content_type(data: bytes) -> str | None:
    """按文件头判断真实类型;无法识别返回 None。"""
    for magic, content_type in _MAGIC:
        if data.startswith(magic):
            return content_type
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return None


def media_root() -> Path:
    return Path(get_settings().media_root).expanduser()


def ensure_media_root() -> Path:
    root = media_root()
    root.mkdir(parents=True, exist_ok=True)
    return root


def store_image(data: bytes) -> StoredMedia:
    """校验并落盘一张图片;失败抛 MediaRejected。"""
    settings = get_settings()
    limit = settings.max_upload_bytes

    if not data:
        raise MediaRejected(400, "图片内容为空")
    if len(data) > limit:
        raise MediaRejected(413, f"图片超过 {limit // (1024 * 1024)}MB 上限")

    sniffed = sniff_content_type(data)
    if sniffed is None or sniffed not in _ALLOWED:
        raise MediaRejected(415, "只支持 PNG / JPEG / GIF / WebP 图片")

    extension = _ALLOWED[sniffed][0]
    folder = ensure_media_root() / datetime.now(timezone.utc).strftime("%Y%m")
    folder.mkdir(parents=True, exist_ok=True)

    filename = f"{secrets.token_hex(12)}{extension}"
    (folder / filename).write_bytes(data)

    return StoredMedia(
        filename=filename,
        url=f"{settings.media_url_prefix}/{folder.name}/{filename}",
        size=len(data),
        content_type=sniffed,
    )
