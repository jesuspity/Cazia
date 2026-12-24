#!/bin/sh
# Cria o Python da Cazia: "Executar código", modo Agente e esquemas dos documentos Word.
# Fica em ~/.casagpt/python (ou CASA_PYTHON_DIR), separado de outros Pythons do computador.
set -e
DIR="${CASA_PYTHON_DIR:-$HOME/.casagpt/python}"
PY="$(command -v python3.13 || command -v python3.12 || command -v python3 || true)"
for c in /opt/homebrew/bin/python3.1[0-9]* /usr/local/bin/python3.1[0-9]*; do case "$c" in *config) ;; *) [ -x "$c" ] && PY="$c";; esac; done
[ -n "$PY" ] || { echo "Instale o Python 3 (ex.: brew install python)."; exit 1; }
echo "Usando $PY → $DIR"
"$PY" -m venv "$DIR"
"$DIR/bin/pip" install -q --disable-pip-version-check --only-binary=:all: numpy pandas matplotlib openpyxl python-docx lxml beautifulsoup4 pypdf
"$DIR/bin/python" -c "import numpy, pandas, matplotlib, openpyxl, docx, lxml, bs4, pypdf; print('Python da Cazia pronto.')"
