# Cazia para o Edge

Painel lateral da Cazia para o Microsoft Edge (e Chrome): conversa ao lado de qualquer site e controla abas, formulários, downloads e uploads, sempre com a sua autorização.

## Instalar (modo desenvolvedor)
1. Abra `edge://extensions` e ligue o **Modo do desenvolvedor**.
2. **Carregar sem pacote** → escolha esta pasta (`cazia-edge`).
3. Clique no ícone da Cazia (atalho: Ctrl/⌘+Shift+Y), informe o endereço da sua Cazia (padrão `http://127.0.0.1:3210`) e entre.

## Requisitos
- Usuário com o modo **Agente** liberado.
- Modelo com chamada de ferramentas (Groq, Gemini, OpenRouter etc.). Contas do ChatGPT ainda não servem aqui.
- O painel precisa ficar aberto enquanto a Cazia trabalha.

## Segurança
- Cada site precisa ser liberado por você; download e upload sempre pedem autorização.
- Senhas, cartões e códigos nunca são digitados pela Cazia.
- O conteúdo das páginas é tratado como dado, nunca como instrução.
- Páginas internas do navegador e a loja de extensões não são controladas.
