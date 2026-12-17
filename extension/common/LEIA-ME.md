# Cazia no navegador (Edge, Chrome, Firefox e Safari)

Código comum da extensão. O manifesto de cada navegador é gerado por `server/lib/extensionBuild.js`.

- `npm run extension` cria `extension/dist/<navegador>/` (pastas prontas para carregar sem pacote).
- Em Configurações → Minha conta há o botão de baixar o zip de cada navegador.

| Navegador | Painel | Observações |
| --- | --- | --- |
| Edge e Chrome | Painel lateral (`sidePanel`) | Mesmo ID (chave fixa) |
| Firefox | Barra lateral (`sidebar_action`) | Permissão de sites à parte; ditado pelo servidor (Whisper) |
| Safari | Janela própria | Precisa do Xcode (`safari-web-extension-converter`); sem API de downloads (baixa pelo painel) |

Requisitos: usuário com o modo Agente liberado. O painel precisa ficar aberto enquanto a Cazia trabalha.
