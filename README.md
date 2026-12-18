# Novo Gestor

Sistema de gestão de manutenção imobiliária com Next.js, Prisma e Auth.js. O aplicativo usa o PostgreSQL do projeto Supabase `novabase`.

## Executar

Com Node.js 24 e o arquivo `.env` configurado, execute:

```sh
npm ci
npm run dev
```

Abra [a tela de entrada](http://localhost:3000/entrar). O servidor usa `NOVABASE_DATABASE_URL` com a credencial de aplicação do PostgreSQL e verificação TLS. Use a URI de sessão com `sslmode=verify-full` e a CA da Supabase configurada em `sslrootcert`. Também são necessários `AUTH_URL` e `AUTH_SECRET`. [Configuração de TLS do Supabase](https://supabase.com/docs/guides/platform/ssl-enforcement)

## Cadastros e acessos

- **Administrador** gerencia os usuários e a equipe, além de todas as funções de gestão de locações. Em `/pessoas?grupo=acessos`, busque pelo nome, usuário, e-mail ou telefone e filtre por perfil e situação. O administrador pode editar seus dados de acesso, mas não pode trocar o próprio perfil, desativar ou excluir sua conta.
- **Gestor de locações** conduz as ordens, gerencia imóveis, faz a triagem e cuida das cotações. O perfil mantém o código `GESTOR`.
- **Atendente** abre solicitações com os imóveis existentes, acompanha todas as ordens e pode anexar arquivos às que abriu enquanto estiverem em andamento. A administração de contas, edição de imóveis, triagem, mudança de status, notas, orçamentos e pagamentos ficam fora desse perfil.
- Os três perfis internos veem **Todas as solicitações** por padrão e podem selecionar **Minhas solicitações** na lista ou no Kanban. O filtro usa a conta que abriu a ordem. As solicitações públicas sem conta entram na visão geral.
- Use **Editar** para atualizar nome, contato, perfil ou senha. Uma senha em branco na edição mantém a atual. Mudanças de identificação de login, perfil, senha ou situação invalidam as sessões anteriores. Contas vinculadas à equipe usam o nome de `public.people`.
- **Excluir usuário** requer confirmação e só está disponível sem imóveis, ordens, cotações, convites, anexos ou registros de histórico vinculados. **Desativar** bloqueia o login e preserva os vínculos. Essas ações afetam apenas o acesso ao Novo Gestor.
- O seletor de imóveis consulta `public.properties` no momento da busca, pelo código SAMI ou pelo endereço. Na abertura da ordem, administradores e gestores podem cadastrar ou editar imóveis; as mudanças são feitas no catálogo compartilhado e aparecem no outro projeto que usa o `novabase`. A ordem guarda o UUID de origem.
- A aba Equipe de `/pessoas` consulta `public.people` em tempo real. Essa tabela registra a equipe e os vistoriadores. O perfil do Novo Gestor é atribuído quando o acesso é habilitado.
- O Auth.js mantém a identificação de acesso, o perfil, o hash da senha e o vínculo da pessoa no schema `novo_gestor`. Prestadores novos usam o WhatsApp com DDD e a senha. Contas cadastradas com e-mail continuam entrando por e-mail. A sessão consulta o nome e a atividade de uma pessoa vinculada em `public.people`. Desativar a pessoa na origem revoga o acesso vinculado.
- A abertura autenticada registra separadamente a conta que abriu a ordem e o nome, o WhatsApp e o vínculo declarado (inquilino ou proprietário) de quem relatou o problema.

A área **Pessoas** reúne equipe, prestadores, inquilinos, proprietários e todas as contas. Somente administradores gerenciam acessos. Use **Habilitar acesso** para um integrante do cadastro compartilhado, **Criar acesso** para outras contas e **Adicionar prestador** em Prestadores. O acesso de prestador usa WhatsApp com DDD. Nos demais perfis, informe pelo menos um nome de usuário, telefone com DDD ou e-mail. Cada identificador é exclusivo e permite entrar com a senha. Para definir um usuário, comece com uma letra e use de 3 a 40 caracteres entre letras sem acento, números, ponto, hífen e sublinhado. O sistema salva o usuário em minúsculas. A senha inicial deve ter de 4 a 128 caracteres.

Para provisionar um acesso pelo terminal, defina `NOVO_GESTOR_PASSWORD` com uma senha inicial individual. O comando exige o UUID da pessoa para contas da equipe.

```sh
npm run acesso:habilitar -- email@imobiliaria.example GESTOR UUID_DA_PESSOA
```

Para habilitar um prestador vinculado pelo comando, informe o WhatsApp no primeiro argumento e o perfil `PRESTADOR`.

### Contatos de manutenção

A tabela privada Contact armazena nome, WhatsApp e vínculo. Administradores, gestores e atendentes podem consultar e criar contatos. A gestão pode corrigir nomes e telefones. Nenhum contato concede permissão de login ou comprova a titularidade de um imóvel. A criação de uma ordem interna salva o contato na mesma transação. O sistema reutiliza a combinação de nome normalizado, número e vínculo. O mesmo telefone pode servir a mais de uma pessoa.

Ao selecionar um imóvel, a abertura sugere solicitantes anteriores. Pesquise em todo o cadastro com dois ou mais caracteres do nome ou telefone. A ordem preserva os dados informados na abertura, inclusive após edições do contato. A gestão pode conferir e vincular chamados públicos e ordens antigas na tela da ordem. As páginas antigas /usuarios e /equipe redirecionam à área Pessoas.

## Painel de manutenção

A equipe interna entra em /gestao. Os indicadores abrem a lista correspondente e podem se sobrepor. Uma ordem aberta pode também estar atrasada e pendente. As ordens abertas excluem canceladas e finalizadas. Serviços pendentes incluem chamados novos, cotação, aprovação e agendamento, até começar a execução. O atraso usa o prazo de atendimento da ordem. A visão de hoje considera apenas prazos ainda não vencidos. O gráfico conta entradas por dia de São Paulo, incluindo as que já foram encerradas.

Na lista e no Kanban, combine a fila com busca, categoria, urgência e o filtro pessoal. No quadro, os atalhos levam à etapa escolhida. A abertura permite repetir a pesquisa do imóvel sem descartar o restante do formulário.

Em /financeiro, administradores e gestores consultam aprovações de todo o período, exceto canceladas. A pagar inclui serviços terminados sem confirmação. O painel mostra somente o valor aprovado no mês atual. O controle de notas e recibos registra a referência e o recebimento no histórico interno. Reabrir uma pendência preserva o registro anterior. A confirmação de pagamento continua com o solicitante ou prestador autorizado.

## Persistência

A migração `user_access_management` adiciona `sessionVersion` e concede ao papel de execução a permissão de excluir em `novo_gestor."User"`. O servidor confere o perfil do operador e os vínculos dentro da transação. A migração `attendant_role` adiciona `ATENDENTE` ao mesmo banco. No banco existente, o histórico de migrações é mantido pelo Supabase. Não reaplique as migrações iniciais pelo Prisma.

As ordens, credenciais de acesso e metadados de anexos ficam no schema privado `novo_gestor` do mesmo banco. O papel de execução lê colunas específicas de `public.properties` e `public.people`; em `public.properties`, também pode inserir e atualizar apenas as colunas do endereço e código SAMI. Não pode apagar imóveis nem alterar as demais colunas do catálogo. Os contatos do solicitante são mostrados à gestão e ao prestador atribuído depois da aprovação; prestadores convidados para cotação não os veem.

As migrações SQL em `prisma/migrations` descrevem a estrutura do Prisma. O schema no Supabase foi provisionado pela ferramenta de migração do Supabase, com essa estrutura e grants específicos. Aplique mudanças futuras no schema `novo_gestor` pela mesma ferramenta e compare com o Prisma. O papel usado pelo aplicativo tem acesso de dados, e a conexão administrativa para inspeção do Prisma fica em `NOVABASE_MIGRATION_URL`.

Arquivos ficam no bucket privado imogestor-private do Supabase Storage do novabase. Configure NOVABASE_STORAGE_KEY como segredo exclusivo do servidor em todos os ambientes. O banco guarda os vínculos e metadados. A tabela MediaBlob, vazia na transição, permanece apenas por compatibilidade de esquema. Fotos são convertidas em WebP quando o resultado ocupa menos espaço. Os PDFs são mantidos como enviados. As rotas autenticadas /api/anexos/[key] e /api/documentos/[id] validam o usuário em cada leitura.

Nos três formulários de manutenção, um navegador com suporte a WebCodecs tenta comprimir MP4 e WebM antes do envio. O conversor é carregado sob demanda. Mantém a orientação, verifica faixas de áudio e duração e exige redução de pelo menos 12%. O lado maior pode chegar a 1920 ou 1280 pixels, conforme o espaço disponível. O usuário pode selecionar **Manter vídeos originais** antes do envio. O Storage recebe apenas a versão escolhida. O envio com vídeo admite até 4 MB no conjunto, reservando margem para o formulário na Vercel. Se o navegador não puder converter ou o vídeo não couber, use um trecho mais curto.

Se a aprovação exigir nota fiscal ou recibo, o prestador aprovado e atribuído pode enviar o documento desde o agendamento, inclusive após o pagamento. Use PDF ou imagem de até 4 MB. A interface tenta reduzir fotos maiores antes do envio. O Financeiro mostra os arquivos em **A conferir**. A gestão registra o recebimento com a referência ou reabre a pendência. Versões anteriores permanecem acessíveis à gestão e ao prestador responsável. A migração private_financial_documents cria somente os metadados no esquema privado.

O certificado público da CA do Supabase fica em `certs/supabase-prod-ca-2021.crt` e é incluído nos pacotes de rotas pelo rastreamento de arquivos do Next.js, mantendo `sslmode=verify-full` no Vercel.

## Abertura, cotação e laudo

- `/abrir-chamado` aceita código SAMI, CPF com formato e dígitos válidos, descrição, contato e anexos. O chamado recebe protocolo e entra em triagem para conferência do vínculo. A nota interna registra o final do CPF. Para /acompanhar, a abertura grava um HMAC do telefone normalizado e do CPF usando AUTH_SECRET. Trocar esse segredo sem uma estratégia de rotação invalida as consultas anteriores. A consulta lista apenas chamados abertos fora da lixeira e limita tentativas por origem e número. Ordens internas ou anteriores sem chave ficam fora da consulta.
- O administrador habilita prestadores em `/pessoas?grupo=prestadores`. A gestão gera convites na seção Orçamentos e seleciona as propostas que vão para aprovação. A lista da ordem oferece links individuais para copiar ou abrir no WhatsApp. O Kanban do prestador mostra cotações abertas, a própria proposta aguardando aprovação e, após o aceite, somente a ordem atribuída a ele nas etapas de agendamento, execução, término e pagamento.
- O link `/aprovar/[token]` pode ser copiado e compartilhado com o aprovador. Expira em sete dias. A geração de um novo link encerra o anterior. Ao aprovar, a pessoa define o início e o término do serviço, quem paga (proprietário, inquilino ou condomínio) e se precisa de nota fiscal ou recibo. O prazo SLA aparece para orientar a escolha. O aceite registra data, nome informado e IP quando identificado. Se todas as propostas forem recusadas, a ordem volta para cotação. Configure `PUBLIC_APP_URL` com a URL externa da instância para links enviados fora do computador local.
- Depois do término do serviço, o solicitante da ordem ou o prestador atribuído pode confirmar o pagamento ou devolvê-lo a pendente. A ordem só passa a finalizada quando o pagamento é confirmado; a data de finalização inicia o prazo da garantia.
- A ficha em `/imoveis/[id]` reúne ordens, valores aprovados e garantias vigentes. O custo exclui ordens canceladas.
- A rota `/api/ordens/[id]/laudo` libera o PDF para perfis autorizados quando a ordem está finalizada. O laudo traz ocorrência, orçamento, aceite, linha do tempo visível e fotos antes/depois.

Se houver proxy na implantação, configure `TRUSTED_CLIENT_IP_HEADER` com o cabeçalho que o proxy sobrescreve com o IP real. A abertura pública limita tentativas por origem.

## Verificação

```sh
npm run lint
npm run typecheck
npm run build
```
