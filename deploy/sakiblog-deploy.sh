#!/bin/bash
# SakiBlog auto-deploy (GitHub Actions via restricted SSH key).
# Pulls master, rebuilds the frontend (same-origin /api), reloads nginx,
# then refreshes the backend dependencies and restarts sakiblog-backend.
# If the build fails, nginx is NOT reloaded and the old dist keeps serving.
set -e
cd /var/www/sakiblog
# git pull with retries (server<->GitHub link occasionally resets TLS)
for i in 1 2 3; do
  git pull --ff-only && break
  echo "git pull attempt $i failed"
  [ "$i" = 3 ] && exit 1
  sleep 10
done
npm ci --no-audit --no-fund
VITE_API_BASE_URL= npm run build || VITE_API_BASE_URL= npm run build-only
systemctl reload nginx

# Backend: install the locked dependencies and restart (its code was pulled above).
# uv.lock records files.pythonhosted.org URLs, which stall from this host, so the
# lock is exported to a pinned requirements file and installed through a mirror.
# A failure here must not block the frontend release, so it only warns.
export UV_PYTHON_INSTALL_DIR=/usr/local/share/uv/python UV_NO_MODIFY_PATH=1
[ -x backend/.venv/bin/python ] || /usr/local/bin/uv venv --python 3.13 backend/.venv
if /usr/local/bin/uv export --frozen --no-dev --no-emit-project --directory backend -o /tmp/sakiblog-requirements.txt  > /dev/null \
  && /usr/local/bin/uv pip install --python backend/.venv/bin/python \
       --index-url https://pypi.tuna.tsinghua.edu.cn/simple -r /tmp/sakiblog-requirements.txt; then
  systemctl try-restart sakiblog-backend.service
else
  echo "WARN: backend dependency sync failed; sakiblog-backend keeps its previous environment"
fi
echo "deploy ok: $(date "+%F %T") $(git rev-parse --short HEAD)"
