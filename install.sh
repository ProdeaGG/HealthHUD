#!/bin/bash
set -e

VERSION="v1.11.9"

echo "====================================================="
echo "  HealthHUD Installer & Updater - $VERSION"
echo "====================================================="
echo ""
echo "📋 Patch Notes ($VERSION):"
echo "  • CUSTOM DISCORD BOT AUTO-UPDATE ALERTS:"
echo "    - Added Global Settings -> Discord Bot Update Alerts (Bot Token, Channel ID,"
echo "      Enable toggle, and Send Test Ping button) persisted in /data/discord-bot.json."
echo "    - Added Next.js startup hook (src/instrumentation.ts) that automatically pings"
echo "      your Discord channel via your custom Bot whenever Watchtower deploys a new"
echo "      HealthHUD build (including version, commit SHA, and commit message)."
echo "    - Updated Kiosk footer to display the live package.json version dynamically."
echo "====================================================="
echo ""

INSTALL_DIR="/DATA/AppData/HealthHUD"

# Ensure Git is installed
if ! command -v git &> /dev/null; then
    echo "Git is not installed. Installing git..."
    sudo apt-get update && sudo apt-get install -y git
fi

# Whitelist directory for safe git operations
git config --global --add safe.directory "$INSTALL_DIR" 2>/dev/null || true
sudo git config --global --add safe.directory "$INSTALL_DIR" 2>/dev/null || true

# Clone or Update the repository
if [ -d "$INSTALL_DIR" ]; then
    echo "HealthHUD directory found at $INSTALL_DIR."
    echo "Pulling latest updates from GitHub..."
    cd "$INSTALL_DIR"
    
    # Stash any local changes just in case, pull, and pop
    sudo git stash || true
    sudo git pull origin main
    sudo git stash pop 2>/dev/null || true
else
    echo "Cloning HealthHUD repository to $INSTALL_DIR..."
    sudo mkdir -p /DATA/AppData
    cd /DATA/AppData
    sudo git clone https://github.com/ProdeaGG/HealthHUD.git
    cd HealthHUD
fi

echo ""
echo "Pulling pre-built HealthHUD $VERSION image from GHCR..."
if sudo docker compose pull; then
    echo "Starting HealthHUD $VERSION from GHCR image (Watchtower-ready)..."
    sudo docker compose up -d --no-build
else
    echo "GHCR pull unavailable (ensure package is Public on GitHub). Falling back to local build..."
    echo "This may take 1-3 minutes..."
    sudo docker compose up -d --build
fi

echo ""
echo "Waiting for HealthHUD to start, then showing its startup log..."
sleep 8
sudo docker logs --tail 25 healthhud || true

echo ""
echo "====================================================="
echo " SUCCESS! HealthHUD $VERSION is installed and running."
echo "====================================================="
echo "Access your dashboard at: http://<YOUR_SERVER_IP>:3000"
echo ""
echo "NOTE: If the app icon on the CasaOS dashboard doesn't"
echo "open directly, click the 3 dots on the HealthHUD app,"
echo "go to 'Settings', and set the 'Web UI Port' to 3000."
echo "====================================================="
