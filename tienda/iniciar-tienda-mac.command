#!/bin/bash
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "Instalando la tienda por primera vez, un momento..."
  npm install
  if [ $? -ne 0 ]; then
    echo ""
    echo "Hubo un problema instalando. Verifica que tengas Node.js instalado:"
    echo "https://nodejs.org"
    echo ""
    read -p "Presiona Enter para salir..."
    exit 1
  fi
fi

( sleep 2 && open http://localhost:3000 ) &

npm start

read -p "Presiona Enter para salir..."
