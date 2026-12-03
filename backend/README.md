# backend

FastAPI + SQLAlchemy 2 + MySQL 8.4 的后端服务,用 [uv](https://docs.astral.sh/uv/) 管理依赖。

## 管理端

创建或重置管理员账户(密码至少 8 位):

```bash
uv run python -m app.create_admin <用户名>
```

- 管理端 API 全部在 `/api/admin/*`,由签名会话 Cookie(`SECRET_KEY`)保护。
- 登录连续失败 5 次会触发 15 分钟的限制(NFR-SEC-009)。

## 首次配置

1. 创建数据库和专用用户(在 MySQL 中执行;密码请自行替换):

   ```sql
   CREATE DATABASE sakiblog CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
   CREATE DATABASE sakiblog_test CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
   CREATE USER 'sakiblog'@'localhost' IDENTIFIED BY 'sakiblog';
   GRANT ALL PRIVILEGES ON sakiblog.* TO 'sakiblog'@'localhost';
   GRANT ALL PRIVILEGES ON sakiblog_test.* TO 'sakiblog'@'localhost';
   FLUSH PRIVILEGES;
   ```

2. 复制 `.env.example` 为 `.env`,按需修改连接串。
3. `uv sync` 安装依赖。

## 图片上传(MEDIA_ROOT)

管理端正文支持直接粘贴 / 拖拽图片:图片经 `POST /api/admin/media` 上传后落盘,
返回的地址可直接插入 Markdown(`![alt](/media/202601/xxxx.png)`)。

- 落盘目录由 `MEDIA_ROOT` 决定(默认 `backend/media`,相对进程工作目录);
  按月份分目录,文件名由服务端随机生成,不透传原始文件名。
- 只接受 PNG / JPEG / GIF / WebP,按**文件头魔数**判定,改扩展名无效;SVG 一律拒绝。
- 单张大小上限 `MAX_UPLOAD_BYTES`(默认 5MB),超限返回 413。
- 静态访问前缀 `MEDIA_URL_PREFIX`(默认 `/media`),响应带 `X-Content-Type-Options: nosniff`。
- 上传接口需要管理员会话(NFR-SEC-006),与其它管理端接口一致。

生产环境(容器 + 自有服务器)请把 `MEDIA_ROOT` 指向**持久化磁盘**,并让 Nginx 直连该目录,
避免图片流量穿过应用进程:

```ini
# backend/.env
MEDIA_ROOT=/var/lib/sakiblog/media
MAX_UPLOAD_BYTES=5242880
```

```nginx
server {
    server_name sakiblog.example.com;

    location /media/ {
        alias /var/lib/sakiblog/media/;
        expires 30d;
        add_header X-Content-Type-Options nosniff;
    }

    location / {
        proxy_pass http://127.0.0.1:8000;
    }
}
```

> 注意:`MEDIA_ROOT` 指向容器内临时路径时,重新部署会丢图。Docker 部署需挂载持久卷,
> 例如 `-v /var/lib/sakiblog/media:/app/media`。

## 常用命令

```bash
uv run uvicorn app.main:app --reload   # 启动开发服务(http://127.0.0.1:8000/docs 看接口文档)
uv run pytest                          # 运行测试(自动使用 sakiblog_test 库)
uv run ruff check .                    # 静态检查
```

## 重置数据库

表结构由 `AUTO_CREATE_TABLES`(`Base.metadata.create_all`)启动时自动创建。需要完全重来时:

```sql
DROP DATABASE sakiblog;
CREATE DATABASE sakiblog CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
```

重启服务即可重新建表。正式迁移工具(Alembic)按 SRS §2.6 留待后续引入。

## 数据备份与恢复(NFR-DATA-003)

备份(Windows 路径按实际安装位置调整;`-p` 后回车输入 root 密码):

```bash
"C:\Program Files\MySQL\MySQL Server 8.0\bin\mysqldump.exe" -u root -p --default-character-set=utf8mb4 sakiblog > sakiblog_backup.sql
```

恢复(先确保同名库存在,再整库导入;**会覆盖目标库现有数据**):

```bash
"C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe" -u root -p -e "CREATE DATABASE IF NOT EXISTS sakiblog CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;"
"C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe" -u root -p --default-character-set=utf8mb4 sakiblog < sakiblog_backup.sql
```

说明:

- 备份/恢复是管理操作,用 root 或独立的管理账户执行,不要给应用专用用户(`sakiblog`)提权。
- 2026-10-06 已用开发库完成完整演练:导出后恢复到临时库,文章数(6)与标签关联数(8)与原库一致。

## 验证数据

建表后可插入一篇文章验证接口:

```sql
USE sakiblog;
INSERT INTO category (name) VALUES ('技术');
INSERT INTO article (title, summary, content, status, published_at)
VALUES ('你好,SakiBlog', '第一篇文章的摘要', '# 你好\n\n世界', 'published', NOW());
```

然后访问 `http://127.0.0.1:8000/api/posts` 应能看到这篇文章。
