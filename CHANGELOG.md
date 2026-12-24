# Histórico de versões

## 6.14.0 — Word na tela com formatação, figuras e equações

- **O Word abre como ele é:** títulos, cores, quadros, tabelas, listas, destaques e figuras aparecem na própria Cazia. Antes, aparecia só o texto. Tocar numa figura amplia.
- **Equações de verdade:** frações, raízes, integrais, somatórios, índices e acentos (ṁ, ū) são desenhados como no Word.
- **Feito para o celular:** a página acompanha a largura da tela, a equação longa diminui, as fórmulas em sequência quebram de linha e a tabela larga rola de lado.
- **Celular deitado:** o painel de artefatos ocupa a tela toda. Antes, ele saía pela direita e escondia os botões de baixar e fechar.
- **Artefatos no menu lateral:** os arquivos prontos (Word, Excel e PDF) também aparecem na lista, com o filtro Arquivo.
- **Capítulos em Markdown** abrem sem as marcações cruas dos quadros e das figuras.
- **Documentos novos:** as palavras dentro das fórmulas saem em pé e com os acentos na letra certa. Antes, “último” saía com o acento solto.
- A visualização não mostra cabeçalho, rodapé nem número de página, que dependem da paginação do Word. Eles continuam no arquivo baixado. Se um arquivo não puder ser desenhado, aparece o texto, com um aviso.

## 6.13.2 — Renomear e menu lateral no celular

- **Renomear conversa no celular e no tablet:** o nome é trocado numa janela com Cancelar e Salvar. Antes, o campo ficava na própria lista, a tela dava zoom e o teclado cobria o campo.
- **Menu lateral com o celular deitado:** o menu inteiro rola, e a conta fica sempre à vista embaixo. Antes, a lista de conversas ficava sem espaço e não rolava. O menu da conta também rola quando não cabe.
- **Campos de texto no celular:** nenhum provoca mais o zoom automático do iPhone, em pé ou deitado.
- **Menu recolhido com o celular deitado:** ao voltar o celular para a posição em pé, o menu lateral abre normalmente.

## 6.13.1 — Escolha de modelo mais limpa e caixa de mensagem sem texto

- **Escolha de modelo no celular:** os atalhos (Todos, Favoritos, Grátis…) não aparecem mais cortados, as opções do Automático ficam em duas colunas iguais e os botões estão maiores.
- **Cada modelo aparece uma vez só:** o favorito fica em Favoritos e sai do grupo do provedor. Em “Mais inteligentes” e “Rápidos”, a lista é uma só, na ordem, sem o bloco de favoritos em cima.
- **Esforço de raciocínio numa linha só**, com todos os níveis à vista, no celular e no computador.
- **Aviso de provedor fora do ar** no fim da lista, com o texto inteiro.
- **O teclado do celular não abre sozinho** junto com a lista de modelos.
- **Caixa de mensagem vazia:** saiu o texto de instrução em todos os modos.

## 6.13.0 — Tarefas longas que não se perdem, apostilas em Word e ícones reorganizados

**Tarefas longas**

- **A resposta não depende mais do celular ligado.** Antes, bloquear a tela, trocar de aplicativo ou perder o sinal por um instante cancelava a tarefa (“Load failed”). Agora ela continua no servidor, e a conversa se religa sozinha de onde está. Só o botão Parar ou apagar a conversa interrompem.
- **Retomada automática:** se a ligação com o ChatGPT cair no meio, a Cazia retoma até três vezes a partir do que já está na pasta. Se o modelo parar com tarefas da lista por fazer, no Automático ela pede para continuar.
- **O andamento fica guardado** a cada 30 segundos. Se a Cazia reiniciar, a resposta parcial continua na conversa e “Continue” segue dali. As falhas agora aparecem com o motivo.
- **Notebook também:** a pergunta feita às fontes continua no servidor se você sair, e a tela se liga de novo a ela. O Estúdio já funcionava assim.
- Conversas que estão respondendo aparecem como “Respondendo…” no menu lateral. Mensagem que não chegou por falta de rede volta para a caixa de texto.

**Documentos longos em Word**

- **Word com cara de apostila:** quadros coloridos (texto de lei, atenção, memorização, já cobrado e outros), tabelas numeradas com cabeçalho repetido, destaques, equações do Word, cabeçalho, número de página e sumário. O documento pode ser montado a partir de um arquivo por capítulo.
- **Dez tipos de esquema** desenhados a partir de uma descrição em texto: mapa, fluxograma, linha do tempo, pirâmide, camadas, ciclo, organograma, espinha de peixe, matriz e barras.
- **Conferência depois de montar:** palavras por capítulo, tabelas, figuras e o que ficou sem efeito, para o Agente corrigir antes de entregar.
- **Texto oficial das leis (`get_law`):** leis, decretos, medidas provisórias, emendas e a Constituição direto do portal do Congresso Nacional (normas.leg.br), com as alterações quando há versão compilada. O site do Planalto não responde ao servidor da VPS; este portal responde.
- **O documento pronto vira um cartão na resposta**, com abrir e baixar.
- **Visualização do Word mais limpa:** sem marcações cruas no meio do texto, e com os quadros separados. O texto que vai ao modelo também fica menor.
- **Bibliotecas do Python** (python-docx, lxml, beautifulsoup4 e pypdf) são instaladas sozinhas no Python da Cazia quando faltam. Páginas baixadas da internet não viram mais artefatos na conversa.

**Ícones e disposição, principalmente no celular**

- **Topo no celular:** menu, título da conversa, opções (⋯) e nova conversa, sem um ícone por cima do outro. Na tela inicial, os modos aparecem com o nome (Chat, Trabalho, Agente); com a conversa aberta, o modo fica embaixo do título e é só tocar para trocar.
- **Opções da conversa (⋯):** procurar, arquivos, artefatos e baixar ficam juntos num menu com nomes. O tablet e o computador com um painel aberto ao lado usam o mesmo topo quando falta espaço.
- **Barra de mensagem em uma linha:** no celular, clipe, ferramentas, permissão do Agente, modelo, microfone e enviar têm o mesmo tamanho. As ferramentas ligadas viram um número no botão, em vez de um ícone para cada uma.
- **Botão Ferramentas** no lugar do “…” da barra de mensagem, em todos os tamanhos de tela. O clipe vem primeiro e não muda mais de lugar quando algo é ligado.
- **Ações das mensagens no celular:** copiar, baixar, editar ou refazer viram ícones numa linha; as outras ficam em “Mais ações”. O texto passa a usar a largura toda da tela.
- **Menus que sobem de baixo no celular**, inclusive o de cada conversa e projeto no menu lateral, que aparecia cortado.
- **Artefato, Arquivos, Notebook, Assistentes e Configurações** no celular: botões maiores, uma linha de controles e nada espremido.
- **A busca de modelos começa vazia** cada vez que a lista abre.
- **No computador:** as ações da conversa ficam separadas de ajuda e comandos, e a nova conversa fica só no menu lateral. Configurações agora usa uma engrenagem.

## 6.12.0 — Serviços conectados em todos os modelos, conversa temporária, busca e avisos

- **Catálogo com 136 serviços** em Configurações → Conectores (Notion, GitHub, Todoist, Airtable, Google Drive e outros), adaptado do nanobot. Uns entram pelo navegador, outros pedem uma chave e alguns rodam no computador da Cazia (npx, uvx ou Docker). Também dá para ligar qualquer servidor MCP pelo endereço ou por um comando.
- **@serviço na mensagem:** escreva `@Notion` para usar só aquele serviço. O menu do @ mostra os serviços ligados junto com os documentos.
- **Conectores em outros modelos:** antes só a conta do ChatGPT usava os conectores. Agora qualquer modelo que aceita ferramentas usa. Antes de criar, alterar ou apagar algo, aparece um cartão para permitir ou negar.
- **Conversa temporária** (balão tracejado no topo): não entra na lista, não usa a memória e é apagada ao sair dela ou fechar a página.
- **Procurar na conversa aberta** (⌘F ou Ctrl+F): marca as ocorrências e anda entre elas, sem ligar para acentos.
- **Som e aviso quando a resposta termina** ou quando a Cazia precisa da sua permissão, em Configurações → Som e avisos.
- **Refazer** a resposta agora também leva os conectores ligados.

## 6.11.1 — Logo novo: telhado mínimo

- **Logo novo:** só o telhado e um ponto, num quadrado de cantos arredondados. No tema claro, fundo azul-tinta, telhado branco e a janela (o ponto) em laranja-escuro; no escuro, fundo azul-piscina, telhado azul-tinta e a mesma janela laranja-escuro. Aparece no menu, na tela inicial, no login e na tela de conexão.
- **Ícone da aba e do app** (favicon, ícone do celular e do app instalado) trocados pelo logo novo, e a cor da barra do navegador no celular passa a ser o azul-tinta.

## 6.11.0 — Visual novo: tema Refract

- **Cores e formas novas no tema claro:** fundo de gesso branco, tinta azul-escura e um único acento azul-piscina, no lugar do azul-marinho com dourado. Cartões com cantos arredondados e sombras suaves azuladas, botões em forma de pílula e a barra de mensagem como um cartão claro.
- **Tema escuro no mesmo estilo:** fundo azul-tinta com o mesmo acento azul-piscina, mais claro.
- **Fontes Funnel Display e Funnel Sans**, instaladas junto com o programa (funcionam sem internet).
- **Reflexo de luz na água** na tela inicial, ao lado do título. Ele se move devagar, para quando a aba fica oculta e fica parado se o sistema pedir menos movimento.
- **Logo da casa** desenhado com as cores do tema, no claro e no escuro.
- **Acabamento (Hallmark e Impeccable):** sem rótulos em maiúsculas espaçadas nem sobretítulo acima do título; foco do teclado sempre visível em contorno; botões desativados mudam de cor e de cursor; sem degradês nos botões de modo; contraste corrigido nos botões ligados e no botão de parar; todas as cores do programa passam pelas variáveis do tema.

## 6.10.2 — Volta ao programa da 6.9.1 (sem Erros e aprimoramentos pela própria Cazia)

- **Removido** o módulo em que a Cazia corrigia e aprimorava o próprio código (aba Erros e aprimoramentos, conversas de correção, aplicar nova versão, voltar à versão anterior e o AGENTS.md). O programa volta a ser o da 6.9.1; a aba Erros volta a ser só o registro de falhas.
- As versões 6.10.0 e 6.10.1 continuam neste histórico só como registro.

## 6.10.1 — Falha de testes mais clara em Erros e aprimoramentos

- **Testes na cópia do código:** um teste da pasta do Agente falhava só quando o programa ficava dentro de uma pasta oculta (como a cópia em `~/.casagpt/workspaces`, onde a Cazia testa as versões que faz), porque a pasta era recusada por outro motivo. O teste agora aceita os dois motivos; a recusa continua igual. Sem isso, **toda** versão feita pela Cazia no Mac era barrada nos testes.
- **O motivo da falha aparece:** quando os testes falham ao aplicar uma versão (ou numa atualização), a tela agora mostra o nome de cada teste que falhou e o motivo, e corta linhas gigantes (como um prompt inteiro impresso numa comparação), que antes escondiam o nome do teste.

## 6.10.0 — Erros e aprimoramentos: a Cazia corrige e melhora o próprio código

- **Nova aba Erros e aprimoramentos (só administradores):** substitui a aba Erros. Além das falhas de modelos, do servidor e da interface, registra a **insatisfação de quem usa**: mensagens como "não era isso", "está errado", "não funcionou" ou "as cores estão erradas" logo depois de uma resposta, e os pedidos para refazer uma resposta, com o trecho da resposta que não agradou e o modelo usado.
- **Corrigir com IA:** marque vários erros e clique em Corrigir com IA. Abre uma conversa no modo Agente, com o modelo escolhido, que já começa a trabalhar numa **cópia do código** da Cazia (o programa em uso não muda enquanto isso).
- **Aprimorar o programa:** descreva uma melhoria e abra uma conversa de aprimoramento, também numa cópia do código.
- **Diretrizes de desenvolvimento (AGENTS.md):** a IA segue as regras aprendidas no desenvolvimento da Cazia: nunca tocar em dados, senhas e chaves; menor mudança possível; testes; interface em português no computador e no celular; histórico de versões.
- **Testar e aplicar nova versão:** a Cazia confere os arquivos mudados (recusa mexer em dados, senhas e chaves), roda os testes e a compilação na cópia, sobe a versão, registra no histórico, **faz backup** (marca da versão atual no git e cópia do banco de dados), aplica, testa de novo e reinicia. Se algo falhar, nada muda ou ela volta sozinha.
- **Voltar para a versão anterior:** um botão desfaz a última versão aplicada (feita pela IA ou pela atualização do GitHub).
- **Atualização pelo botão:** se houver versões feitas pela própria Cazia que não estão no GitHub, a atualização junta as duas em vez de falhar.
- **Correções da revisão da 6.9:** os gráficos dos infográficos em página não quebram mais (a limpeza de citações estragava o código dos gráficos); dá para trocar as cores do infográfico em página depois de gerado; o Infográfico em imagem só tenta de novo quando o erro é do tamanho da imagem e aceita roteiros com quebra de linha; os botões de conversa por voz podem ser desligados durante uma resposta.

## 6.9.1 — Cores certas no Estúdio e infográfico no estilo do NotebookLM

- **Cores do Infográfico corrigidas:** a bolinha de cada tema mostrava a cor de destaque (Azul aparecia laranja, Laranja aparecia azul). Agora mostra a cor principal do tema.
- **Infográfico do Notebook mais elaborado:** passa a ser uma página com o kit de design, no tema escolhido: faixa de título, 2 ou 3 colunas com faixas de título e ícones, blocos com texto curto, números grandes, barras, ilustração em SVG e gráfico, tudo com dados das fontes. Novas peças do kit: `cz-board`, `cz-panel`, `cz-banner`, `cz-item`, `cz-illus` e `cz-wide`, além de faixa de fase com seta (`cz-phase`), fluxo de etapas com setas (`cz-flow`), decisão SIM/NÃO (`cz-decision`) e marca de situação com ícone nas tabelas (`cz-status`).
- **Infográfico em imagem (novo, no Estúdio do Notebook):** o modelo escolhido escreve o roteiro visual a partir das fontes (título, colunas, textos curtos, dados reais, cores do tema) e o provedor de imagens configurado em Configurações → Geral desenha o infográfico inteiro em 16:9, como o NotebookLM. A imagem abre num visualizador com download e mostra o roteiro enviado. Precisa de provedor de imagens com chave de API; sem ele, avisa onde configurar. Textos dentro de imagens geradas podem ter pequenos erros de grafia.

## 6.9.0 — Interface mais limpa e operacional (computador e celular)

- **Um só seletor de modelo:** o modelo some do topo e fica só na barra de mensagem, no formato "modelo · esforço" (ex.: GPT-6.2-Sol · Baixo). O esforço de raciocínio agora fica dentro do mesmo menu, como botões na parte de baixo, e o botão "Esforço" separado deixou de existir.
- **Menu de modelos redesenhado:** atalhos em vez de listas escondidas (Todos, Favoritos, Grátis, Mais inteligentes, Rápidos); ordenar e filtrar com mais detalhes ficam em "Mais". O Automático virou uma linha só, com a estratégia ao lado. Cada modelo mostra nome, nota de inteligência, custo e um ponto de cor para a saúde (verde, âmbar ou vermelho) no lugar dos rótulos de texto.
- **Barra de mensagem enxuta:** clipe, "…" e modelo à esquerda e à direita; Conversa por voz e Falar as respostas foram para o menu "…" (e aparecem como botão aceso quando ligados). A dica "Enter envia" some em telas estreitas.
- **Topo mais simples:** título da conversa, modo (Chat, Trabalho, Agente) e ações. No celular o título da conversa aparece ao lado do menu.
- **Celular:** o menu de modelos, o "…" e o clipe abrem como folha que sobe de baixo, com fundo escurecido e alvos de toque maiores. Isso corrige o menu de esforço cortado na esquerda. A tela inicial mostra os cartões acima da barra de mensagem.
- **Acabamento:** foco visível ao navegar pelo teclado, toque sem atraso de duplo toque e respeito à opção "reduzir movimento" do sistema.
- Referências usadas, resumidas com palavras próprias: Web Interface Guidelines (Vercel) e frontend-design (Anthropic). Nenhum skill foi instalado.

## 6.8.0 — Artefatos com acabamento profissional: kit de design, gráficos novos e conserto automático

- **Kit de design das páginas:** as páginas HTML criadas pela IA passam a usar peças prontas da Cazia: capa com faixa colorida, cartões, números em destaque com variação, etapas numeradas, linha do tempo, barras, pirâmide, matriz 2×2, avisos, citação, tabela, botões e campos. Há 7 temas de cor e modo escuro, e 90 ícones (Lucide, licença ISC) com `<i data-icon="nome">`. O modelo monta a página com essas peças em vez de inventar o visual a cada resposta. O kit vai junto no HTML baixado, no PNG e no PDF, e a edição visual guarda só a marcação (`src/designKit.js`, `src/kitIcons.js`).
- **Gráficos novos** no bloco `grafico`: Sankey, treemap (com grupos), mapa de calor, funil, cascata, velocímetro (com faixas de cor) e histograma. Os três primeiros usam extensões oficiais do Chart.js, de licença MIT: chartjs-chart-sankey, chartjs-chart-treemap e chartjs-chart-matrix (`src/chartSpecial.js`).
- **Conserto automático:** quando um diagrama Mermaid ou um gráfico vem com erro, a Cazia primeiro tenta um ajuste local sem custo (aspas nos rótulos com parênteses ou dois-pontos). Se não der, pede o conserto uma vez ao modelo escolhido (`POST /api/repair-block`). O resultado fica guardado no navegador e aparece com o aviso "Corrigido automaticamente".
- **Catálogo de diagramas:** o modelo escolhe o tipo certo de diagrama para cada pergunta: fluxograma, organograma, arquitetura em camadas, sequência, estados, linha do tempo, cronograma, matriz de prioridade, banco de dados ou jornada. Pirâmide, Venn, ciclo e matriz vão em figura ou página com o kit.
- **Figuras técnicas:** regras para esquemas em SVG (unifilares e circuitos com símbolos normalizados, corpo livre, vigas, geometria com cotas, química e biologia), com legenda, unidades e rótulos que não se sobrepõem.
- Referências usadas para as regras, resumidas com palavras próprias: cathrynlavery/diagram-design, softaworks/agent-toolkit mermaid-diagrams, github/awesome-copilot e anthropics/knowledge-work-plugins data-visualization.

## 6.7.0 — Apresentações PowerPoint abertas como no original, editáveis, e artefatos mais caprichados

- **PowerPoint na interface:** um .pptx criado pelo Agente ou pelo Trabalho (ou qualquer .pptx da pasta, da referência ou anexado) abre no painel desenhado como no original: caixas, cores, fontes, tabelas e imagens, com miniaturas, setas do teclado e tela cheia para apresentar (`server/lib/pptxRender.js`, `src/PptxDeck.jsx`).
- **Editar os textos:** botão Editar no painel; clique no texto do slide, altere e salve. A mudança é gravada no próprio .pptx, com a formatação do parágrafo (`PUT /api/chats/:id/pptx`).
- **Baixar em vários formatos:** PowerPoint, PDF, LibreOffice Impress (.odp), Word (.docx) e LibreOffice Writer (.odt), só com o texto, e imagem do slide (`GET /api/chats/:id/convert`). Com o LibreOffice instalado, PDF e ODP saem iguais ao original; sem ele, são montados a partir do texto dos slides.
- **Cartão na conversa:** a apresentação criada aparece como cartão e abre sozinha no fim da resposta.
- **Artefatos também no modo Agente:** as instruções do Agente e do Trabalho agora pedem apresentações, infográficos, mapas mentais e documentos como artefato (abre editável ao lado da conversa); o arquivo na pasta só quando o usuário pedir.
- **Capricho visual:** novas regras para todos os modos, resumidas com palavras próprias de skills públicas de design, visualização de dados, apresentações e infográficos (anthropics/skills frontend-design e pptx, anthropics/knowledge-work-plugins data-visualization, getsentry/skills presentation-creator e jimliu/baoyu-skills baoyu-infographic): a mensagem antes do formato, só dados reais, o gráfico certo para cada pergunta, arranjos de infográfico, direção visual das páginas e revisão antes de entregar. O roteiro de apresentações do Notebook ganhou variedade de slides e uma conferência final.

## 6.6.1 — Sem aviso de “Arquivo de chaves não encontrado”

- Em Provedores, o aviso só aparece quando o `apis.json` existe. Quem guarda as chaves nas próprias configurações (como na VPS) não vê mais o aviso vermelho.

## 6.6.0 — Extensão também para Chrome, Firefox e Safari

- **Quatro navegadores, uma base:** Edge, Chrome, Firefox e Safari usam o mesmo código (`extension/common`); só o manifesto muda (`server/lib/extensionBuild.js`). `npm run extension` gera as pastas em `extension/dist/`; `npm run extension:safari` gera o projeto do Xcode.
- **Baixar por navegador:** Configurações → Minha conta tem um botão para cada um (`GET /api/browser/extension.zip?browser=edge|chrome|firefox|safari`).
- **Firefox:** barra lateral; pede a permissão de acesso aos sites; ditado de voz pelo servidor (Whisper da Groq), já que o Firefox não tem reconhecimento de voz.
- **Safari:** abre numa janela própria (não há painel lateral) e baixa arquivos pelo painel (sem API de downloads). O projeto convertido compila no Xcode.
- **Botão Recolher** (ícone de painel) no topo do painel da Cazia. A barra superior “Cazia ×” é do próprio navegador e não pode ser removida por extensões.
- O servidor aceita as origens `moz-extension://` e `safari-web-extension://` (o acesso continua exigindo o login).

## 6.5.4 — Extensão do Edge com a cara da Cazia, mouse visível e interruptores

- **Visual igual ao programa:** mesmas cores e caixa de mensagem, com temas **claro e escuro** (botão no topo; o claro é o padrão).
- **Barra da mensagem:** seletor de modelo (e de esforço) junto da caixa de texto; botões redondos de enviar (seta) e parar (quadrado); **três pontinhos** com “Anexar arquivo” e o modo de autorização (Perguntar / Automático); **ditado por voz** em português.
- **Mouse visível:** um cursor anima até o elemento antes de clicar, digitar ou passar o mouse. Novas formas de agir: `click` por coordenadas x,y e `hover` (passar o mouse para abrir menus).
- **Correção:** interruptores e caixas de marcar com o campo escondido (como o liga/desliga de Provedores) não apareciam para a Cazia; agora aparecem com o nome do item ao lado e podem ser clicados.

## 6.5.3 — Esforço de raciocínio na extensão do Edge

- Seletor de **Esforço** ao lado do modelo no painel da extensão (só aparece nos modelos que aceitam; fica salvo por modelo). `GET /api/browser/models` devolve os níveis.

## 6.5.2 — Correção: ChatGPT na extensão não usava as ferramentas

- O prompt-base do ChatGPT mandava “responder só com texto”, o que anulava as ferramentas do navegador (a resposta era “não consigo ver o site”). Agora a extensão usa um prompt próprio.

## 6.5.1 — Modelos da assinatura (ChatGPT) na extensão do Edge

- **Contas do ChatGPT agora aparecem e funcionam na extensão:** como não recebem chamada de ferramentas, escrevem a ação em texto (`<tool_call>`) e o servidor a converte. Um passo por vez, então é um pouco mais lento e menos preciso que os modelos de API.

## 6.5.0 — Extensão da Cazia para o Edge

- **Extensão para o Edge/Chrome** (pasta `extension/edge`, também em Configurações → Minha conta → “Baixar a extensão”): painel lateral que conversa com a Cazia enquanto você usa outros sites, sem trocar de página.
- **Controle do navegador:** navegar, clicar, digitar, escolher opções, preencher formulários, ler tabelas, painéis e relatórios, e tarefas de várias etapas.
- **Abas:** listar, abrir, trocar e fechar abas.
- **Sites autenticados:** a Cazia age nas páginas em que você já está conectado, só nos sites que você liberar (sempre ou só naquela conversa).
- **Download e upload** sempre pedem a sua autorização; senhas, cartões e códigos nunca são digitados pela Cazia; em “Perguntar”, enviar, comprar e apagar também pedem confirmação.
- **Servidor:** `POST /api/browser/step` (um passo do agente, com modelos de reserva), `GET /api/browser/models` e `GET /api/browser/extension.zip`. Exige o modo Agente liberado.

## 6.4.1 — Padrões de ordem e reserva, e download de arquivos

- **Ordem e reservas padrão:** “Minha ordem” e os modelos de reserva também têm padrão do administrador (em Padrões dos usuários), usado por quem não montou a própria lista.
- **Links de arquivos nas respostas do Agente** agora baixam o arquivo ao clicar (Ctrl/⌘ + clique abre no visualizador; se o download falhar, abre nele).

## 6.4.0 — Várias contas, padrões do administrador e configurações compactas

- **Autonomia do Agente começa em Automático** para todos. Quem escolher outra continua com a sua escolha.
- **Padrões dos usuários** (Configurações → Sistema, só administrador): autonomia do Agente, tema, estratégia do Automático e economia de tokens para quem ainda não escolheu. Cada usuário muda o que quiser; em Economia de tokens há “Voltar ao padrão”.
- **Várias contas no mesmo aparelho:** o menu da foto, no canto inferior esquerdo, lista as outras contas para trocar com um clique (sem digitar a senha) e tem “Adicionar outra conta”. Sair da conta passa para a próxima, ou volta ao login se não houver outra.
- **Minha conta** mostra e permite editar nome e **e-mail**, mostra usuário e permissões, lista as contas do aparelho e tem “Adicionar outra conta” e “Sair desta conta”.
- **Configurações mais compactas:** menu lateral mais estreito, só com os nomes, e menos espaço entre os blocos.

## 6.3.0 — Modelos de reserva e falhas

- **Modelos de reserva:** se o modelo escolhido não responde (limite de uso, sem saldo, fora do ar ou resposta vazia), a Cazia passa sozinha para a 1ª, 2ª e 3ª reserva. Cada usuário define as suas em Configurações → Automático e inteligência; sem escolher, vale o **padrão do administrador** (definido na mesma tela). A resposta mostra “Reserva →”. No modo **Automático** a troca já existia e agora também cobre resposta vazia e pula provedores em que o usuário atingiu o limite.
- **Troca imediata:** limite do dia e falta de saldo não esperam mais 10 s de tentativas antes de trocar de modelo.
- **Registro de falhas:** atualizações bem-sucedidas deixam de aparecer como falha.

## 6.2.1 — Painel de uso no fuso certo

- O **Painel dos usuários** agora mostra horas e dias no **fuso do seu navegador** (ex.: Brasília). Antes usava o relógio do servidor, que na VPS está em UTC (+3 h), então o consumo aparecia deslocado (um uso às 10h aparecia às 13h). O fuso usado aparece ao lado do título do gráfico.

## 6.2.0 — Várias conversas ao mesmo tempo e painel de consumo dos usuários

- **Várias conversas respondendo em segundo plano**: dá para enviar uma mensagem, abrir outra conversa e enviar nela também (até 4 ao mesmo tempo); a primeira continua respondendo e a resposta é guardada. Na lista da esquerda, a conversa que ainda está respondendo mostra um **ícone girando** e o texto “Respondendo…” (ou “Aguardando sua permissão…” no modo Agente); quando termina com outra conversa aberta, aparece um **ponto verde** e um aviso “Resposta pronta em …” até você abrir a conversa. Fechar ou recarregar a página com respostas em andamento pede confirmação.

- **Configurações → Uso → Painel dos usuários** (só administradores): consumo de cada pessoa **hora a hora** num dia ou em vários dias (Hoje, Ontem, 7, 30 e 90 dias, ou datas à escolha; setas para avançar e voltar o período; por hora até 14 dias, depois por dia).
- Gráfico de **barras empilhadas por usuário** (tokens, respostas ou custo estimado), com dica ao passar o mouse, marcação do pico e legenda para esconder pessoas.
- Cartões com **comparação com o período anterior**, usuários ativos e hora de pico; **ranking** com mini-gráfico de tendência, parte do total, modelo mais usado, última atividade e barra do limite de hoje (clique numa linha para ver só aquela pessoa); **mapa de atividade** por dia da semana e hora; modelos mais usados; **exportar em CSV**; atualiza sozinho a cada minuto quando o período inclui hoje.
- A visão antiga (modelos, preços e limites) continua na aba **Modelos, preços e limites**.

## 6.1.0 — Notebook: apresentações, mapa mental, infográfico e resumo no padrão profissional

- **Apresentações com componentes**: os slides aceitam blocos `kpis` (números em destaque, um cartão escuro), `barras` (comparação e progresso), `passos` (processo) e `roteiro` (agenda numerada), mais as linhas `eixo:` (faixa acima do título) e `fonte:` (rodapé) e divisores de seção `# 01 | Nome` com numeral grande. Aparecem igual na tela, no PDF/HTML e no PowerPoint.
- **Estúdio do Notebook**: a Apresentação agora pede 10 a 16 slides com títulos que são a conclusão, roteiro, divisores, números reais das fontes e fonte em cada slide. Divisor colado ao slide seguinte é separado sozinho.
- **Mapa mental interativo**: árvore da esquerda para a direita, colorida por ramo, que abre e fecha ao clicar, com zoom, arrastar, Abrir tudo/Fechar e download em PNG ou SVG (como o do NotebookLM). Novo tipo de artefato `arvore`; o Mapa mental do Notebook passa a usá-lo.
- **Infográfico**: barras de progresso (`- Nome | 93%`), setas entre as etapas e um roteiro de criação com destaque, números, progresso, etapas, cartões e atenção.
- **Resumo executivo**: frase única de conclusão, tabela de números-chave, situação atual, riscos com ação sugerida e próximos passos.
- Correção: um bloco de componente dentro de um artefato (que usa ```) não fecha mais o artefato antes da hora.

## 6.0.2 — Atualizar instala dependências que faltam

- O botão **Atualizar** pulava a instalação quando a lista de dependências não mudava, mesmo que alguma não estivesse instalada no computador (ex.: o `qrcode` da 5.18). Agora ele confere o `node_modules` e instala o que faltar, também ao voltar para a versão anterior.

## 6.0.1 — Gráficos mais profissionais e respostas no padrão de qualidade

- **Gráficos de barras** agora mostram o valor em cima de cada barra, pintam em escala (claro → escuro) quando há uma série só, têm cantos arredondados, subtítulo e, com `"resumo": true`, cartões com menor valor, maior valor e soma acima do gráfico. Série com `"tracejado": true` vira linha de referência para comparar.
- **Gráfico interativo em vez de imagem**: com Executar código ligado, o modelo usava Python (imagem PNG) até para gráficos simples. Agora gráficos de dados conhecidos vão no bloco interativo da Cazia; Python fica para contas, planilhas e muitos dados.
- **Artefato quando o usuário pede**: páginas interativas pedidas (simulador, calculadora, explorar coeficientes) saem como artefato, nunca como "abra o arquivo no navegador", e seguem um padrão de qualidade (fórmula ao vivo, valor de cada controle, referência tracejada, exemplos prontos e números de resumo).
- **Respostas mais limpas**: depois de um gráfico ou artefato, de 1 a 3 frases sobre o que ele mostra, sem tabelas de "melhorias aplicadas" nem listas de arquivos.

## 6.0.0 — Notebook (estilo NotebookLM), artefatos com identidade profissional e pasta renovada

- **Notebook** (novo item no menu à esquerda): junte PDFs (inclusive digitalizados), Word, Excel, PowerPoint, imagens, links e textos colados. Três painéis: **Fontes**, **Conversa** e **Estúdio** (abas no celular).
  - A **Conversa** responde só com base nas fontes marcadas, com **citações numeradas**: passe o mouse (ou toque) num número para ver o trecho exato da fonte. Respostas podem virar fonte ("Salvar como fonte").
  - **Visão geral** automática: título, resumo das fontes e perguntas sugeridas.
  - **Estúdio**: Resumo em áudio, Mapa mental, Infográfico, Apresentação, Resumo executivo, Guia de estudo, Perguntas frequentes, Linha do tempo, Questionário e Cartões de estudo. O lápis em cada botão permite dizer o foco e escolher as cores; os materiais abrem no painel de artefatos (editar, temas e baixar em Word, PowerPoint, PDF…).
  - **Resumo em áudio** com dois apresentadores (Ana e Bruno), nos formatos conversa aprofundada, resumo rápido, debate ou análise crítica, e três durações. Usa as vozes neurais do Google Gemini; se a cota acabar, passa para a voz por API ou as vozes do Mac; sem nenhuma, o navegador lê o roteiro. Player com transcrição acompanhando a fala e botão para baixar o áudio (WAV).
  - Se o modelo recusar por tamanho (planos gratuitos com limite por minuto), tenta de novo com menos texto das fontes.
- **Páginas HTML criadas pela IA viram artefato**: quando uma resposta salva um `.html` na pasta da conversa (Executar código, Trabalho ou Agente), ele aparece como cartão e **abre no painel ao terminar a resposta**.
- **Artefatos com visual profissional**: documentos com capa em faixa colorida, subtítulo, títulos com fio, tabelas arredondadas e, no PDF, rodapé com o título e "Página X de Y"; apresentações com capa ilustrada, fio de destaque nos títulos e rodapé com título e número do slide (também no PowerPoint); diagramas Mermaid nas cores do tema escolhido.
- **Painel de artefatos**: arraste a borda esquerda para mudar a largura (duplo clique volta ao padrão); páginas HTML com prévia em **computador, tablet e celular** e botão para abrir numa aba nova.
- **Pasta da conversa renovada**: ícones coloridos por tipo, miniaturas das imagens, tipo, tamanho e data de cada arquivo, busca e exibição em **lista ou grade** (a grade mostra os mais recentes primeiro).
- **Topo sem sobreposição**: modelo e título à esquerda, modos no centro e botões à direita, em colunas; com o painel aberto o topo se compacta (só ícones). As descrições dos modos saíram da tela e aparecem só ao passar o mouse.

## 5.18.0 — Executar código também no Linux (VPS), JavaScript, botão Executar e QR code do ChatGPT

- **Executar código no Linux**: isolamento com o **bubblewrap**. O programa só vê `/usr`, a pasta da conversa e um `/tmp` vazio; não vê `/home`, a Cazia, `apis.json`, `users.json`, `data/` nem `~/.ssh`; roda sem rede e não pode criar outro isolamento. Vale para o botão Código e para os comandos do Agente. No Ubuntu 24.04 precisa de um perfil do AppArmor (veja o README).
- **JavaScript** além de Python no botão Código (ferramenta `run_javascript`, Node sem internet).
- **Botão Executar** nos blocos de Python e JavaScript das respostas: roda na pasta da conversa e mostra saída, erros, gráficos e arquivos criados logo abaixo do bloco; Parar interrompe.
- **Permissão Código** por usuário em Configurações → Usuários (padrão: liberado).
- **QR code** no login por código do ChatGPT: aponte a câmera do celular para abrir `auth.openai.com/codex/device`.

## 5.17.3 — seletor de modelos mais limpo, com Ordenar e Filtro

- **Seletor de modelos reorganizado**: abaixo da busca ficam só dois botões, **Ordenar** e **Filtro**. Os links do rodapé viraram uma linha só.
- **Ordenar**: mais/menos inteligente, maior/menor custo-benefício, menor/maior custo, mais rápido/mais lento, mais tokens restantes e nome. Inteligência, custo-benefício e menor custo usam a mesma conta do Automático; modelos sem a informação vão para o fim e os instáveis ou sem cota ficam por último.
- **Filtro**: nível (Qualquer, Máximo, Equilibrado, Rápido), onde roda (Todos, Local, Remoto), provedor e ocultar modelos com falha. O botão mostra quantos filtros estão ativos.
- **Velocidade dos modelos**: lida da Artificial Analysis (tokens por segundo) na próxima atualização das notas; sem esse dado, é estimada pelo nível do modelo (marcada com ≈).

## 5.17.2 — Configurações no celular, cadastro com e-mail e Personalização dentro das Configurações

- **Configurações no celular corrigidas**: os grupos da lista não cortam mais itens (Economia de tokens, Minhas contas, Usuários, Conectores, Erros, Sobre aparecem inteiros). Caminhos longos e a tabela de Uso não alargam mais a página.
- **Seta para voltar no canto esquerdo** no lugar do X: na lista, sai das Configurações; dentro de uma seção (celular), volta para a lista. Esc continua fechando.
- **Personalização e memória abre dentro das Configurações**, como as outras seções (Instruções, Memória e Voz), em vez de uma janela à parte.
- **Cadastro pela tela de login mais claro**: com os pedidos de acesso ligados, aparece o botão **Criar conta** logo abaixo de Entrar. Desligados, a tela explica que é preciso um convite.
- **E-mail no cadastro**: convite e pedido de acesso pedem e-mail (obrigatório e único); ele aparece em Usuários e nos pedidos pendentes. O administrador também pode informar o e-mail ao criar um usuário.

## 5.17.1 — atualizar pelo botão reinicia sozinho também no Linux (VPS)

- **Na VPS (systemd), o botão Atualizar reinicia sozinho** no fim, como no Mac com o serviço: o programa sai e o systemd sobe a versão nova (precisa de `Restart=on-failure` ou `Restart=always` no serviço, que já é o caso da VPS). A página recarrega sozinha na versão nova.
- **Configurações → Sobre mostra a versão que está rodando** e avisa quando outra já foi instalada mas falta reiniciar, com o botão **Reiniciar agora** (quando o programa roda como serviço).
- Mensagem de reinício corrigida: no Linux não fala mais em `start.command` nem no instalador do macOS.

## 5.17.0 — convites, pedidos de acesso, limites de uso e ranking do Automático corrigido

- **Convidar pessoas** (Configurações → Usuários): “Criar convite” gera um link com permissões, validade (1–30 dias) e número de usos (1–50). O link aparece uma vez só; a pessoa escolhe usuário e senha e já entra. Convites ativos, expirados, esgotados e revogados, com **Revogar**. Só o hash do link fica guardado.
- **Pedidos de acesso** (opcional, desligado por padrão): “Pedir acesso” na tela de login, com proteção contra spam (3 por IP por dia, até 20 pendentes, campo escondido contra robôs, tempo mínimo). O administrador aprova escolhendo o perfil ou recusa; um número vermelho no ícone de Configurações avisa. Pedidos expiram em 14 dias.
- **Perfil padrão de novos usuários**: provedores, Agente, Trabalho (agora separado do Agente), contas próprias e limites. Novos usuários nunca são administradores sem você marcar.
- **Limites de uso** por usuário: mensagens/dia, tokens/dia e custo estimado/mês. Valem para conversas, agendamentos e subagentes; contas próprias não contam; administradores não têm limite. Configurações → Uso mostra o consumo com barra.
- **Ranking do Automático corrigido** (`src/ranking.js`, o mesmo no servidor e no seletor de modelos): grátis contam como custo 0,0001 e ficam no topo do Custo-benefício (ex.: GPT-6 Astra do FreeModel); a assinatura do ChatGPT conta como 0,05 (ajustável); pagos sem preço vão para o fim no Custo-benefício e no Econômico; notas estimadas valem 10% menos; instáveis ou sem cota vão para o fim. A prévia mostra a conta (“57 ÷ 0,0001”) e a tabela de notas ganhou a coluna **Custo-benefício**. Mais provedores reconhecidos como grátis (Groq, Google AI Studio, FreeModel, Ollama, endereços locais, `:free` do OpenRouter).
- **Modo Programador removido**: ficam Chat, Trabalho e Agente, centralizados no topo. Conversas antigas no Programador abrem como Chat (pedir código no Chat continua funcionando, e “Aplicar na pasta” segue disponível).
- Instalador do serviço do macOS: espera o serviço antigo sair antes de reinstalar (corrige “Bootstrap failed: 5”).

## 5.16.0 — botão Atualizar, serviço com vigia e link temporário que não muda

- **Atualizar pelo botão** (Configurações → Sobre → Atualizações, só administradores): verifica o GitHub, mostra as novidades e atualiza com um clique. Baixa a versão nova, instala as dependências se elas mudaram, compila, roda os testes e reinicia, com as etapas na tela; a página recarrega sozinha na versão nova. Verifica sozinho uma vez por dia; um ponto vermelho no ícone de Configurações avisa.
  - **Volta sozinho para a versão anterior** se a instalação, a compilação ou os testes falharem, ou se a versão nova cair 3 vezes seguidas em menos de 2 minutos depois de reiniciar. O erro fica em Configurações → Erros (novo tipo “Atualizações”).
  - **Não atualiza** com alterações locais nos arquivos do programa (mostra a lista), fora do branch main ou no meio de uma resposta de IA (opção “Esperar terminar e atualizar”).
- **Serviço do macOS com vigia** (`zsh scripts/instalar-servico.sh`, uma vez): a Cazia sobe sozinha ao entrar na conta, volta se cair e reinicia sozinha depois de atualizar. Para tirar: `scripts/remover-servico.sh`.
- **O link temporário (trycloudflare) não muda mais quando o programa reinicia**: o túnel roda separado e é reaproveitado. Se ele cair, abre outro em até 30 s e publica o novo endereço. Configurações → Geral mostra há quanto tempo o link está ativo.

## 5.15.0 — barra lateral organizada, tema claro novo, endereço fixo, modelos grátis como R$ 0 e quanto resta de cada modelo

- **Barra lateral reorganizada**, como no ChatGPT e no Claude:
  - atalhos no topo: Nova conversa, **Procurar**, **Artefatos**, **Agendamentos** e Assistentes e skills;
  - **Fixados**: projetos e conversas fixados, sempre no topo;
  - **Projetos**: cada projeto é uma pasta que abre com as suas conversas; no “…” da pasta: Fixar/Desafixar, Nova conversa, Instruções e arquivos;
  - **Recentes**: as conversas fora de projetos, por data (o ícone ao lado mostra as arquivadas);
  - as seções recolhem com um clique, e o navegador lembra.
- **Procurar**: janela que busca no título e no conteúdo de todas as conversas, inclusive as arquivadas (setas e Enter para abrir).
- **Artefatos**: todos os artefatos criados nas conversas (páginas, documentos, planilhas, gráficos…), com filtro por nome e por tipo. Clicar abre a conversa com o artefato ao lado.
- **Tema claro novo**: fundo quase branco (bege bem claro) e texto quase preto, com contraste alto em todo o programa.
- **Endereço fixo deste computador: https://cazialocal.casaganza.com.br** (túnel nomeado da Cloudflare). O programa aceita esse endereço, mostra-o em Configurações → Geral → Acesso de qualquer lugar e o publica no site do GitHub no lugar do endereço provisório. Trocar: `CASA_PUBLIC_URL`.

- **Modelos grátis aparecem como “R$ 0”** no seletor e em Configurações → Automático e inteligência (FreeLLM API, Google AI Studio, Groq, FreeModel, Ollama, modelos :free do OpenRouter e qualquer modelo com preço zero na lista do provedor). Os demais seguem com o preço da Artificial Analysis. A cobrança de cada provedor continua ajustável em Provedores → Cobrança.
- **Coluna “Restante”** na tabela de notas (Automático e inteligência): barra com quanto ainda resta da cota de cada modelo, verde, amarela ou vermelha. Passe o mouse para ver os detalhes. As fontes são:
  - **ChatGPT**: o uso da assinatura de cada conta (janela de 5 horas e semanal, com o horário em que renova), lido pelo Codex;
  - **Groq, Cerebras, Mistral e outros** que mandam cabeçalhos `x-ratelimit-*`: pedidos por dia e tokens por minuto restantes, atualizados a cada resposta;
  - **OpenRouter**: a cota diária dos modelos grátis (50 pedidos por dia, ou 1000 para quem já comprou créditos), contada pela Cazia, ou o crédito restante da chave;
  - quando o provedor recusa por limite (erro 429), o modelo fica em 0% até liberar;
  - quando o provedor não informa nada (Google, FreeLLM API…), aparece quantos pedidos foram feitos hoje.

## 5.14.0 — contas particulares, arquivos citados com @ corrigidos, visualizador de arquivos e nova barra de mensagem

- **Minhas contas** (Configurações → Minhas contas, para todos os usuários): cada usuário conecta a própria conta do ChatGPT (login da assinatura) ou a própria chave de API (OpenAI, Anthropic, Gemini, OpenRouter, Groq, DeepSeek, Mistral… ou outra compatível com OpenAI, só https público). A chave é testada antes de salvar. Os modelos dessas contas aparecem só para o dono; o dono renomeia, desativa, troca a chave, entra ou sai do ChatGPT e remove. **Administradores veem e usam todas** as contas particulares e podem desativá-las ou removê-las. Até 10 contas por usuário.

- **Correção: arquivos citados com @** (PDF, Word, Excel, PowerPoint) chegavam ao modelo como “[object Object]”. Agora vai o texto do arquivo. No Agente e no Trabalho, `read_file` também lê os arquivos da pasta de referência (antes dava “Arquivo não encontrado”), inclusive com o ChatGPT.
- **Aba Arquivos → Referência**: botão “Adicionar arquivos” (arquivos soltos, citáveis com @) e a lista dos anexos da conversa.
- **Registro de falhas**: ferramentas que falham (arquivo não encontrado, comando com erro…) entram em Configurações → Erros, no novo tipo “Ferramentas”.
- **Abrir arquivos na Cazia, como artefato**, em todos os modos: PDF, imagens, planilhas com abas, Word e PowerPoint (texto), HTML isolado, Markdown, CSV e código. Vale para a Saída, a Referência, os anexos e os links de arquivos nas respostas.
- **Modos no topo** (Chat, Trabalho, Programador, Agente), antes da escolha do modelo. No celular, só os ícones.
- **Clipe único**: Anexar virou só o ícone do clipe, com um menu para arquivos do computador, Google Drive (seletor ou link) e pasta de referência (os botões “Drive” e “Pasta” saíram da barra).
- **Barra de mensagem**: Internet, Pesquisa profunda, Executar código e Conectores foram para o menu “…” à esquerda (o que estiver ligado aparece como ícone). À direita, só ícones, nesta ordem: conversar por voz, falar, ditado e enviar. **A Internet vem ligada por padrão.**
- **Custo dos modelos pela Artificial Analysis**: o seletor mostra o preço em US$ por milhão de tokens da Artificial Analysis (mistura 3:1), sem “grátis” nem “assinatura”; “US$ ?” quando ela não tem o preço. “Menor custo” ordena por esse preço.

## 5.13.0 — Google Drive por usuário e janela do @

- **Google Drive** (botão “Drive” em todos os modos): “Escolher do Google Drive” abre o seletor oficial do Google com a conta de cada usuário (permissão drive.file: só os arquivos escolhidos; o acesso fica no navegador). Documentos, Planilhas e Apresentações do Google chegam como .docx, .xlsx e .pptx. Também dá para colar o link de um arquivo compartilhado. O administrador liga o seletor em Configurações → Geral → Google Drive.
- **@ abre uma janela de sugestões** com os documentos que podem ser citados: pasta de referência, pasta do Agente e anexos da conversa; sem nada para citar, oferece adicionar uma pasta ou anexar.
- **Pasta de referência em todos os modos**, inclusive o Chat.
- **Aba Arquivos em todos os modos**, com duas subabas: **Referência** (a pasta adicionada, só leitura, com prévia e download) e **Saída** (arquivos gerados pela IA: Agente, Trabalho, gráficos do botão Código). Abre sozinha ao adicionar uma pasta e vai para Saída quando surgem arquivos novos.

## 5.12.0 — código no Chat, skills do GitHub, economia de tokens e pasta de referência

- **Executar código** no Chat e no Programador (botão “Código”): o modelo roda Python com numpy, pandas, matplotlib e openpyxl no sandbox do macOS, sem internet e sem acesso às suas pastas. Gráficos aparecem na resposta. Funciona também com o ChatGPT. Instalação do Python: `npm run setup:python`. Opção geral em Configurações → Geral.
- **Skills do GitHub** (administrador): em Assistentes e skills → Skills, cole `dono/repositório@skill` ou um link; aparece uma prévia (estrelas, instruções, textos de referência) e só os textos escolhidos são instalados. Scripts nunca são baixados.
- **Economia de tokens** (Configurações → Economia de tokens, por usuário): histórico curto, compactar mensagens antigas, trechos relevantes de anexos grandes, instruções enxutas, respostas concisas, saídas de ferramentas curtas e estimativa de tokens no campo de mensagem. Num teste com um anexo de 131 mil caracteres, a mensagem caiu de 11 mil para menos de mil tokens.
- **Pasta de referência** nos modos Trabalho, Programador e Agente (botão “Pasta”): envie uma pasta (ou, administrador, use uma do computador) e cite arquivos com **@nome**; o conteúdo vai junto da mensagem. Só leitura.
- Testes: 113.

## 5.11.0 — modelo Automático e índice de inteligência

- **Modelo Automático** no topo do seletor, com 4 estratégias: **Custo-benefício** (índice ÷ custo; grátis conta com custo mínimo), **Maior inteligência**, **Econômico** (menor custo e, entre iguais, o mais inteligente) e **Minha ordem** (montada por cada usuário). Modelos com falha ficam de fora e os instáveis vão para o fim. Se o escolhido falhar antes de responder, passa sozinho para o próximo (até 6). A resposta mostra “Automático · estratégia → modelo” e o que foi tentado antes.
- **Índice de inteligência** em cada modelo (“IA 61”), da API gratuita da Artificial Analysis, atualizado uma vez por dia e guardado só neste computador. Sem chave ou sem correspondência, a nota é estimada pelo nome (“≈”). O administrador pode corrigir a nota de qualquer modelo.
- **Custo** em cada modelo: grátis, assinatura ou US$ por milhão de tokens. Nova opção **Cobrança** por provedor (automático, grátis, assinatura, pago).
- Seletor: **Ordenar** por nome, inteligência, custo-benefício ou menor custo; o filtro de nível passa a usar o índice. No celular a lista ocupa quase a tela toda.
- Nova seção **Configurações → Automático e inteligência**: prévia da ordem de cada estratégia, “Minha ordem” e (admin) a chave e os dados da Artificial Analysis.
- Testes: 108.

## 5.10.0 — celular, menu recolhível, foto de perfil e Configurações em tela cheia

- **Menu lateral recolhível** (botão no topo do menu ou ⌘/Ctrl+B): fica só com ícones (nova conversa, buscar, assistentes, foto e Configurações). A escolha fica salva.
- **Canto inferior esquerdo**: sua foto, seu nome e o botão Configurações. Tocar na foto abre o menu (Minha conta, Personalização, Configurações, Ajuda, tema, Sair) com a situação dos provedores. A chave de senha saiu daí.
- **Foto de perfil**: Configurações → Minha conta. A imagem é recortada em quadrado e reduzida no próprio aparelho; aparece no menu e nas suas mensagens.
- **Trocar senha** agora fica em Configurações → Minha conta.
- **Configurações em tela cheia** com menu de seções na lateral (Você, Sistema, Atividade). No celular, primeiro a lista de seções e depois cada seção, como nos Ajustes do iPhone.
- **iPhone e celulares**: respeita a Dynamic Island e a barra inferior; a tela acompanha o teclado; campos com letra de 16 px (sem zoom ao tocar); texto das respostas maior; botões maiores; lista de modelos abre de baixo para cima; ações das mensagens sempre visíveis em telas de toque; arrastar da borda esquerda abre o menu; modo app ao adicionar à tela de início.
- Ajuda atualizada.

## 5.9.0 — modo Trabalho, “Aplicar na pasta” e dica do modo

Fase 4 do plano (inspirada no Cowork e no fluxo de revisão de mudanças dos editores com IA).

- **Modo Trabalho** (estilo Cowork): a IA trabalha com seus documentos numa pasta e entrega Word, Excel, PowerPoint e PDF prontos, além de organizar e renomear arquivos. Não tem terminal (o comando não aparece nem para o modelo) e fala sem jargão. Usa a autonomia, o Desfazer, o AGENTS.md e a pasta do computador do Agente. Liberado para quem tem o Agente.
- **Programador → “Aplicar na pasta”**: grava os arquivos de uma resposta na pasta da conversa. Antes mostra cada arquivo como novo, alterado (linhas +/− com o diff) ou igual, e você escolhe quais aplicar. A pasta é guardada antes, e o botão Desfazer volta tudo.
- **Dica do modo** abaixo da caixa de mensagem, com “Saiba mais” que abre a Ajuda no tópico certo.
- Na tela inicial, o cartão “Trabalhar com documentos” abre o modo Trabalho.
- Ajuda atualizada. Testes: 104 no total.

## 5.8.0 — subagentes, skills sob demanda, raciocínio do DeepSeek e resumo automático

Fase 3 do plano (padrões do Claude Code e da API do DeepSeek).

- **Subagentes** (ferramenta `delegate`): o Agente pode delegar investigações a subagentes com contexto próprio e só ferramentas de leitura; cada um devolve um resumo. Vários na mesma etapa rodam em paralelo. Subagentes não alteram arquivos nem criam outros subagentes. Funciona com os provedores de API e com o ChatGPT (o subagente é outra sessão do Codex em modo Plano).
- **Skills sob demanda** (ferramenta `load_skill`): o Agente vê o catálogo das suas skills (nome e descrição) e carrega as instruções completas só quando a tarefa combina.
- **DeepSeek e modelos com `reasoning_content`**: o raciocínio volta ao modelo nas rodadas com ferramentas, como a API exige (antes dava erro 400 no modo Agente).
- **Resumo automático do contexto**: em tarefas longas, quando o trabalho passa de ~60% do limite do modelo, as etapas antigas viram um resumo (sem separar chamadas de ferramentas dos resultados). A resposta avisa quando isso acontece.
- Ações interrompidas no meio de uma rodada recebem resposta “Interrompido.”, para a conversa com o modelo continuar válida.
- Ajuda atualizada. Testes: 101 no total.

## 5.7.0 — AGENTS.md, lista de tarefas ao vivo e pasta do computador

Fase 2 do plano (padrões do Codex, Claude Code e Claude Cowork).

- **AGENTS.md**: o Agente lê o `AGENTS.md` da raiz da pasta em toda resposta (regras do projeto: como rodar, testar, convenções). AGENTS.md de subpastas são indicados para ele ler antes de mexer nelas. Quando você pede para ele lembrar algo do projeto, ele registra no arquivo. Botão **AGENTS.md** no painel Arquivos (com modelo para começar).
- **Minhas instruções** (AGENTS.md pessoal): regras suas para o Agente em todas as conversas; as da pasta têm prioridade.
- **Lista de tarefas ao vivo**: ferramenta `update_todos`; a resposta mostra o que já foi feito, o que está em andamento e o que falta, com barra de progresso. Funciona também com o ChatGPT.
- **Usar uma pasta do computador** (estilo Cowork, só administradores): painel Arquivos → “Usar pasta do computador”. O Agente trabalha nos arquivos reais da pasta, avisado de que são seus; os comandos continuam no sandbox (só escrevem nela, sem ler o resto da pasta pessoal) e o HOME/TMP do sandbox ficam na pasta interna da conversa. Bloqueados: pasta pessoal inteira, Mesa/Documentos/Downloads inteiros, pastas ocultas, Biblioteca (exceto Google Drive/iCloud) e qualquer pasta que contenha a Cazia ou os dados dela. Apagar a conversa nunca apaga a pasta.
- Checkpoints: guardam a pasta de origem e recusam ser aplicados em outra; até 1 GB por conversa. Respostas em pastas maiores que 200 MB avisam que não há “Desfazer”.
- Ajuda atualizada com os novos recursos. Testes: 97 no total.

## 5.6.0 — Agente com autonomia, modo Plano, desfazer e central de ajuda

Fase 1 do plano inspirado em Claude Code, Codex e Gemini CLI.

- **Autonomia do Agente** (seletor ao lado dos modos): **Planejar** (só leitura), **Perguntar** (padrão) e **Automático**. No nível Perguntar, executar comandos, apagar e baixar arquivos mostram um cartão **Permitir / Permitir sempre nesta resposta / Negar**. Ações negadas aparecem riscadas e o modelo é avisado para seguir por outro caminho. Funciona com os provedores de API e com o ChatGPT (o servidor MCP consulta a Cazia por um portão local protegido por token).
- **Modo Plano**: o Agente recebe só ferramentas de leitura e entrega objetivo, passos, riscos e como testar. O botão **Executar plano** troca para Perguntar e manda seguir o plano.
- **Checkpoints e “Desfazer alterações”**: antes de cada resposta do Agente, a pasta de trabalho é copiada (sem node_modules, .venv e .git; até 200 MB; os 20 mais recentes). Desfazer volta a pasta para antes daquela resposta e guarda o estado atual, para dar para refazer.
- **Central de ajuda** (botão “?” no topo, ⌘/Ctrl + / ou paleta de comandos): explica modos, autonomia, ferramentas do Agente, internet e pesquisa, outros recursos e atalhos, com busca.
- Testes: 93 no total.

## 5.5.0 — várias contas do ChatGPT, mais contraste e o nome Cazia em tudo

- **Várias contas do ChatGPT**: em Configurações → Provedores → "Adicionar provedor…" → **Outra conta do ChatGPT**. Cada conta tem nome próprio, login próprio (pasta `~/.casagpt/codex-home-<id>`) e aparece como um provedor separado na lista de modelos; entrar ou sair numa não mexe nas outras. Também dá para liberar contas diferentes para usuários diferentes (Usuários → Provedores).
- **Mais contraste** (WCAG AA, mínimo 4,5:1 em todos os textos nos dois temas): textos secundários, verde e vermelho mais fortes no tema claro; letras pequenas aumentadas; blocos de código com letra maior e cores de realce próprias para o tema claro.
- O nome **Cazia** em todo lugar: repositório, site, arquivos baixados, identificação do servidor e do agente.
- Revisão geral: cancelar a troca de conta do ChatGPT agora devolve o login anterior (antes a conta ficava desconectada); os modelos aparecem logo após entrar; um erro ao abrir o login não derruba mais o servidor; a sugestão de outro modelo, quando um falha, respeita os provedores liberados para o usuário.
- Testes: 86 no total.

## 5.4.0 — provedores por usuário

- Configurações → **Usuários** → **Provedores**: o administrador escolhe quais provedores cada usuário pode usar (ou "Todos"). O usuário só vê os modelos desses provedores, e o servidor recusa pedidos a outros. Fica no `users.json` como `"provedores": ["groq", "google"]`; sem a lista, vale tudo. Administradores usam todos.
- Telas de login e do site com o nome Cazia.
- Testes: 84 no total.

## 5.3.2 — fundo do tema claro

- O fundo do tema claro passa a ser `#EEF1F7` (azul-acinzentado claro), com barra lateral um tom mais escuro e cartões brancos. O creme continua nos textos do tema escuro.

## 5.3.1 — tema claro como padrão, cor e logo ajustados

- O tema **claro** passa a ser o padrão (a escolha é guardada; trocar continua no botão de tema).
- Azul-noite agora é `#202C45`.
- Símbolo redesenhado: contorno branco da casa com a janela âmbar no centro.
- Tema escuro revisado: fundos em camadas mais distintas, bordas mais visíveis e textos secundários mais claros.

## 5.3.0 — nova identidade: Cazia

- O Casa GPT passa a se chamar **Cazia**: nome em toda a interface, nas instruções enviadas aos modelos, nas exportações, nos scripts de início e no manifesto do aplicativo. Pasta, repositório e variáveis `CASA_*` continuam iguais, para nada quebrar.
- Novo símbolo (casa com janela acesa) e novos ícones: favicon, ícone do celular e do aplicativo.
- Nova paleta: azul-noite `#1B2A4A`, creme `#FAF6EF` e âmbar `#F4C95D`, nos temas escuro e claro. Botões de destaque em âmbar.

## 5.2.1 — endereço de qualquer lugar no site, automático

- A tela do site (GitHub Pages) ganhou o botão **Abrir o Casa GPT de qualquer lugar**, que leva ao endereço do túnel (`public/acesso.json`).
- Sempre que o túnel ganha um endereço novo, o programa atualiza esse arquivo sozinho: faz um commit só dele e envia ao `main`; o site é republicado em cerca de 1 minuto. Desligar com `CASA_SITE_ADDRESS=0`. Manualmente: `npm run site:endereco`.

## 5.2.0 — mapas mentais e infográficos no nível do ChatGPT, PDF de verdade, vozes neurais

**Respostas mais completas**
- Instrução de qualidade enviada a todos os modelos: resposta completa e de especialista, sem inventar; em leis, cada inciso e parágrafo com a citação e a redação vigente; material de estudo ou trabalho vira artefato; revisão antes de responder. Com o mesmo modelo (GPT-6 Luna, esforço muito alto), "Crie um mapa mental do art. 37 da Constituição" passou de um diagrama Mermaid com rótulos curtos a um mapa de 7 páginas com 33 cartões, cada um com o inciso ou § de origem.

**Mapa mental** (novo artefato `mapa`)
- Desenho próprio, no estilo dos mapas do ChatGPT: centro, cartões coloridos com título, referência (inciso/§) e tópicos com negrito, linha de dica e rodapé com a fonte; uma página por ramo, com cores diferentes por página.
- Baixar em PDF (uma página por folha, do tamanho do mapa), PNG em alta resolução (zip quando há várias páginas), PowerPoint (uma página por slide), SVG e HTML.
- Mapas em Mermaid (`mindmap`) também passam a usar esse desenho.

**Infográfico** (novo artefato `infografico`)
- Faixa de título, blocos de números em destaque, etapas numeradas, citação em faixa, cartões e fonte; temas de cores; baixar em PDF, PNG e HTML; edição visual.

**PDF de verdade**
- Documentos, apresentações, planilhas, mapas e infográficos baixam como arquivo PDF gerado no servidor pelo Chrome/Edge do computador (texto selecionável, cores e páginas certas), sem a janela de impressão. Por segurança, o HTML é limpo antes (sem scripts, sem endereços externos e com a rede do Chrome bloqueada). Sem Chrome, volta à janela de impressão.

**Diagramas e slides**
- Diagramas Mermaid com tema claro, rótulos curtos e quebra de linha; o SVG baixado agora abre em qualquer programa (antes saía inválido por causa de `<br>`).
- Slides ajustam o tamanho da letra à quantidade de texto (menos espaço vazio, sem estourar).
- Planilhas: a IA coloca aspas em textos com vírgula e confere as linhas das fórmulas.

**Vozes**
- **30 vozes neurais do Google Gemini** (usa a chave do Google AI Studio já cadastrada), com descrição e botão para ouvir cada uma, e **7 jeitos de falar** (natural, calmo, animado, professor, narrador, jornalista, amigo).
- **Vozes do Mac** (Luciana, Eddy, Flo, Joana…) geradas pelo computador onde o Casa GPT roda, sem internet, tocando em qualquer aparelho.
- Continua havendo a voz por API (OpenAI e compatíveis) e a do navegador. Em Personalização → Voz: motor, voz, jeito de falar e velocidade; o modo automático escolhe a melhor disponível. A primeira frase é gerada separada, para a leitura começar mais rápido.

**Outros**
- Nomes de arquivo baixados não terminam mais com hífen cortado.
- Testes: 83 no total.

## 5.1.0 — artefatos editáveis e formatados, recuperação de erros e registro de erros

**Erros de modelos**
- **Conversa ajustada ao tamanho do modelo**: antes de enviar, o Casa GPT estima o tamanho da conversa e, se passar do limite do modelo (ex.: Groq · Allam 2 7B, com 4.096 tokens), corta trechos antigos longos, descarta as mensagens mais antigas, usa instruções curtas e, por último, corta a mensagem gigante. Se o provedor ainda reclamar ("Please reduce the length…", "request too large…"), encurta mais e tenta de novo (até 2 vezes). A resposta mostra uma nota quando houve ajuste.
- **Novas tentativas automáticas** em falhas passageiras (limite de uso, "temporarily rate-limited upstream", filtro de segurança fora do ar, "No worker", erro 5xx): espera alguns segundos e tenta de novo (até 2 vezes, respeitando o `Retry-After`). Não repete se a falha já demorou mais de 40 s nem se a resposta já começou.
- **Explicação em português** abaixo de cada erro (sem saldo, chave recusada, limite grátis, filtro fora do ar, conversa grande demais) e botão **Tentar com …**, que refaz a resposta com um modelo que respondeu há pouco.
- **Registro de erros** (`data/logs/erros.jsonl`): cada falha de modelo (com usuário, provedor, modelo, modo, tentativas e ajustes), erro do servidor e erro da interface vira uma linha JSON; chaves e senhas são mascaradas; o arquivo gira aos 5 MB. Configurações → **Erros** (administrador): lista com filtros e busca, os modelos que mais falharam em 7 dias, baixar e apagar.

**Artefatos**
- Novos tipos: **apresentação** (slides 16:9 com capa, navegação, miniaturas e modo **Apresentar** em tela cheia) e **planilha** (grade com fórmulas: `=B2*C2`, `=SOMA(D2:D9)`, `=MEDIA()`, `MIN`, `MAX`, `CONT`, `ARRED`, `SE`).
- **Temas de cores** (azul, verde, roxo, laranja, vinho, grafite, oceano) para documentos, apresentações e planilhas: a visualização é como papel/slide formatado e os arquivos baixados saem com as mesmas cores. A IA pode escolher o tema (`tema:`) e você troca no painel.
- **Edição visual** como no Claude: documentos e slides com barra de formatação (títulos, negrito, itálico, listas, destaque, tabela, link), sem precisar mexer em Markdown; planilhas célula a célula (com linhas e colunas novas); páginas HTML com **edição do texto direto na página** (os scripts ficam pausados e voltam ao salvar). Continua dando para editar o código/Markdown/CSV.
- **Baixar em vários formatos, já formatados**: documento → Word (.docx), PDF, HTML, PNG, Markdown; apresentação → PowerPoint (.pptx), PDF (um slide por página), HTML apresentável, PNG do slide; planilha → Excel (.xlsx, com fórmulas, cabeçalho colorido, filtros e coluna congelada), CSV, PDF, HTML, PNG; página → HTML, PDF, PNG; diagrama → SVG, PNG; gráfico → PNG, JSON. O PDF usa a janela de impressão do navegador ("Salvar como PDF").

**Outros**
- **Favicon** e ícones do Casa GPT (aba do navegador, tela inicial do celular) e manifesto para instalar como aplicativo.
- Testes: 77 no total.

## 5.0.0 — versão final: saúde dos modelos e revisão geral

**Modelos que não funcionam**
- **Saúde dos modelos**: o Casa GPT anota se cada modelo respondeu ou falhou (automaticamente, a cada conversa). Falhas permanentes (modelo removido pelo provedor, sem saldo, só disponível por outra API, chave inválida) escondem o modelo do seletor por 24 horas; limites de uso e lentidão só ganham o selo "instável". Modelos que responderam ganham ✓.
- Seletor: opção "Ocultar modelos com falha" (ligada por padrão) e botão **Testar todos os modelos…** (administrador), que manda uma mensagem curta a cada modelo e atualiza os selos. O ChatGPT não entra no teste (já foi conferido: os 8 modelos respondem).

**Correções da revisão geral**
- Servidor: não cai mais quando o Codex encerra antes de ler a mensagem; fechar a aba durante a leitura de anexos interrompe a geração; erros depois do início da resposta aparecem na conversa em vez de sumirem; cancelar e refazer o login do ChatGPT, ou desligar e religar o acesso remoto depressa, não deixa mais processos órfãos; envios simultâneos de arquivos a um projeto não se perdem; uma falha passageira ao ler o users.json (sincronização do Drive) não desconecta mais todo mundo; páginas com "%" no endereço passam a ser lidas.
- Segurança: a leitura de páginas pelo modelo bloqueia endereços IPv6 que escondem um IPv4 local (ex.: `[::ffff:127.0.0.1]`); o terminal do Modo Agente não cria mais links (que poderiam apontar para fora da pasta) e encerra processos deixados em segundo plano; anexos que não são imagem ou PDF são baixados, nunca abertos como página; imagens externas com endereço suspeito só aparecem com um clique; importação de skills por .zip limita o tamanho descompactado; o bloqueio por senhas erradas agora é por endereço e crescente, e não impede quem acerta a senha.
- Interface: editar um conector sem redigitar o segredo não o apaga mais; a conversa por voz não para sozinha depois de um silêncio ou de uma falha na voz, e avisa quando o navegador não reconhece fala; Enter duas vezes não cria duas conversas; editar uma mensagem antiga não leva junto os anexos e o rascunho da caixa de texto; abrir um assistente durante uma resposta não altera a conversa atual; o painel de artefatos não volta para "Código" a cada trecho recebido; os indicadores "Aguardando…" das Configurações não travam mais; o botão Enviar funciona com o ditado em andamento.
- Testes: 70 no total.

## 4.3.1 — voz mais natural

- **Voz neural opcional** (Configurações → Geral → Voz neural): síntese de fala por provedor com `/audio/speech` (OpenAI `gpt-4o-mini-tts`, que aceita tom e português do Brasil, ou `tts-1`). A fala é pedida por frases, com pré-carregamento, sem pausas entre elas; se o provedor falhar, volta sozinho para a voz do navegador.
- **Personalização → Voz** (para cada pessoa): motor (automático, neural ou navegador), escolha da voz do navegador, velocidade e botão "Ouvir exemplo". A escolha automática agora prefere vozes naturais/premium/Google.
- Testes: 66 no total.

## 4.3.0 — voz, uso e custo, agendamentos, projetos em pastas

- **Projetos como pastas**: na barra lateral cada projeto abre e fecha como uma pasta, com as conversas dele logo abaixo (como no ChatGPT e no Claude), botão + para começar uma conversa dentro do projeto e "Ver todas" quando passam de 8. A pasta do projeto da conversa aberta abre sozinha.
- **Respostas faladas** (botão Falar) e **Conversa por voz** contínua: você fala, uma pausa envia, a resposta é lida em voz alta (voz do navegador, nada sai do computador) e o microfone volta sozinho. Código, links e fórmulas não são lidos.
- **Uso e custo** (Configurações → Uso, para todos): respostas e tokens por modelo e por dia; o administrador informa o preço por milhão de tokens para ver o custo estimado. O ChatGPT pela conta aparece como assinatura.
- **Tarefas agendadas** (Configurações → Agendamentos, para todos): diárias, em dias da semana ou a cada N minutos; o resultado vai para uma conversa nova com a etiqueta "agendada". Só conversa (sem Modo Agente e sem conectores). Botão "Rodar agora".
- **Seletor de modelos com filtros**: por onde roda (Local ou Remoto), por nível de inteligência (Máxima, Equilibrada, Rápida; estimado pelo nome do modelo) e por provedor. Cada modelo mostra o nível e, se for o caso, "local". Os filtros ficam salvos.
- Conectores: modelos "Google Drive" e "Google Docs" (experimentais; exigem token OAuth do Google, que dura cerca de 1 hora).
- Usuários comuns agora abrem Configurações só para Uso e Agendamentos.
- Testes: 62 no total.

## 4.2.0 — conectores, pesquisa profunda e imagens

- **Pesquisa profunda** (botão na caixa de mensagem): planeja consultas, pesquisa na internet, lê várias páginas, aprofunda lacunas e entrega um relatório em artefato com citações [1], [2] e lista de fontes. Funciona com qualquer modelo.
- **Conectores (MCP)**, só para administradores e só com o ChatGPT: Configurações → Conectores (modelo Notion, comando local ou endereço https). Segredos ficam em `data/connectors.json` (acesso restrito), nunca voltam ao navegador e vão ao Codex por variável de ambiente. Botão "Conectores" liga o uso por mensagem; o modelo é instruído a pedir confirmação antes de alterar dados.
- **Geração de imagens** com `/imagem descrição`, por qualquer provedor compatível com `/images/generations` (Configurações → Geral). Sem chave configurada, o app explica o que falta.
- **Corrigido: o Modo Agente não conseguia criar arquivos** ("ferramentas do servidor MCP não disponíveis"). O Codex precisa do "code_mode_host" para chamar ferramentas MCP; ele estava desligado fora da busca na internet.
- Testes novos (conectores com um servidor MCP de teste, pesquisa profunda, imagens): 56 no total.

## 4.1.0 — skills e assistentes

- **Skills** no formato `SKILL.md` (importe `.md` ou `.zip`) e comandos `/nome-da-skill` na caixa de mensagem, com menu ao digitar `/`.
- **Assistentes personalizados**: instruções, skills, cor e modelo preferido; conversas ficam ligadas ao assistente.
- **Modelos prontos**: engenharia elétrica, relatório técnico, resumo de livro, revisor de texto, e-mail profissional, ata de reunião, explicação passo a passo.
- Biblioteca em ⌘K → "Assistentes e skills" e atalho na barra lateral.

## 4.0.0 — artefatos

- **Painel de artefatos**: páginas HTML, documentos, código, gráficos, diagramas e figuras abrem ao lado da conversa, com Visualizar/Código, Copiar, Baixar e Tela cheia.
- **Edição e versões**: edite à mão e salve como nova versão; a IA vê a sua edição na mensagem seguinte. Navegação entre versões (‹ v2/3 ›).
- **Execução isolada** das páginas (iframe em sandbox, sem acesso ao programa, e sem rede de dados).
- O painel abre sozinho enquanto a IA escreve o artefato; artefatos entram no .zip de códigos; ramificar a conversa leva as edições junto.
- Testes novos para artefatos (41 testes no total).

## 3.8.0 — projetos, memória, organização, usuários e banco de dados

- **Projetos**: instruções próprias, arquivos de referência e conversas agrupadas. Nova conversa dentro de um projeto já segue as instruções dele.
- **Personalização e memória**: "o que saber sobre você", "como responder" e uma lista de fatos que você controla (adicionar, editar, ligar/desligar; botão "Lembrar" nas suas mensagens).
- **Organização das conversas**: arquivar, etiquetas, mover para projeto; busca dentro do texto das mensagens, com trecho encontrado.
- **Refazer e comparar**: a resposta anterior vira uma versão (‹ 1/2 ›), com "Outro modelo", "Comparar versões" lado a lado e "Usar esta versão".
- **Ramificar** uma conversa a partir de qualquer mensagem.
- **Paleta de comandos** (⌘/Ctrl + K) e atalhos (⌘/Ctrl + ⇧ + O nova conversa). Antes, ⌘/Ctrl + K era "nova conversa".
- **Senhas em hash** (scrypt com sal): as senhas do `users.json` são convertidas sozinhas na primeira leitura.
- **Tela de Usuários** nas Configurações (criar, redefinir senha, Agente, administrador, excluir) e **Minha conta** para cada pessoa trocar a própria senha.
- **Banco SQLite** no lugar de um arquivo por conversa, com importação automática das conversas antigas (guardadas em `data/chats-v3.7-backup/`) e cópia diária em `data/backups/`.
- **Testes automáticos** (`npm test`): login, banco, projetos, fórmulas, gráficos e um teste de ponta a ponta.
- `App.jsx` dividido em partes (barra lateral, mensagens, caixa de envio, janelas).
- Corrigido: a barra de ferramentas da caixa de mensagem sobrepunha o nome do modelo em telas médias.
- Requisito: Node.js 22.13 ou superior (o SQLite vem embutido).

## 3.7.0 — fórmulas, gráficos, figuras, imagens e ditado por voz

- **Fórmulas e equações**: além de `$…$` e `$$…$$`, agora aparecem os formatos que o ChatGPT e outros modelos costumam usar (`\( … \)`, `\[ … \]`, `\begin{align}`, `$$` numa linha só, blocos ```` ```math ````). Passo a passo alinhado, resultado em destaque (`\boxed`), química (`\ce{H2O}`) e atalhos como `\sen`, `\tg` e `\R`. Valores em dinheiro ("R$ 10 e R$ 20") não viram mais fórmula.
- **Gráficos** (bloco ```` ```grafico ````): linha, barras, barras horizontais, área, pizza, rosca, dispersão e radar, e **gráficos de funções** (ex.: `x^2-5*x+6`, `sen(x)`) com raízes, vértices e interseções marcados. Aceita nomes em português ou inglês e o formato do Chart.js. Botões para baixar em PNG e ver o código.
- **Diagramas** (bloco ```` ```mermaid ````): fluxogramas, sequências, linhas do tempo, mapas mentais. Baixar em SVG.
- **Figuras e esquemas técnicos** (bloco ```` ```svg ````): geometria, diagrama de corpo livre, vigas, circuitos simples. A figura vira imagem: scripts dentro dela nunca rodam.
- **Imagens** na resposta (`![descrição](endereço)`): carregam sem revelar o endereço do Casa GPT ao site de origem; clique para ampliar; aviso quando a imagem não abre. No modo Agente, imagens e gráficos gerados na pasta (ex.: matplotlib) aparecem na conversa.
- Leitura de páginas da internet passa a trazer as imagens com descrição (sem ícones e rastreadores), para o modelo poder mostrá-las.
- Os modelos recebem instruções curtas sobre esses formatos (todos os provedores).
- **Ditado por voz**: botão de microfone ao lado do Enviar. Usa o reconhecimento de voz do navegador (Chrome, Edge, Safari) com o texto aparecendo ao vivo; comandos falados "vírgula", "ponto final", "ponto de interrogação", "nova linha", "novo parágrafo". Em navegadores sem esse recurso (Firefox, Brave), grava e transcreve no servidor com o Whisper da Groq, usando a chave já configurada.
- Bibliotecas de gráficos, cálculo e diagramas só carregam quando uma resposta usa esses recursos.

## 3.6.0 — acesso à internet

- Novo botão **Internet** (globo) na barra de mensagem, ao lado do Esforço: com ele ligado, o modelo pesquisa na internet e lê páginas, PDFs e documentos do Office para responder, citando os links usados.
  - ChatGPT pela sua conta: usa a busca da própria OpenAI. O terminal e a execução de código continuam desligados.
  - Groq, Gemini, OpenRouter, FreeLLM API e Ollama (modelos que aceitam ferramentas): ferramentas do Casa GPT `web_search` (DuckDuckGo, com o Bing de reserva) e `read_url` (páginas, PDF, Word, Excel…, em partes de 15 mil caracteres).
  - Modelos que não aceitam ferramentas respondem sem internet e a conversa avisa ("sem internet").
  - As pesquisas aparecem ao vivo em **Ações (N)** ("Pesquisou…", "Leu…") e a resposta mostra "internet".
  - Vale também no modo Agente (respeitando a opção de internet das Configurações).
- Segurança: só endereços públicos (rede local, `localhost` e `file://` bloqueados, inclusive em redirecionamentos), identificação genérica do leitor e nada além da consulta é enviado aos buscadores.
- Pesquisas repetidas em 15 minutos usam cache, com intervalo mínimo entre pesquisas para evitar bloqueio.
- Agente e internet em provedores com limite pequeno (ex.: Groq gratuito): quando o pedido fica grande demais, os resultados são resumidos e o pedido é refeito; chamadas de ferramenta malformadas são repetidas.
- Celular: modelo, Esforço e Internet cabem na mesma linha.

## 3.5.0 — esforço de raciocínio e login do ChatGPT

- Novo botão **Esforço** na barra de mensagem, ao lado do modelo: escolhe quanto o modelo pensa antes de responder (Sem raciocínio, Mínimo, Baixo, Médio, Alto, Muito alto, Máximo, Ultra). Só aparece nos modelos que aceitam o ajuste e mostra apenas os níveis de cada um.
  - ChatGPT pela sua conta: os níveis e o padrão vêm do próprio ChatGPT para cada modelo (até Ultra).
  - Groq (GPT OSS, Qwen), Gemini, OpenRouter (modelos que anunciam raciocínio), Ollama (Qwen e outros com raciocínio) e FreeLLM API.
  - A escolha fica salva para cada modelo e aparece na resposta ("esforço alto"). Vale também no modo Agente.
  - Se o provedor recusar o nível escolhido, a resposta é refeita no padrão do modelo e a conversa avisa.
- Login do ChatGPT: novo botão **Entrar pelo navegador (neste computador)**, sem código de dispositivo (retorno para `127.0.0.1:1455`).
- Quando o ChatGPT recusa o código de dispositivo ("Ative o login com código de dispositivo…"), a tela explica o motivo e mostra as duas saídas: ativar a opção em chatgpt.com → Configurações → Segurança ou entrar pelo navegador.
- Celular: modelo e esforço passam para uma segunda linha da barra quando não cabem.

## 3.4.0 — modo Agente: código e chat que manipulam arquivos

- Novo seletor de modo no campo de mensagem: **Chat**, **Programador** e **Agente**.
- **Modo Agente**: a IA lista, lê, cria, edita, move e apaga arquivos, procura texto, executa comandos (Python, Node, npm, git…), cria documentos Word/Excel/PowerPoint/PDF/LibreOffice e baixa arquivos, numa pasta de trabalho exclusiva de cada conversa.
- Ações ao vivo em cada resposta (**Ações (N)**), com comando, saída e erros.
- Painel **Arquivos**: árvore da pasta, pré-visualização de texto e imagens, baixar arquivo/pasta/tudo em .zip, apagar e enviar arquivos.
- Comandos rodam num **sandbox do macOS**: só escrevem na pasta da conversa, sem ler outras pastas, abrir apps, usar AppleScript, área de transferência, Keychain ou serviços locais.
- Funciona com Groq, Gemini (com as assinaturas de raciocínio exigidas pelo Google), OpenRouter, FreeLLM API, Ollama e ChatGPT pela sua conta (ferramentas entregues ao Codex por um servidor MCP local).
- Espera e tenta de novo sozinho quando o provedor está ocupado ou no limite por minuto; resultados antigos de ferramentas são resumidos para economizar tokens.
- Permissão por usuário: administradores por padrão; outros com `"agente": true` no `users.json`. Opções em **Configurações → Geral → Modo Agente** (comandos e internet).

## 3.3.0 — arquivos, programas e ChatGPT

- **PDF digitalizado agora é lido**: OCR automático (português e inglês) quando as páginas são imagens. Antes, esses PDFs chegavam vazios ao modelo.
- Novos formatos: Word antigo (.doc), Excel (.xlsx/.xls/.xlsm/.xlsb), PowerPoint (.pptx), LibreOffice (.odt/.ods/.odp/.odg), RTF, EPUB e .zip de projetos; texto de imagens por OCR; arquivos de texto do Windows com acentos.
- Até 20 arquivos por mensagem, 50 MB cada; progresso da leitura aparece na conversa; nomes de arquivo com acento corrigidos.
- **Modo programador** (`</>`): código completo, um arquivo por bloco, README e dependências.
- Downloads: botão Baixar em cada bloco de código; respostas e conversas em Word, LibreOffice, PDF, PowerPoint, Excel/Calc e Markdown; projeto com todos os códigos da conversa em .zip.
- **ChatGPT pela sua conta** (sem chave de API), via Codex oficial da OpenAI, com login próprio do Casa GPT (separado do app Codex) e todas as ferramentas desligadas.

## 3.2.0 — acesso de qualquer lugar

- Interruptor **Configurações → Geral → Acesso de qualquer lugar**: cria um túnel Cloudflare com endereço HTTPS público (`https://….trycloudflare.com`), sem abrir portas no roteador e sem conta.
- O endereço aparece nas Configurações, no terminal e em `data/endereco-publico.txt`; o túnel religa sozinho se cair e volta ligado quando o programa reinicia.
- Contas com senha padrão não entram de fora; bloqueio global de logins remotos após muitas falhas.
- Proteção de host/origem adaptada ao túnel (aceita só o endereço ativo do túnel).
- `start.command` impede o Mac de dormir enquanto o programa está aberto.

## 3.1.0 — login com usuário e senha

- Tela de login: todo acesso (local ou pelo site) exige usuário e senha.
- Usuários em `users.json` na pasta do programa (fora do Git), editável a qualquer momento; mudanças valem no próximo login, sem reiniciar.
- Trocar a senha ou remover um usuário encerra as sessões abertas dele.
- Cada usuário vê apenas as próprias conversas; só administradores (`"admin": true`) alteram Configurações.
- Sessões de 30 dias guardadas só como hash; bloqueio de 60 s após 5 senhas erradas.
- Botão de sair e nome do usuário na barra lateral.

## 3.0.0 — site no GitHub Pages + programa local

- Site público em https://jesuspity.github.io/CasaGPT/ que troca mensagens com o programa rodando no seu computador (http://127.0.0.1:3210). Conversas, arquivos e chaves continuam só na sua máquina.
- Tela de conexão no site: baixar o programa, iniciar e informar o endereço local.
- Segurança: o programa só aceita pedidos de origens autorizadas (o site oficial e o próprio localhost); demais sites recebem 403. Proteção contra DNS rebinding e suporte a Private Network Access do Chrome.
- Lista de sites autorizados editável em Configurações → Geral.
- Seletor de modelo também na barra de mensagem.
- Código hospedado em https://github.com/jesuspity/CasaGPT com publicação automática do site (GitHub Actions).
- Versão 2 preservada em `backup-v2/` e na tag `v2.0.0`.

## 2.0.0 — provedores diretos, sem OpenCode

- O backend conversa diretamente com APIs compatíveis com OpenAI; não depende mais do OpenCode.
- Provedores pré-configurados: FreeLLM API (local), OpenRouter, Groq, Google AI Studio, FreeModel, Ollama, OpenAI, Anthropic, DeepSeek, Mistral, Cerebras, Together e xAI, além de provedores personalizados.
- Tela de Configurações com ativação, URL, chave (de `apis.json` ou manual), filtros, modelos extras e teste de conexão por provedor.
- Chaves lidas de `apis.json`, nunca enviadas ao navegador.
- Tudo em uma única porta (3210), com `start.command` / `start.bat`.
- Conversas e anexos salvos em `data/`; fixar, exportar em Markdown, editar pergunta, refazer resposta.
- Seletor de modelos com busca e favoritos; exibição do raciocínio e do modelo que atendeu.
- Extração de texto de PDF e Word; imagens enviadas a modelos com visão; arrastar e soltar.
- Atalhos ⌘K (nova conversa) e ⌘, (configurações).
- Versão 1 preservada em `backup-v1/`.

## 0.2.0 — correção de conexão e suporte a vários provedores

- Campo de mensagem e anexos continuam disponíveis mesmo antes de conectar um modelo.
- O seletor passa a listar modelos de todos os provedores conectados ao OpenCode.

## 0.1.0

- Primeira versão da interface local.
