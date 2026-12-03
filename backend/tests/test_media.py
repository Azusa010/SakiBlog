"""上传图片接口测试:鉴权、类型嗅探、大小上限、路径安全与静态访问。"""

import base64
from pathlib import Path

import pytest

# 1x1 的最小 PNG(真实文件头,用于验证魔数嗅探)
PNG_BYTES = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
)
JPEG_BYTES = b"\xff\xd8\xff\xe0" + b"\x00" * 32
SVG_BYTES = b'<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'
HTML_BYTES = b"<html><body>not an image</body></html>"


def _upload(client, data: bytes, filename: str = "shot.png", content_type: str = "image/png"):
    return client.post(
        "/api/admin/media",
        files={"file": (filename, data, content_type)},
    )


# ---------- 鉴权 ----------


def test_upload_requires_login(client, admin_user):
    resp = _upload(client, PNG_BYTES)
    assert resp.status_code == 401


# ---------- 正常上传 ----------


def test_admin_upload_png_returns_url_and_writes_file(admin_client, admin_user):
    resp = _upload(admin_client, PNG_BYTES)
    assert resp.status_code == 201
    body = resp.json()
    assert body["content_type"] == "image/png"
    assert body["size"] == len(PNG_BYTES)
    assert body["url"].startswith("/media/")

    stored = Path(__file__).resolve().parent / "_media"
    files = list(stored.rglob("*.png"))
    assert len(files) == 1
    assert files[0].read_bytes() == PNG_BYTES


def test_uploaded_media_is_publicly_served_with_nosniff(admin_client, admin_user):
    url = _upload(admin_client, PNG_BYTES).json()["url"]
    resp = admin_client.get(url)
    assert resp.status_code == 200
    assert resp.content == PNG_BYTES
    assert resp.headers["X-Content-Type-Options"] == "nosniff"


def test_jpeg_is_accepted(admin_client, admin_user):
    resp = _upload(admin_client, JPEG_BYTES, filename="a.jpg", content_type="image/jpeg")
    assert resp.status_code == 201
    assert resp.json()["content_type"] == "image/jpeg"
    assert resp.json()["url"].endswith(".jpg")


# ---------- 类型与大小校验 ----------


def test_svg_is_rejected(admin_client, admin_user):
    resp = _upload(admin_client, SVG_BYTES, filename="x.svg", content_type="image/svg+xml")
    assert resp.status_code == 415
    assert "PNG" in resp.json()["detail"]


def test_html_body_with_image_content_type_is_rejected(admin_client, admin_user):
    """只认文件头:声明成 image/png 的 HTML 必须被拒。"""
    resp = _upload(admin_client, HTML_BYTES, filename="evil.png", content_type="image/png")
    assert resp.status_code == 415


def test_empty_upload_is_rejected(admin_client, admin_user):
    resp = _upload(admin_client, b"", filename="empty.png")
    assert resp.status_code == 400


def test_oversized_upload_is_rejected(admin_client, admin_user, monkeypatch):
    from app.config import get_settings

    monkeypatch.setattr(get_settings(), "max_upload_bytes", 16)
    resp = _upload(admin_client, PNG_BYTES)
    assert resp.status_code == 413


# ---------- 路径安全 ----------


def test_original_filename_is_not_reused(admin_client, admin_user):
    """文件名由服务端生成,原始文件名里的路径片段不能落盘。"""
    resp = _upload(admin_client, PNG_BYTES, filename="../../../../etc/passwd.png")
    assert resp.status_code == 201
    filename = resp.json()["filename"]
    assert "/" not in filename
    assert ".." not in filename
    assert filename.endswith(".png")


@pytest.fixture(autouse=True)
def _clean_media_dir():
    """每个用例前后清空上传目录,避免相互干扰。"""
    root = Path(__file__).resolve().parent / "_media"
    if root.exists():
        for item in root.rglob("*"):
            if item.is_file():
                item.unlink()
    yield
    if root.exists():
        for item in root.rglob("*"):
            if item.is_file():
                item.unlink()
