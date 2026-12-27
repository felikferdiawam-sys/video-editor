#!/bin/bash
# Push Video Sound Editor ke GitHub (butuh git + sudah login/punya token)
# Cara:  bash push-to-github.sh <username> <nama-repo>
set -e

USER=$1
REPO=$2
if [ -z "$USER" ] || [ -z "$REPO" ]; then
  echo "Pemakaian: bash push-to-github.sh <username> <nama-repo>"
  echo "Contoh:    bash push-to-github.sh budi video-sound-editor"
  exit 1
fi

cd "$(dirname "$0")"

git init
git add .
git commit -m "Video Sound Editor" || echo "(tidak ada perubahan untuk di-commit)"
git branch -M main
git remote remove origin 2>/dev/null || true
git remote add origin "https://github.com/${USER}/${REPO}.git"
echo ""
echo "Meng-push ke https://github.com/${USER}/${REPO} ..."
git push -u origin main
echo ""
echo "Selesai! Aktifkan GitHub Pages:"
echo "  Repo > Settings > Pages > Source: branch main, folder / (root) > Save"
echo "  Link: https://${USER}.github.io/${REPO}/"
