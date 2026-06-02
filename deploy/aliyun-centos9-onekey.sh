#!/usr/bin/env bash
set -euo pipefail

if [[ "$(id -u)" -ne 0 ]]; then
  echo "Please run this script as root."
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="${1:-$SCRIPT_DIR/server.env}"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Missing env file: $ENV_FILE"
  echo "Copy $SCRIPT_DIR/server.env.example to $SCRIPT_DIR/server.env and edit it first."
  exit 1
fi

set -a
source "$ENV_FILE"
set +a

: "${APP_NAME:?APP_NAME is required}"
: "${APP_DIR:?APP_DIR is required}"
: "${SERVER_IP:?SERVER_IP is required}"
: "${DB_NAME:?DB_NAME is required}"
: "${DB_USER:?DB_USER is required}"
: "${DB_PASSWORD:?DB_PASSWORD is required}"
: "${DB_ROOT_PASSWORD:?DB_ROOT_PASSWORD is required}"
: "${JWT_SECRET:?JWT_SECRET is required}"
: "${CORS_ALLOWED_ORIGINS:?CORS_ALLOWED_ORIGINS is required}"

BACKEND_DIR="$APP_DIR/backend"
FRONTEND_DIR="$APP_DIR/frontend"
BACKEND_JAR="$BACKEND_DIR/target/backend-0.0.1-SNAPSHOT.jar"
SERVICE_NAME="${APP_NAME}-backend"
NGINX_CONF="/etc/nginx/conf.d/${APP_NAME}.conf"
ENV_TARGET="/etc/${APP_NAME}.env"
SERVICE_FILE="/etc/systemd/system/${SERVICE_NAME}.service"
DEMO_SQL="$BACKEND_DIR/demo-data.sql"

mysql_exec() {
  if mysql -uroot -e "SELECT 1" >/dev/null 2>&1; then
    mysql -uroot "$@"
  else
    mysql -uroot -p"${DB_ROOT_PASSWORD}" "$@"
  fi
}

echo "==> Installing system packages"
dnf -y update
dnf -y install epel-release
dnf -y install git curl wget unzip tar nginx redis maven java-17-openjdk java-17-openjdk-devel mariadb-server

echo "==> Installing Node.js 22"
if ! command -v node >/dev/null 2>&1 || [[ "$(node -v | sed 's/^v//')" =~ ^1[0-9]\. || "$(node -v | sed 's/^v//')" =~ ^20\.([0-9]|1[0-8])\. ]]; then
  curl -fsSL https://rpm.nodesource.com/setup_22.x | bash -
  dnf -y install nodejs
fi

echo "==> Enabling services"
systemctl enable --now mariadb
systemctl enable --now redis
systemctl enable --now nginx

echo "==> Opening firewall ports if firewalld is active"
if systemctl is-active --quiet firewalld; then
  firewall-cmd --permanent --add-service=http || true
  firewall-cmd --permanent --add-service=https || true
  firewall-cmd --permanent --add-port=8080/tcp || true
  firewall-cmd --reload || true
fi

echo "==> Preparing application directory"
mkdir -p "$APP_DIR"

if [[ ! -d "$BACKEND_DIR" || ! -d "$FRONTEND_DIR" ]]; then
  cat <<EOF
Source code not found in:
  $BACKEND_DIR
  $FRONTEND_DIR

Please upload your project to:
  $APP_DIR

Expected structure:
  $APP_DIR/backend
  $APP_DIR/frontend

Then rerun:
  bash $SCRIPT_DIR/aliyun-centos9-onekey.sh $ENV_FILE
EOF
  exit 1
fi

echo "==> Initializing MariaDB"
if mysql -uroot -e "SELECT 1" >/dev/null 2>&1; then
mysql -uroot <<SQL
ALTER USER 'root'@'localhost' IDENTIFIED BY '${DB_ROOT_PASSWORD}';
FLUSH PRIVILEGES;
SQL
fi

mysql_exec <<SQL
CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS '${DB_USER}'@'localhost' IDENTIFIED BY '${DB_PASSWORD}';
ALTER USER '${DB_USER}'@'localhost' IDENTIFIED BY '${DB_PASSWORD}';
GRANT ALL PRIVILEGES ON \`${DB_NAME}\`.* TO '${DB_USER}'@'localhost';
FLUSH PRIVILEGES;
SQL

echo "==> Writing application env file"
cat > "$ENV_TARGET" <<EOF
SPRING_DATASOURCE_URL='jdbc:mysql://127.0.0.1:3306/${DB_NAME}?useUnicode=true&characterEncoding=utf-8&useSSL=false&serverTimezone=Asia/Shanghai'
SPRING_DATASOURCE_USERNAME=${DB_USER}
SPRING_DATASOURCE_PASSWORD=${DB_PASSWORD}
REDIS_HOST=${REDIS_HOST}
REDIS_PORT=${REDIS_PORT}
JWT_SECRET=${JWT_SECRET}
MAIL_HOST=${MAIL_HOST}
MAIL_PORT=${MAIL_PORT}
MAIL_USERNAME=${MAIL_USERNAME}
MAIL_PASSWORD=${MAIL_PASSWORD}
REPORT_FROM_NAME=${REPORT_FROM_NAME}
CORS_ALLOWED_ORIGINS=${CORS_ALLOWED_ORIGINS}
REPORT_ENABLED=${REPORT_ENABLED}
REPORT_SCHEDULER_CRON=${REPORT_SCHEDULER_CRON}
REPORT_DEFAULT_SEND_TIME=${REPORT_DEFAULT_SEND_TIME}
TZ=Asia/Shanghai
EOF
chmod 600 "$ENV_TARGET"

echo "==> Building backend"
cd "$BACKEND_DIR"
mvn clean package -DskipTests

if [[ ! -f "$BACKEND_JAR" ]]; then
  echo "Backend jar not found: $BACKEND_JAR"
  exit 1
fi

echo "==> Building frontend"
cd "$FRONTEND_DIR"
npm install
npm run build

echo "==> Creating systemd service"
cat > "$SERVICE_FILE" <<EOF
[Unit]
Description=${APP_NAME} backend service
After=network.target mariadb.service redis.service

[Service]
Type=simple
WorkingDirectory=${BACKEND_DIR}
EnvironmentFile=${ENV_TARGET}
ExecStart=/usr/bin/java -jar ${BACKEND_JAR}
Restart=always
RestartSec=5
User=root

[Install]
WantedBy=multi-user.target
EOF

echo "==> Configuring Nginx"
cat > "$NGINX_CONF" <<EOF
server {
    listen 80;
    server_name ${SERVER_IP};

    root ${FRONTEND_DIR}/dist;
    index index.html;

    client_max_body_size 50m;

    location / {
        try_files \$uri \$uri/ /index.html;
    }

    location /api/ {
        proxy_pass http://127.0.0.1:8080;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }
}
EOF

nginx -t
systemctl daemon-reload
systemctl enable --now "$SERVICE_NAME"
systemctl restart "$SERVICE_NAME"
systemctl restart nginx

echo "==> Waiting for backend startup"
for i in {1..20}; do
  code="$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8080/api/auth/me || true)"
  if [[ "$code" == "401" ]]; then
    break
  fi
  sleep 2
done

if [[ -f "$DEMO_SQL" ]]; then
  echo "==> Importing demo data"
  if mysql -uroot -e "SELECT 1" >/dev/null 2>&1; then
    mysql -uroot "${DB_NAME}" < "$DEMO_SQL"
  else
    mysql -uroot -p"${DB_ROOT_PASSWORD}" "${DB_NAME}" < "$DEMO_SQL"
  fi
fi

echo "==> Deployment finished"
echo "Frontend URL: http://${SERVER_IP}"
echo "Backend URL:  http://${SERVER_IP}/api"
echo
echo "Useful commands:"
echo "  systemctl status ${SERVICE_NAME}"
echo "  journalctl -u ${SERVICE_NAME} -f"
echo "  systemctl restart ${SERVICE_NAME}"
echo "  nginx -t && systemctl restart nginx"
