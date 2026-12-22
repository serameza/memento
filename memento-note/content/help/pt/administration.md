# Administração

Para quem instalou o Memento: contas, IA, e-mail.

A primeira conta criada é a do administrador. Clique na sua inicial, na parte de baixo da barra lateral, e depois em **Painel de administração**.

<p>
  <img src="../../../public/help/admin.webp" width="720" alt="O painel de administração">
</p>

## Contas

**Usuários** lista as contas. **Adicionar Usuário** cria uma.

<p>
  <img src="../../../public/help/admin-users.webp" width="720" alt="A página Usuários">
</p>

Em cada linha, três botões: dar uma nova senha, tornar a pessoa administradora, excluir a conta. Excluir uma conta também exclui as notas dela.

## Fechar o cadastro

Em **Configurações**, desative **Permitir Registro Público**. A partir daí, só um administrador pode adicionar pessoas.

<p>
  <img src="../../../public/help/admin-settings.webp" width="720" alt="As configurações da administração">
</p>

## Escolher a IA

Em **Configurações → Configuração de IA**, escolha um provedor, uma chave e um modelo para cada uso:

- **Etiquetas:** etiquetas, títulos e pequenas tarefas.
- **Embeddings:** a pesquisa pelo sentido e o Memory Echo.
- **Chat:** o assistente e os agentes.
- **Slides:** as apresentações.

Para manter tudo na sua própria máquina, escolha _Ollama_ ou _LM Studio_. Os passos estão no README do projeto, em _Add AI_.

Se mais tarde você mudar o modelo de Embeddings, cada pessoa deverá clicar em **Recalcular o índice** em **Configurações → Dados**. Quando o novo modelo tem um tamanho diferente, o Memento mostra primeiro a você **Migrar e reindexar**: clique nesse botão.

- **Provedor de contingência (opcional):** um segundo provedor, usado automaticamente quando o primeiro falha.
- **Abrir Painel de Testes de IA:** envia uma pequena solicitação a cada provedor e mostra a resposta.

**Gerenciamento de IA** ativa ou desativa funções para todos.

## Pesquisa na web

Em **Configurações → Ferramentas do Agente**, escolha o que os agentes e o assistente usam para pesquisar na web: seu próprio servidor SearXNG, o Brave Search ou os dois. Uma chave Jina é opcional: ela aumenta o número de páginas que os agentes podem ler.

## Login com o Google e Google Calendar

1. No console do Google Cloud, crie um cliente OAuth do tipo “Aplicativo da Web”. Para a agenda, ative também a Google Calendar API.
2. Dê a ele estes endereços de redirecionamento, depois do endereço do seu Memento: `/api/auth/callback/google` e `/api/integrations/calendar/callback`.
3. Escreva o identificador e o segredo dele no arquivo `.env`, em `AUTH_GOOGLE_ID` e `AUTH_GOOGLE_SECRET`, e depois reinicie o Memento.

**Continuar com Google** aparece então na página de login, e as pessoas podem conectar o Google Calendar em **Configurações → Integrações**.

## Acompanhar os custos

**Gastos com IA** conta cada chamada a um modelo e o preço dela, mês a mês. O texto das notas nunca é registrado ali. Quando o preço de um modelo não é conhecido, digite-o na tabela.

<p>
  <img src="../../../public/help/admin-ai-spend.webp" width="720" alt="A página Gastos com IA">
</p>

## E-mail

**Configurações → Configuração de E-mail** aceita o Resend ou um servidor SMTP. Sem isso, o Memento funciona, mas não pode enviar por e-mail os resultados de um agente nem um link para redefinir uma senha. Para uma senha perdida, dê uma nova em **Usuários**.

## Páginas publicadas

**Páginas publicadas** lista o que as pessoas tornaram público no seu servidor e permite tirar uma página do ar. As páginas que os leitores denunciaram aparecem marcadas ali.

## Atualizar, fazer backup, restaurar

Essas operações são feitas na linha de comando. Veja o README do projeto.
