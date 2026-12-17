#!/bin/bash
# 推送静态站点到 uimzy/uimzy.github.io（GitHub Pages 用户主站）。
# 前置条件：
#   1) 已在本机配置 GitHub 认证（SSH key 或 HTTPS token）
#   2) 已在 https://github.com/new 手动创建名为 uimzy.github.io 的公开空仓库
set -e
cd "$(dirname "$0")"

USER="uimzy"
REPO="uimzy.github.io"

echo "==> 检测 GitHub 认证方式..."

# SSH 认证检测（ssh -T 成功时 GitHub 返回 "successfully authenticated"）
if ssh -o BatchMode=yes -o ConnectTimeout=6 -T git@github.com 2>&1 | grep -qi "successfully authenticated"; then
  REMOTE="git@github.com:$USER/$REPO.git"
  echo "    SSH 认证可用"
# HTTPS：优先用环境变量 GITHUB_TOKEN
elif [ -n "${GITHUB_TOKEN:-}" ] && curl -s -H "Authorization: token $GITHUB_TOKEN" https://api.github.com/user >/dev/null 2>&1 \
     && curl -s -H "Authorization: token $GITHUB_TOKEN" https://api.github.com/user | grep -q '"login"'; then
  REMOTE="https://${GITHUB_TOKEN}@github.com/$USER/$REPO.git"
  echo "    HTTPS token 认证可用"
else
  echo ""
  echo "    !! 未检测到 GitHub 认证。二选一："
  echo "       A) 配置 SSH key：ssh-keygen -t ed25519 -C '1182899199@qq.com' "
  echo "          然后把 ~/.ssh/id_ed25519.pub 内容添加到 https://github.com/settings/keys"
  echo "          测试：ssh -T git@github.com"
  echo "       B) 运行时带 token：GITHUB_TOKEN=你的token ./deploy.sh"
  echo ""
  exit 1
fi

echo "==> 推送到 $REMOTE ..."
git remote remove origin 2>/dev/null || true
git remote add origin "$REMOTE"
git push -u origin main

echo ""
echo "==> 推送完成！"
echo "    站点地址（1-2 分钟后生效）：https://$USER.github.io/"
echo "    若显示 404：仓库 Settings > Pages > Source 选 main / root 保存即可。"
# 清理 remote 里明文 token
if [ -n "${GITHUB_TOKEN:-}" ]; then
  git remote set-url origin "https://github.com/$USER/$REPO.git"
fi
