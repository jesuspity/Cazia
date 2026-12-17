#!/bin/zsh
# Remove o serviço da Cazia (launchd). O programa para; o túnel de acesso temporário continua
# vivo até ser desligado em Configurações → Geral (ou encerrado à mão).
LABEL="br.casaganza.cazia"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null && echo "Serviço parado." || echo "O serviço não estava rodando."
if [ -f "$PLIST" ]; then rm "$PLIST" && echo "Removido: $PLIST"; fi
echo "Para abrir a Cazia à mão de novo: dois cliques em start.command."
