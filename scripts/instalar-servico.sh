#!/bin/zsh
# Instala a Cazia como serviço do macOS (launchd), com vigia: o programa sobe sozinho ao entrar
# na conta do Mac e volta sozinho se cair ou depois de uma atualização pelo botão Atualizar.
# Rode uma vez:  zsh scripts/instalar-servico.sh      Para tirar:  zsh scripts/remover-servico.sh
# Só mostrar o arquivo que seria criado, sem instalar:  zsh scripts/instalar-servico.sh --dry-run
set -e
DRY=""; [ "$1" = "--dry-run" ] && DRY=1
cd "$(dirname "$0")/.."
DIR="$PWD"
LABEL="br.casaganza.cazia"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
NODE="$(command -v node || true)"
PORT="${PORT:-3210}"

if [ -z "$NODE" ]; then echo "Node.js não encontrado no PATH. Instale o Node 22.13 ou mais novo."; exit 1; fi
if [ -z "$DRY" ]; then
  if [ ! -d node_modules ]; then echo "Instalando dependências…"; npm install; fi
  echo "Compilando a interface…"; npm run build >/dev/null
fi

# Se a Cazia já está aberta à mão (start.command ou npm start), é preciso fechá-la antes.
if [ -z "$DRY" ] && lsof -nP -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1 && ! launchctl print "gui/$(id -u)/$LABEL" >/dev/null 2>&1; then
  echo "A porta $PORT já está em uso (a Cazia aberta à mão?). Feche o programa (Ctrl+C no Terminal) e rode este script de novo."
  exit 1
fi

xml() { print -r -- "$1" | sed -e 's/&/\&amp;/g' -e 's/</\&lt;/g' -e 's/>/\&gt;/g'; }

# Variáveis de ambiente atuais da Cazia (CASA_*, CAZIA_*, PORT, CLOUDFLARED_BIN) vão para o serviço.
ENV_XML=""
for name in ${(k)parameters}; do
  case "$name" in
    CASA_*|CAZIA_*|CLOUDFLARED_BIN|CODEX_BIN) ENV_XML+="    <key>$(xml "$name")</key><string>$(xml "${(P)name}")</string>"$'\n' ;;
  esac
done

if [ -n "$DRY" ]; then PLIST="$(mktemp -t cazia-plist)"; else mkdir -p "$HOME/Library/LaunchAgents" "$DIR/data"; fi
cat > "$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key>
  <array>
    <string>/usr/bin/caffeinate</string>
    <string>-i</string>
    <string>$(xml "$NODE")</string>
    <string>server/boot.js</string>
  </array>
  <key>WorkingDirectory</key><string>$(xml "$DIR")</string>
  <key>EnvironmentVariables</key>
  <dict>
    <key>CAZIA_SUPERVISED</key><string>1</string>
    <key>PORT</key><string>$(xml "$PORT")</string>
    <key>PATH</key><string>$(xml "$(dirname "$NODE"):/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin")</string>
$ENV_XML  </dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ThrottleInterval</key><integer>10</integer>
  <key>StandardOutPath</key><string>$(xml "$DIR/data/server.log")</string>
  <key>StandardErrorPath</key><string>$(xml "$DIR/data/server.log")</string>
</dict>
</plist>
EOF
plutil -lint "$PLIST" >/dev/null
if [ -n "$DRY" ]; then cat "$PLIST"; rm -f "$PLIST"; echo "(só teste: nada foi instalado)"; exit 0; fi

# Reinstalação: o bootout termina em segundo plano; espera o serviço antigo sair antes de carregar de novo.
if launchctl print "gui/$(id -u)/$LABEL" >/dev/null 2>&1; then
  echo "Parando o serviço anterior…"
  launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
  for _ in {1..30}; do
    launchctl print "gui/$(id -u)/$LABEL" >/dev/null 2>&1 || break
    sleep 0.5
  done
fi
carregou=''
for tentativa in 1 2 3 4 5; do
  if launchctl bootstrap "gui/$(id -u)" "$PLIST" 2>/dev/null; then carregou=1; break; fi
  sleep 2
done
if [ -z "$carregou" ]; then
  echo "Não foi possível carregar o serviço. Tente de novo em alguns segundos, ou veja: launchctl bootstrap gui/$(id -u) \"$PLIST\""
  exit 1
fi
echo "✅ Serviço instalado: $PLIST"
echo "   A Cazia sobe sozinha e reinicia se cair. Log: data/server.log"
echo "   Abra http://127.0.0.1:$PORT"
echo "   Se o macOS perguntar sobre acesso à pasta do Google Drive para o node, clique em Permitir."
