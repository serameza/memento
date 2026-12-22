# Importar, exportar e outros aplicativos

Traga suas notas antigas e leve tudo com você quando quiser.

<p>
  <img src="../../../public/help/settings-data.webp" width="720" alt="As configurações de Dados" title="Configurações → Dados.">
</p>

## Importar

Em **Configurações → Dados**, clique em **Escolher arquivos**:

| De       | Arquivo                                         |
| -------- | ----------------------------------------------- |
| Evernote | `.enex`                                         |
| Notion   | A exportação `.zip`, em formato Markdown        |
| Outros   | Arquivos `.md` (Obsidian, Bear e muitos outros) |

Os cadernos, as etiquetas, as datas e as imagens são mantidos. As notas são adicionadas às que você já tem.

Para importar uma planilha, abra um caderno e depois **… → Importar CSV**.

## Salvar uma página da web a partir do navegador

**Memento Web Clipper** é uma extensão para o Chrome. Ela guarda um artigo, ou um trecho que você selecionou, no caderno que você escolher.

Para instalá-la:

1. Pegue a pasta `memento-note/extension` no código do projeto.
2. No Chrome, abra `chrome://extensions` e ative o **Modo do desenvolvedor**.
3. Clique em **Carregar sem compactação** e escolha a pasta.

Para guardar uma página:

1. Entre no Memento no mesmo navegador.
2. Abra a página e clique no ícone do Memento. Um painel se abre na lateral.
3. Na primeira vez, clique na engrenagem e informe o endereço do seu Memento.
4. Escolha um caderno e depois **Clipar esta página**, **Clipar seleção** ou **Salvar apenas link**.
5. Leia o título e o texto e depois clique em **Salvar no Memento**.

A nota mantém um link para a página original.

## Exportar

- **Exportar tudo:** um arquivo zip com suas notas em Markdown, os anexos delas e seus brainstorms.
- **Exportar em JSON:** uma cópia técnica que o Memento pode ler de novo com **Importar um backup JSON**.
- **Uma nota:** menu **…** da nota, depois **Exportar como Markdown** ou **Exportar como PDF**.
- **Um caderno como tabela:** menu **…** do caderno, depois **Exportar CSV**.

## Manutenção

- **Recalcular o índice:** quando a pesquisa pelo sentido deixa de encontrar algumas notas.
- **Limpar os links quebrados:** remove as etiquetas e os links que apontam para notas excluídas.
- **Excluir Todas as Notas:** apaga tudo para sempre. Exporte antes.

## Google Calendar e Readwise

Em **Configurações → Integrações**.

<p>
  <img src="../../../public/help/settings-integrations.webp" width="720" alt="As configurações de Integrações">
</p>

- **Google Calendar:** mostra os eventos do dia; **+ Nota** prepara uma nota de reunião para cada um. O administrador precisa primeiro dar ao Memento um acesso ao Google: veja [Administração](./administration.md).
- **Readwise:** cole seu token de acesso. Cada livro vira uma nota com os destaques dele, em um caderno _Readwise_. **Sincronizar agora** traz os novos.
