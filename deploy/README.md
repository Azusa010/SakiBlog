# 服务器部署(华为云 ECS)

push 到 `master` 后,`.github/workflows/deploy.yml` 会 SSH 进服务器执行 `/usr/local/bin/sakiblog-deploy.sh`。
服务器上的配置在本目录留有同步副本,**改服务器上的文件时两处一起改**。

| 服务器路径 | 本目录副本 | 作用 |
| --- | --- | --- |
| `/etc/nginx/sites-available/sakiblog` | `nginx-sakiblog.conf` | 80 端口站点:静态前端 + `/api`、`/media` 反代与缓存头 |
| `/etc/systemd/system/sakiblog-backend.service` | `sakiblog-backend.service` | 后端(FastAPI / uvicorn),监听 `127.0.0.1:8000`,以 `sakiblog` 用户运行 |
| `/usr/local/bin/sakiblog-deploy.sh` | `sakiblog-deploy.sh` | 部署脚本:拉代码、构建前端、刷新后端依赖并重启 |
| `/etc/sakiblog/backend.env` | 不入库(含密钥) | 后端运行配置:`DATABASE_URL`、`SECRET_KEY`、`MEDIA_ROOT` 等,`root:root` / `600` |

数据库是服务器本机的 MySQL 8,只监听 `127.0.0.1`;库和账号都叫 `sakiblog`。
管理员账号的初始密码在服务器的 `/root/sakiblog-admin.txt`。

## 在一台新服务器上重建

1. 装 MySQL 并建库、建账号:`apt-get install -y mysql-server`,密码用 `openssl rand -hex 24` 生成。
2. 建系统用户:`useradd --system --home-dir /var/lib/sakiblog --shell /usr/sbin/nologin sakiblog`。
3. 按上表写 `/etc/sakiblog/backend.env`,字段见 `backend/.env.example`。
4. 装 uv 和独立的 Python 3.13(后端要求 `>=3.13`,Ubuntu 24.04 的 apt 里没有):
   ```bash
   UV_INSTALL_DIR=/usr/local/bin UV_NO_MODIFY_PATH=1 sh -c 'curl -LsSf https://astral.sh/uv/install.sh | sh'
   UV_PYTHON_INSTALL_DIR=/usr/local/share/uv/python uv python install 3.13
   ```
5. 把仓库克隆到 `/var/www/sakiblog`,把上表三个文件复制到对应路径,然后 `systemctl daemon-reload && systemctl enable --now sakiblog-backend`。
6. 建管理员账号:命令见服务器上 `/root/sakiblog-admin.txt`。

依赖必须走镜像安装:`uv.lock` 记录的是 `files.pythonhosted.org` 的绝对下载地址,国内服务器直接下大包会卡死。
部署脚本的做法是先用 `uv export` 从 lock 导出固定版本清单,再 `uv pip install --index-url https://pypi.tuna.tsinghua.edu.cn/simple`。

## 回滚

nginx 配置每次改动前都备份在 `/root/sakiblog.nginx.bak.<时间戳>`。拷回去后执行 `nginx -t && systemctl reload nginx`。
