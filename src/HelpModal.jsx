// Central de ajuda: explica modos, ferramentas e atalhos da Cazia, com busca.
import React, { useMemo, useState } from 'react';
import {
  BookOpen, Bot, Briefcase, ClipboardList, FileCog, Layers, Users, FolderInput, ListChecks, Command, FolderOpen, Globe, Hand, HelpCircle, Keyboard, MessageSquare,
  Paperclip, Search, ShieldCheck, Sparkles, Telescope, Undo2, Wrench, Zap, NotebookPen, AudioLines, Wand2, RefreshCw, FileText
} from 'lucide-react';
import { Dialog } from './common.jsx';

const MOD = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl';

// Cada tópico: { id, icon, title, items: [{ title, text, when?, tags? }] }
const TOPICS = [
  {
    id: 'start', icon: Sparkles, title: 'Começar',
    items: [
      { title: 'Escolha um modelo', text: 'No seletor de modelos (topo ou caixa de mensagem) você escolhe o provedor e o modelo. A estrela fixa favoritos.' },
      { title: 'Escolha o modo', text: 'Chat para conversar (inclusive pedir código), Trabalho para documentos e planilhas prontos e Agente para a IA criar, executar e testar programas numa pasta. Os modos ficam no topo da página, no centro; no celular, com a conversa aberta, toque no título para trocar. Abaixo da caixa de mensagem aparece uma dica do modo escolhido, com “Saiba mais”. Veja a aba “Modos”.' },
      { title: 'Ligue o que precisar', text: 'No botão Ferramentas (os controles ao lado do clipe, no campo de mensagem): Internet (já vem ligada), Pesquisa profunda, Executar código e Conectores; o que estiver ligado aparece como ícone ao lado (no celular, como um número no botão). À direita, na ordem: conversar por voz, falar as respostas, ditado e enviar. Esforço define quanto o modelo pensa.' },
      { title: 'Tudo fica no seu computador', text: 'As conversas, arquivos e pastas de trabalho ficam salvos localmente. Cada provedor tem suas próprias regras de uso e limites.' }
    ]
  },
  {
    id: 'notebook', icon: NotebookPen, title: 'Notebook',
    items: [
      { icon: NotebookPen, title: 'Notebook (estilo NotebookLM)', text: 'No menu à esquerda, Notebook abre um espaço à parte: adicione PDFs, documentos, planilhas, links e textos como fontes. A conversa responde só com base nelas e mostra números de citação; passe o mouse num número para ver o trecho da fonte.', when: 'Estudar um material, preparar uma reunião, revisar contratos ou normas.' },
      { icon: Wand2, title: 'Estúdio', text: 'Gera, a partir das fontes: mapa mental, infográfico, apresentação, resumo executivo, guia de estudo, perguntas frequentes, linha do tempo, questionário e cartões de estudo. O lápis em cada botão deixa você dizer o foco e escolher as cores. Os materiais abrem no painel de artefatos para editar e baixar.' },
      { icon: AudioLines, title: 'Resumo em áudio', text: 'Dois apresentadores (Ana e Bruno) conversam sobre as fontes, em conversa, resumo rápido, debate ou análise crítica. A gravação usa as vozes neurais configuradas; sem elas, o navegador lê o roteiro. Dá para baixar o áudio.' }
    ]
  },
  {
    id: 'modes', icon: MessageSquare, title: 'Modos',
    items: [
      { icon: MessageSquare, title: 'Chat', text: 'Conversa normal: o modelo só escreve texto. Rápido e funciona com qualquer modelo.', when: 'Dúvidas, explicações, textos, revisão, análise de anexos.' },
      { icon: Briefcase, title: 'Trabalho (estilo Cowork)', text: 'A IA trabalha com seus documentos numa pasta: lê PDFs (inclusive digitalizados), Word, Excel, PowerPoint e imagens e entrega arquivos prontos (relatório em Word ou PDF, planilha em Excel, apresentação em PowerPoint), além de organizar e renomear arquivos. Não tem terminal nem programação, e fala sem jargão. Usa a mesma autonomia (Planejar, Perguntar, Automático), o Desfazer, o AGENTS.md e a pasta do computador do Agente.', when: 'Trabalho de escritório: resumir vários PDFs, montar uma planilha a partir de documentos, criar uma apresentação, organizar uma pasta. Liberado junto com o Agente.' },
      { icon: Bot, title: 'Agente', text: 'A IA ganha ferramentas e trabalha numa pasta exclusiva da conversa: lista, lê, cria, edita, move e apaga arquivos, executa comandos (Python, Node, git…) num sandbox, cria documentos Word/Excel/PowerPoint/PDF e baixa arquivos. Ela repete “pedir ferramenta → ver resultado → decidir o próximo passo” até terminar.', when: 'Criar e testar programas, transformar planilhas, gerar documentos, organizar arquivos. Precisa de um modelo que saiba usar ferramentas (ChatGPT, Gemini, GPT OSS…). Liberado pelo administrador.' }
    ]
  },
  {
    id: 'agent', icon: Bot, title: 'Agente',
    items: [
      { icon: ClipboardList, title: 'Autonomia: Planejar', text: 'O Agente só lê e investiga (listar, ler, procurar, pesquisar). Ele entrega um plano com objetivo, passos, riscos e como testar. Clique em “Executar plano” para ele seguir, ou escreva o que quer mudar.', when: 'Tarefas grandes ou quando você quer revisar antes. Inspirado no “Plan mode” do Claude Code e do Gemini CLI.' },
      { icon: Hand, title: 'Autonomia: Perguntar (padrão)', text: 'Cria e edita arquivos sozinho, mas para e pede sua permissão antes de executar comandos, apagar ou baixar arquivos. Você responde Permitir, Permitir sempre nesta resposta ou Negar.', when: 'O dia a dia. Equivale ao “workspace-write + on-request” do Codex.' },
      { icon: Zap, title: 'Autonomia: Automático', text: 'Faz tudo sem perguntar, sempre dentro do sandbox da pasta de trabalho.', when: 'Tarefas em que você confia e quer rapidez.' },
      { icon: Undo2, title: 'Desfazer alterações (checkpoints)', text: 'Antes de cada resposta do Agente, a Cazia guarda uma cópia da pasta. O botão “Desfazer alterações” volta a pasta para antes daquela resposta (e guarda o estado atual, para você poder refazer). Pastas pesadas como node_modules, .venv e .git não são copiadas. A Cazia guarda os 20 checkpoints mais recentes.' },
      { icon: FileCog, title: 'AGENTS.md: instruções do projeto', text: 'Um arquivo AGENTS.md na pasta de trabalho guarda as regras do projeto (como rodar, testar, convenções, o que não mexer). O Agente lê esse arquivo no começo de toda resposta. Edite pelo botão “AGENTS.md” no painel Arquivos, ou peça ao Agente: “lembre que os testes rodam com pytest”. AGENTS.md em subpastas valem para aquela subpasta. Em “Minhas instruções” ficam as suas regras para todas as pastas; as da pasta têm prioridade.', when: 'Projetos em que você volta várias vezes. É o mesmo padrão do Codex, Cursor e outros agentes.' },
      { icon: RefreshCw, title: 'Tarefas longas', text: 'A tarefa roda no servidor: pode bloquear o celular, trocar de aplicativo ou perder o sinal. A conversa se religa sozinha e mostra o que já foi feito. Só o botão Parar ou apagar a conversa interrompem.', when: 'Se a Cazia reiniciar no meio, envie “Continue”.' },
      { icon: FileText, title: 'Apostilas e relatórios em Word', text: 'O Agente escreve um capítulo por vez e monta um Word com quadros coloridos, tabelas numeradas, esquemas, equações, cabeçalho e número de página. O texto das leis vem do portal oficial do Congresso. O documento aparece num cartão no fim da resposta, para abrir ou baixar.' },
      { icon: ListChecks, title: 'Lista de tarefas ao vivo', text: 'Em tarefas com vários passos, o Agente mostra uma lista com o que já fez, o que está fazendo e o que falta, com barra de progresso. A lista fica salva na resposta.' },
      { icon: FolderInput, title: 'Usar uma pasta do computador (estilo Cowork)', text: 'Administradores podem fazer o Agente trabalhar numa pasta real do computador, em vez da pasta interna da conversa: painel Arquivos → “Usar pasta do computador”. Os comandos continuam no sandbox (só escrevem nessa pasta), cada resposta guarda um checkpoint para desfazer (pastas até 200 MB) e o Agente é avisado de que são arquivos seus. Não são permitidas a pasta pessoal inteira, pastas ocultas, a Biblioteca do sistema (exceto Google Drive e iCloud) e a pasta da Cazia.', when: 'Organizar documentos, ajustar um projeto que já existe no seu computador ou no Google Drive.' },
      { icon: Users, title: 'Subagentes', text: 'Para investigar muita coisa (vários arquivos ou várias fontes na internet), o Agente pode delegar a SUBAGENTES. Cada um tem contexto próprio e só pode ler; devolve um resumo ao Agente principal, que assim não lota a memória dele. Vários subagentes pedidos na mesma etapa rodam em paralelo. Aparecem nas ações como “Subagente 1, 2…”.', when: 'Automático: o Agente decide. Você pode pedir: “use subagentes para comparar estas 3 bibliotecas”.' },
      { icon: BookOpen, title: 'Skills sob demanda', text: 'O Agente vê a lista das suas skills (nome e descrição, da Biblioteca) e carrega as instruções completas só quando a tarefa combina, com load_skill. Assim dá para ter muitas skills sem pesar em toda resposta. Continua valendo chamar uma skill direto com /nome.' },
      { icon: Layers, title: 'Resumo automático do contexto', text: 'Em tarefas longas, quando o trabalho passa de cerca de 60% do limite do modelo, as etapas antigas viram um resumo e só as recentes ficam inteiras. A resposta mostra um aviso quando isso acontece.' },
      { icon: FolderOpen, title: 'Pasta de trabalho', text: 'Cada conversa no modo Agente tem a sua pasta. Abra o painel “Arquivos” (ícone de pasta no topo) para ver, pré-visualizar, enviar e baixar arquivos, ou baixar tudo em .zip. Anexos enviados no modo Agente vão para essa pasta.' },
      { icon: ShieldCheck, title: 'Segurança (sandbox)', text: 'Os comandos rodam num sandbox do macOS: só escrevem na pasta da conversa, não leem suas outras pastas, não abrem aplicativos e não acessam serviços locais. O administrador pode desligar comandos e internet do Agente em Configurações → Geral.' },
      { icon: Wrench, title: 'Ferramentas do Agente', text: 'list_files, read_file, search_files (ler); write_file, edit_file, make_dir, move_path (escrever); delete_path (apagar); run_command (terminal); create_document (Word, Excel, PowerPoint, PDF, LibreOffice); get_law (texto oficial de leis e decretos federais); download_url (baixar); update_todos (lista de tarefas); load_skill (skills); delegate (subagentes); web_search e read_url (internet, quando ligada).' }
    ]
  },
  {
    id: 'web', icon: Globe, title: 'Internet e pesquisa',
    items: [
      { icon: Globe, title: 'Internet', text: 'Vem ligada e fica assim até você desligar (botão Ferramentas no campo de mensagem). O modelo decide quando pesquisar e ler páginas e cita as fontes. No ChatGPT usa a busca da própria OpenAI; nos outros, as ferramentas de busca da Cazia.', when: 'Notícias, preços, documentação atual, qualquer coisa recente.' },
      { icon: Telescope, title: 'Pesquisa profunda', text: 'Vale só para a próxima mensagem. A Cazia planeja de 3 a 5 buscas, lê até 10 páginas e escreve um relatório com citações. Leva alguns minutos e funciona com qualquer modelo (não usa ferramentas).', when: 'Comparações, panoramas e relatórios com fontes.' }
    ]
  },
  {
    id: 'extras', icon: Paperclip, title: 'Outros recursos',
    items: [
      { title: 'Anexos', text: 'Até 20 arquivos de 50 MB: PDF (inclusive digitalizado, por OCR), Word, Excel, PowerPoint, LibreOffice, imagens, texto, código e .zip. Arraste para a janela ou cole.' },
      { title: 'Conectores e @serviço', text: 'Administradores ligam serviços (Notion, GitHub, Todoist e mais de 130 outros) em Configurações → Conectores: uns entram pelo navegador, outros pedem uma chave. Na mensagem, escreva @ e o nome (“crie uma página no @Notion”) para usar só aquele, ou ligue Conectores no botão Ferramentas para deixar todos à disposição. Funciona com o ChatGPT e com os modelos que aceitam ferramentas.', when: 'Consultar ou atualizar suas notas, tarefas, e-mails e projetos sem sair da conversa.' },
      { title: 'O que os serviços podem fazer', text: 'Ler e procurar não pede permissão. Antes de criar, alterar ou apagar, a Cazia mostra um cartão com os dados e você permite ou nega. No Agente em “Automático” ela age sem perguntar, também nos serviços; em “Planejar” e nos agendamentos, só lê. Com a sua conta do ChatGPT não há cartão: o modelo é instruído a pedir sua confirmação na conversa.' },
      { title: 'Conversa temporária', text: 'O balão tracejado no topo abre uma conversa que não entra na lista, não usa a sua memória e é apagada quando você sai dela ou fecha a página. O provedor do modelo recebe as mensagens normalmente, e o que um serviço conectado gravar continua gravado lá.' },
      { title: 'Procurar nesta conversa', text: `A lupa no topo (ou ${MOD} F; no celular, no “⋯” do topo) acha uma palavra na conversa aberta, sem ligar para acentos nem maiúsculas. Enter vai para a próxima e Shift + Enter volta.` },
      { title: 'Som e avisos', text: 'Quando uma resposta termina, ou quando a Cazia precisa da sua permissão, toca um som se você estiver em outra conversa, aba ou programa. Em Configurações → Som e avisos você desliga o som, faz tocar sempre ou liga o aviso do sistema. Vale para cada navegador.' },
      { title: 'Artefatos', text: 'Gráficos, tabelas, mapas mentais, infográficos e páginas HTML aparecem no painel lateral, onde dá para editar, baixar e exportar.' },
      { title: 'Minhas contas (ChatGPT ou API próprios)', text: 'Em Configurações → Minhas contas, conecte a sua conta do ChatGPT ou a sua chave de API. Os modelos dela aparecem só para você na lista de modelos (e para os administradores, que podem ver e gerenciar todas as contas). Você pode renomear, desativar, trocar a chave ou remover quando quiser. O uso dessas contas não conta nos seus limites.' },
      { title: 'Convidar pessoas e pedidos de acesso', text: 'Administradores: em Configurações → Usuários, “Criar convite” gera um link (validade de 1 a 30 dias e número de usos) com as permissões escolhidas. Mande o link: a pessoa informa usuário, nome, e-mail e senha e já entra. O link só aparece na hora de criar; dá para revogar. Com “Permitir pedidos de acesso” ligado, a tela de login mostra o botão “Criar conta” (usuário, nome, e-mail e senha) e os pedidos aparecem em Usuários para aprovar ou recusar (um número vermelho no ícone de Configurações avisa). O “Perfil padrão de novos usuários” define provedores, modos, contas próprias e limites.' },
      { title: 'Limites de uso', text: 'O administrador pode limitar mensagens por dia, tokens por dia e custo estimado por mês de cada usuário (Configurações → Usuários → Limites). Ao chegar no limite aparece “Você atingiu seu limite diário…”; renova à meia-noite (o custo, no dia 1º). Contas próprias não contam e administradores não têm limite. Veja seu consumo em Configurações → Uso.' },
      { title: 'Abrir arquivos na Cazia', text: 'Em todos os modos, clicar num arquivo gerado (painel Arquivos → Saída ou link na resposta), da pasta de referência ou num anexo abre o arquivo no painel lateral, como um artefato: PDF, imagens, planilhas (com abas), Word (com cores, figuras, tabelas e equações), PowerPoint, HTML (isolado), Markdown, CSV e código. Ctrl/⌘ + clique num link baixa o arquivo.' },
      { title: '/imagem e skills', text: 'Digite “/” na caixa de mensagem para ver os comandos. /imagem gera uma imagem (configure em Configurações → Geral). Skills e assistentes são criados na Biblioteca.' },
      { title: 'Atualizar o programa', text: 'Administradores: em Configurações → Sobre → Atualizações, “Verificar agora” consulta o GitHub e mostra as novidades; “Atualizar” baixa, instala, compila, testa e reinicia. Se algo falhar, volta sozinho para a versão anterior e registra em Erros. O link de acesso temporário continua o mesmo. Não atualiza com alterações locais nos arquivos do programa nem no meio de uma resposta de IA (dá para pedir para esperar). Um ponto vermelho no ícone de Configurações avisa quando há versão nova. Para reiniciar sozinho, instale o serviço uma vez: zsh scripts/instalar-servico.sh.' },
      { title: 'Barra lateral', text: 'No topo: Nova conversa, Procurar (busca no título e no conteúdo de todas as conversas, inclusive as arquivadas), Artefatos (tudo o que foi criado como artefato e os arquivos prontos, com filtro por tipo), Agendamentos e Assistentes e skills. Depois vêm Fixados, Projetos (cada projeto é uma pasta com as suas conversas; no “…” da pasta dá para fixar) e Recentes. Clique no nome de uma seção para recolhê-la.' },
      { title: 'Projetos, assistentes e memória', text: 'Projetos guardam instruções e arquivos de referência para várias conversas. Assistentes são personagens com instruções próprias. A memória (Personalização) guarda fatos que valem para todas as conversas.' },
      { title: 'Versões e ramificações', text: '“Refazer” guarda a resposta anterior como outra versão (dá para comparar). “Ramificar” abre uma nova conversa a partir de uma mensagem, sem mexer na original.' },
      { title: 'Pasta de referência e @arquivo', text: 'Em qualquer modo (Chat, Trabalho e Agente), o clipe (Anexar) → “Pasta de referência” envia uma pasta inteira para a conversa (administradores também podem ler direto uma pasta do computador, como o Google Drive). Depois, digite @ na mensagem: abre uma janela com os documentos que podem ser citados (da pasta, da pasta do Agente e anexos da conversa). Escolha um e o conteúdo dele vai junto para o modelo. A pasta é só de leitura. Os arquivos aparecem no painel Arquivos (ícone de pasta no topo), na subaba Referência, junto com os anexos da conversa; lá também dá para “Adicionar arquivos” soltos, que passam a ser citáveis com @. O que a IA gera fica na subaba Saída.' },
      { title: 'Google Drive', text: 'No clipe (Anexar) do campo de mensagem: “Google Drive…” abre o seletor do Google com a SUA conta (a Cazia só vê os arquivos escolhidos; Documentos, Planilhas e Apresentações viram Word, Excel e PowerPoint). Ou cole o link de um arquivo compartilhado como “Qualquer pessoa com o link”. O seletor precisa ser ligado uma vez pelo administrador em Configurações → Geral.' },
      { title: 'Executar código', text: 'No Chat, o botão “Código” deixa o modelo rodar Python (numpy, pandas, matplotlib) ou JavaScript para contas exatas, analisar planilhas e CSV anexados e fazer gráficos, que aparecem na resposta. Nos blocos de Python e JavaScript, o botão Executar roda o código e mostra a saída e os gráficos logo abaixo. Roda isolado: sem internet e sem acesso às suas pastas.' },
      { title: 'Economia de tokens', text: 'Em Configurações → Economia de tokens: histórico curto, compactar mensagens antigas, só os trechos relevantes de anexos grandes, instruções enxutas, respostas concisas, saídas de ferramentas curtas e a estimativa de tokens no campo de mensagem.' },
      { title: 'Skills do GitHub', text: 'Administradores instalam skills de repositórios públicos em Assistentes e skills → Skills → Instalar do GitHub (ex.: anthropics/skills@pdf). Primeiro aparece uma prévia para ler; só os textos são instalados, scripts nunca.' },
      { title: 'Modelo Automático', text: 'No topo da lista de modelos, o grupo Automático escolhe o modelo por você: Custo-benefício (inteligência dividida pelo custo), Maior inteligência, Econômico (o mais barato e, entre os de mesmo custo, o mais inteligente) ou Minha ordem (a lista que você monta em Configurações → Automático e inteligência). Se o modelo escolhido falhar antes de responder, a Cazia tenta o próximo sozinha. A resposta mostra quem atendeu.' },
      { title: 'Modelos de reserva', text: 'Se você escolher um modelo fixo e ele não responder (limite de uso, sem saldo, fora do ar ou resposta vazia), a Cazia passa sozinha para a 1ª, 2ª e 3ª reserva. Você define as suas em Configurações → Automático e inteligência; sem escolher, vale o padrão que o administrador definiu. A resposta mostra “Reserva →”.' },
      { title: 'Como o Custo-benefício é calculado', text: 'Nota de inteligência ÷ custo em US$ por milhão de tokens. Modelos grátis contam como custo 0,0001 (então um grátis com nota 57 fica à frente de um pago com nota 61 a US$ 0,50); a assinatura do ChatGPT conta como 0,05 (o administrador pode mudar); pagos sem preço conhecido vão para o fim. Notas estimadas pelo nome (≈) valem 10% menos. Modelos instáveis ou sem cota vão para o fim e os com falha ficam de fora. A prévia em Configurações → Automático e inteligência mostra a conta de cada modelo, e a lista de modelos usa a mesma ordem.' },
      { title: 'Índice de inteligência e custo', text: 'Cada modelo mostra uma nota “IA 61” do Intelligence Index da Artificial Analysis (com “≈” quando é estimada pelo nome) e o custo em US$ por milhão de tokens pelos preços da Artificial Analysis (“US$ ?” quando ela não tem o preço). Modelos grátis aparecem como “R$ 0”. Em Configurações → Automático e inteligência, a coluna “Restante” mostra quanto ainda resta da cota de cada modelo (uso da assinatura do ChatGPT, limites do Groq e de outros provedores, cota grátis do OpenRouter). Em “Ordenar” dá para listar por inteligência, custo-benefício ou menor custo.' },
      { title: 'Sua conta e o menu', text: 'Sua foto e as Configurações ficam no canto inferior esquerdo. Tocar na foto abre o menu (Minha conta, Personalização, Configurações, Ajuda, tema, Sair). Em Configurações → Minha conta você troca a foto de perfil e a senha. O menu lateral pode ser recolhido para ficar só com ícones.' },
      { title: 'Voz', text: '“Falar” lê as respostas em voz alta. “Conversa por voz” ouve você, envia na pausa, responde em voz e volta a ouvir. O microfone dita texto na caixa.' }
    ]
  },
  {
    id: 'keys', icon: Keyboard, title: 'Atalhos',
    items: [
      { title: `${MOD} K`, text: 'Paleta de comandos: procurar conversas, projetos, modelos e ações.' },
      { title: `${MOD} ⇧ O`, text: 'Nova conversa.' },
      { title: `${MOD} F`, text: 'Procurar na conversa aberta. Aperte de novo para usar a busca do navegador.' },
      { title: `${MOD} ,`, text: 'Configurações.' },
      { title: `${MOD} B`, text: 'Recolher ou abrir o menu lateral (no computador).' },
      { title: 'No celular', text: 'Arraste da borda esquerda para abrir o menu e para a esquerda para fechar. A lista de modelos abre de baixo para cima.' },
      { title: `${MOD} /`, text: 'Abrir esta ajuda.' },
      { title: 'Enter / Shift + Enter', text: 'Enviar / quebrar linha.' },
      { title: '/', text: 'No começo da mensagem, abre o menu de comandos e skills.' }
    ]
  }
];

export default function HelpModal({ onClose, initialTopic = 'start' }) {
  const [topic, setTopic] = useState(initialTopic);
  const [query, setQuery] = useState('');
  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return null;
    return TOPICS.flatMap(t => t.items.filter(i => `${i.title} ${i.text} ${i.when || ''}`.toLowerCase().includes(q)).map(i => ({ ...i, topic: t.title })));
  }, [query]);
  const current = TOPICS.find(t => t.id === topic) || TOPICS[0];
  const items = results || current.items;
  return (
    <Dialog title="Ajuda" subtitle="Como usar os modos e as ferramentas da Cazia" icon={HelpCircle} onClose={onClose} wide>
      <div className="help-search"><Search size={14} /><input className="text-input" autoFocus placeholder="Procurar na ajuda (ex.: desfazer, sandbox, pesquisa)…" value={query} onChange={e => setQuery(e.target.value)} /></div>
      {!results && (
        <div className="settings-tabs inner help-tabs">
          {TOPICS.map(t => <button key={t.id} className={t.id === topic ? 'active' : ''} onClick={() => setTopic(t.id)}><t.icon size={14} /> {t.title}</button>)}
        </div>
      )}
      <div className="help-list">
        {items.map((item, i) => {
          const Icon = item.icon || BookOpen;
          return (
            <section className="help-item" key={`${item.title}-${i}`}>
              <div className="help-item-icon"><Icon size={16} /></div>
              <div>
                <h3>{item.title}{item.topic && <small> · {item.topic}</small>}</h3>
                <p>{item.text}</p>
                {item.when && <p className="help-when"><strong>Quando usar:</strong> {item.when}</p>}
              </div>
            </section>
          );
        })}
        {results && !results.length && <p className="muted">Nada encontrado para “{query}”.</p>}
      </div>
      <div className="help-foot"><Command size={12} /> Abra esta ajuda a qualquer momento com {MOD} / ou pelo botão “?” no topo.</div>
    </Dialog>
  );
}
