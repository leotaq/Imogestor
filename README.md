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

- A tela /usuarios permite criar e editar contas do Novo Gestor, redefinir senha, trocar perfil e ativar ou desativar o acesso. Um gestor administra contas operacionais; somente administradores podem criar ou alterar contas de administrador e gestor. Uma pessoa vinculada mantém o nome vindo de public.people; excluir o acesso nunca exclui a pessoa do cadastro compartilhado.
- A exclusão permanente de uma conta só é permitida sem imóveis, ordens, cotações, convites, anexos ou histórico vinculados. Contas com histórico devem ser desativadas para preservar os registros, e o último administrador ativo não pode ser removido nem desativado.
- O seletor de imóveis consulta `public.properties` no momento da busca, pelo código SAMI ou pelo endereço. Na abertura da ordem, administradores e gestores podem cadastrar ou editar imóveis; as mudanças são feitas no catálogo compartilhado e aparecem no outro projeto que usa o `novabase`. A ordem guarda o UUID de origem.
- A tela `/equipe` consulta `public.people` em tempo real. Essa tabela registra a equipe e os vistoriadores. O perfil do Novo Gestor é atribuído quando o acesso é habilitado.
- O Auth.js mantém a identificação de acesso, o perfil, o hash da senha e o vínculo da pessoa no schema `novo_gestor`. Prestadores novos usam o WhatsApp com DDD e a senha. Contas cadastradas com e-mail continuam entrando por e-mail. A sessão consulta o nome e a atividade de uma pessoa vinculada em `public.people`. Desativar a pessoa na origem revoga o acesso vinculado.
- A abertura autenticada a partir da carteira de imóveis está disponível para administradores e gestores. Cada ordem registra o nome, o WhatsApp e o vínculo declarado (inquilino ou proprietário) de quem relatou o problema; isso não altera o cadastro de pessoas do novabase.

Para habilitar um acesso, defina `NOVO_GESTOR_PASSWORD` no terminal com uma senha inicial individual de 4 a 128 caracteres. O UUID é obrigatório para contas vinculadas à equipe.

```sh
npm run acesso:habilitar -- email@imobiliaria.example GESTOR UUID_DA_PESSOA
```

Para habilitar um prestador vinculado pelo comando, informe o WhatsApp no primeiro argumento e o perfil `PRESTADOR`. A [tela da equipe](http://localhost:3000/equipe) permite cadastrar prestadores diretamente com nome, WhatsApp e senha.

## Persistência

As ordens, credenciais de acesso e metadados de anexos ficam no schema privado `novo_gestor` do mesmo banco. O papel de execução lê colunas específicas de `public.properties` e `public.people`; em `public.properties`, também pode inserir e atualizar apenas as colunas do endereço e código SAMI. Não pode apagar imóveis nem alterar as demais colunas do catálogo. Os contatos do solicitante são mostrados à gestão e ao prestador atribuído depois da aprovação; prestadores convidados para cotação não os veem.

As migrações SQL em `prisma/migrations` descrevem a estrutura do Prisma. O schema no Supabase foi provisionado pela ferramenta de migração do Supabase, com essa estrutura e grants específicos. Aplique mudanças futuras no schema `novo_gestor` pela mesma ferramenta e compare com o Prisma. O papel usado pelo aplicativo tem acesso de dados, e a conexão administrativa para inspeção do Prisma fica em `NOVABASE_MIGRATION_URL`.

Fotos e vídeos são servidos pela rota autenticada `/api/anexos/[key]`. No modo de desenvolvimento, os arquivos ficam em `public/uploads`; em produção, os binários ficam na tabela `novo_gestor.MediaBlob` do mesmo PostgreSQL para persistirem entre execuções serverless. Cada arquivo continua limitado a 10 MB. O certificado público da CA do Supabase fica em `certs/supabase-prod-ca-2021.crt` e é incluído nos pacotes de rotas pelo rastreamento de arquivos do Next.js, mantendo `sslmode=verify-full` no Vercel.

## Abertura, cotação e laudo

- `/abrir-chamado` aceita código SAMI, CPF com formato e dígitos válidos, descrição, contato e anexos. O chamado recebe protocolo e entra em triagem para conferência do vínculo. O sistema registra somente os quatro últimos dígitos do CPF em nota interna.
- A gestão habilita prestadores em `/equipe`, gera convites na seção Orçamentos e seleciona as propostas que vão para aprovação. A lista da ordem oferece links individuais para copiar ou abrir no WhatsApp. O Kanban do prestador mostra cotações abertas, a própria proposta aguardando aprovação e, após o aceite, somente a ordem atribuída a ele nas etapas de agendamento, execução, término e pagamento.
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
