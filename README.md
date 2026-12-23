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
- Use **Editar** para atualizar nome, contato, perfil ou senha. Uma senha em branco na edição mantém a atual. Mudanças de identificação de login, perfil, senha ou situação invalidam as sessões anteriores.
- **Excluir usuário** requer confirmação e só está disponível sem imóveis, ordens, cotações, convites, anexos ou registros de histórico vinculados. **Desativar** bloqueia o login e preserva os vínculos. Essas ações afetam apenas o acesso ao Novo Gestor.
- O seletor de imóveis consulta `public.properties` no momento da busca, pelo COD do imóvel ou pelo endereço. Na abertura da ordem, administradores e gestores podem cadastrar ou editar imóveis; as mudanças são feitas no catálogo compartilhado e aparecem no outro projeto que usa o `novabase`. A ordem guarda o UUID de origem.
- Use **Pessoas → Equipe → Criar acesso** para cadastrar funcionários diretamente no Imogestor, com um ou mais cargos.
- O Auth.js usa os dados de acesso do esquema privado `novo_gestor`. O catálogo legado de pessoas está desabilitado em produção.
- A abertura autenticada registra separadamente a conta que abriu a ordem e o nome, o WhatsApp e o vínculo declarado (inquilino ou proprietário) de quem relatou o problema.

A área **Pessoas** reúne equipe, prestadores, inquilinos, proprietários e todas as contas. Somente administradores gerenciam acessos.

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

As ordens, credenciais de acesso e metadados de anexos ficam no schema privado `novo_gestor` do mesmo banco. O papel de execução lê colunas específicas de `public.properties`; em `public.properties`, também pode inserir e atualizar apenas as colunas do endereço e COD do imóvel. Não pode apagar imóveis nem alterar as demais colunas do catálogo. Os contatos do solicitante são mostrados à gestão e ao prestador atribuído depois da aprovação; prestadores convidados para cotação não os veem.

As migrações SQL em `prisma/migrations` descrevem a estrutura do Prisma. O schema no Supabase foi provisionado pela ferramenta de migração do Supabase, com essa estrutura e grants específicos. Aplique mudanças futuras no schema `novo_gestor` pela mesma ferramenta e compare com o Prisma. O papel usado pelo aplicativo tem acesso de dados, e a conexão administrativa para inspeção do Prisma fica em `NOVABASE_MIGRATION_URL`.

Arquivos ficam no bucket privado imogestor-private do Supabase Storage do novabase. Configure NOVABASE_STORAGE_KEY como segredo exclusivo do servidor em todos os ambientes. O banco guarda os vínculos e metadados. A tabela MediaBlob, vazia na transição, permanece apenas por compatibilidade de esquema. Fotos são convertidas em WebP quando o resultado ocupa menos espaço. Os PDFs são mantidos como enviados. As rotas autenticadas /api/anexos/[key] e /api/documentos/[id] validam o usuário em cada leitura.

Nos três formulários de manutenção, um navegador com suporte a WebCodecs tenta comprimir MP4 e WebM antes do envio. O conversor é carregado sob demanda. Mantém a orientação, verifica faixas de áudio e duração e exige redução de pelo menos 12%. O lado maior pode chegar a 1920 ou 1280 pixels, conforme o espaço disponível. O usuário pode selecionar **Manter vídeos originais** antes do envio. O Storage recebe apenas a versão escolhida. O envio com vídeo admite até 4 MB no conjunto, reservando margem para o formulário na Vercel. Se o navegador não puder converter ou o vídeo não couber, use um trecho mais curto.

Se a aprovação exigir nota fiscal ou recibo, o prestador aprovado e atribuído pode enviar o documento desde o agendamento, inclusive após o pagamento. Use PDF ou imagem de até 4 MB. A interface tenta reduzir fotos maiores antes do envio. O Financeiro mostra os arquivos em **A conferir**. A gestão registra o recebimento com a referência ou reabre a pendência. Versões anteriores permanecem acessíveis à gestão e ao prestador responsável. A migração private_financial_documents cria somente os metadados no esquema privado.

O certificado público da CA do Supabase fica em `certs/supabase-prod-ca-2021.crt` e é incluído nos pacotes de rotas pelo rastreamento de arquivos do Next.js, mantendo `sslmode=verify-full` no Vercel.

## Abertura, cotação e laudo

- `/abrir-chamado` aceita COD do imóvel, CPF com formato e dígitos válidos, descrição, contato e anexos. O chamado recebe protocolo e entra em triagem para conferência do vínculo. A nota interna registra o final do CPF. Para /acompanhar, a abertura grava um HMAC do telefone normalizado e do CPF usando AUTH_SECRET. Trocar esse segredo sem uma estratégia de rotação invalida as consultas anteriores. A consulta lista apenas chamados abertos fora da lixeira e limita tentativas por origem e número. Ordens internas ou anteriores sem chave ficam fora da consulta.
- O administrador habilita prestadores em `/pessoas?grupo=prestadores`. A gestão gera convites na seção Orçamentos e seleciona as propostas que vão para aprovação. A lista da ordem oferece links individuais para copiar ou abrir no WhatsApp. O Kanban do prestador mostra cotações abertas, a própria proposta aguardando aprovação e, após o aceite, somente a ordem atribuída a ele nas etapas de agendamento, execução, término e pagamento.
- O link `/aprovar/[token]` pode ser copiado e compartilhado com o aprovador. Expira em sete dias. A geração de um novo link encerra o anterior. Ao aprovar, a pessoa define o início e o término do serviço, quem paga (proprietário, inquilino ou condomínio) e se precisa de nota fiscal ou recibo. O prazo SLA aparece para orientar a escolha. O aceite registra data, nome informado e IP quando identificado. Se todas as propostas forem recusadas, a ordem volta para cotação. Configure `PUBLIC_APP_URL` com a URL externa da instância para links enviados fora do computador local.
- Depois do término do serviço, o solicitante da ordem ou o prestador atribuído pode confirmar o pagamento. Somente o administrador ou o gestor patrimonial responsável pela ordem pode devolver o pagamento a pendente. A ordem só passa a finalizada quando o pagamento é confirmado; a data de finalização inicia o prazo da garantia.
- A ficha em `/imoveis/[id]` reúne ordens, valores aprovados e garantias vigentes. O custo exclui ordens canceladas.
- A rota `/api/ordens/[id]/laudo` libera o PDF para perfis autorizados quando a ordem está finalizada. O laudo traz ocorrência, orçamento, aceite, linha do tempo visível e fotos antes/depois.

Se houver proxy na implantação, configure `TRUSTED_CLIENT_IP_HEADER` com o cabeçalho que o proxy sobrescreve com o IP real. A abertura pública limita tentativas por origem.

## Verificação

```sh
npm run lint
npm run typecheck
npm run build
```

## Gestão patrimonial

O perfil `GESTOR_PATRIMONIAL` usa a carteira compartilhada. Em **Ordens de serviço**, escolha **Sem responsável**, abra uma ordem em andamento e clique em **Assumir ordem**. Para transferir, selecione outro gestor patrimonial ativo e informe o motivo. O administrador também pode assumir e intervir em transferências. Uma nova atribuição não muda o solicitante nem o prestador. O histórico é interno.

**Sob minha responsabilidade** filtra pelo gestor atual e **Minhas solicitações** pela autoria da abertura. Os dois filtros podem ser combinados na lista e no Kanban. O novo responsável vê as transferências ainda não lidas no topo de Ordens. Marcar como lida apenas remove o aviso. Uma nova transferência substitui o aviso anterior e preserva o histórico.

Em **Pessoas → Prestadores**, o gestor patrimonial organiza as especialidades dos prestadores cadastrados. A administração das contas continua exclusiva do administrador. No Financeiro, o gestor patrimonial consulta valores e documentos, sem confirmar pagamentos ou registrar a conferência fiscal.

### Preparação do banco e testes

Antes de liberar o perfil, aplicar em ambiente controlado a migração `supabase/migrations/20261221000000_gestor_patrimonial.sql` sobre o esquema existente e gerar o Prisma Client. As ordens existentes começam sem gestor. Sem a tabela nova, os controles de atribuição ficam ocultos. Não criar contas com o novo perfil antes de migrar o banco.

Os testes unitários rodam com `node --import tsx --test tests/*.test.ts`. Para validar a concorrência, apontar NOVABASE_DATABASE_URL para um PostgreSQL de teste em 127.0.0.1, com o esquema migrado, e executar `node --import tsx tests/assignments.integration.mjs`. O teste cria contas e uma ordem temporárias, removendo-as ao terminar.

## Central de notificações

Aplicar primeiro a migração de gestão patrimonial e depois `supabase/migrations/20261221010000_central_notificacoes.sql`. Gerar o cliente Prisma antes de compilar. Administradores e gestores patrimoniais acessam o sino e a rota `/notificacoes`. O histórico de uma ordem continua na própria ordem.

A fila deriva das ordens abertas e dos eventos atuais. A leitura é pessoal e a estrela é compartilhada. Marcar uma transferência como lida também remove o aviso da lista de ordens. A aba WhatsApp registra confirmações manuais de envio, sem disparos externos. Somente administradores dispensam pendências. A central não envia mensagens nem confirma recebimentos.

O sino consulta o servidor a cada minuto e ao retornar à janela. O resumo diário e os lembretes individuais de emergência usam o armazenamento local do navegador por conta e dia de Brasília. Dependem de uma aba aberta e da permissão do navegador para desktop. O som pode depender de interação prévia. Não há serviço de push com o navegador fechado. Por padrão, os avisos visuais funcionam de segunda a sexta das 8h às 18h, sem plantonistas, som ou avisos de desktop. O administrador configura o expediente e a lista de plantão fora desse horário. O sino continua acessível mesmo em horário silencioso.

### Mensagens manuais pelo WhatsApp

Em **Notificações → WhatsApp pendente** ou **Ordem → Comunicação**, administradores e gestores patrimoniais revisam uma mensagem por vez. Configure `PUBLIC_APP_URL` com a origem pública do Imogestor para gerar os links dos convites. Para aprovação, cole o link vigente obtido em Orçamentos. A revisão valida a origem, a ordem e a validade do link. Cada convite recebe seu próprio link.

A revisão reserva a pendência por dez minutos. Confirme nome, número e texto antes de abrir o WhatsApp Desktop ou copiar a mensagem. Envie pelo aplicativo e volte para confirmar manualmente. A confirmação registra o responsável, o horário, o tipo de mensagem, o nome e os quatro últimos dígitos em histórico interno. Ela não comprova entrega ou leitura. O adiamento retira a pendência da central por 24 horas. A ordem permite retomá-la antes disso.

Somente administradores alteram os modelos compartilhados em `/notificacoes/modelos`. A edição na revisão vale para um envio. Para demonstrações isoladas com dados fictícios, inicie o servidor com `WHATSAPP_DEMO=1`. Nesse modo, o botão simula a abertura e as confirmações continuam gravadas no banco de teste. O módulo utiliza as tabelas da Central.

### Reparo pelo proprietário

Após a Central, aplique `supabase/migrations/20261221020000_owner_repair.sql` e gere o cliente Prisma. Defina `PUBLIC_APP_URL` com o endereço público da aplicação. Em uma ordem de responsabilidade do proprietário, em cotação ou aguardando aprovação e sem visita marcada, o responsável pela ordem pode gerar um link de uso único válido por sete dias. Confira a identidade e o contato antes de compartilhar o link e antes de aceitar o pedido. O link permite enviar uma resposta sem conta e não comprova identidade.

O pedido pausa novas contratações. Ao aceitar, a equipe preserva os orçamentos, remove a indicação prévia de prestador e invalida o link de aprovação. A ordem passa a execução e o prazo vence ao fim do dia em São Paulo. Uma nova proposta mantém o prazo aceito até nova decisão. A Central sinaliza atrasos e oferece cobrança manual pelo WhatsApp.

O responsável pode gerar um link para relato de conclusão ou validar o serviço diretamente. Fotos, documentos, confirmação do inquilino e vistoria são conferidos pelo gestor e registrados na ordem. O formulário público de conclusão aceita um relato e até cinco fotos da câmera ou galeria. Aplique também a migração `supabase/migrations/20261221030000_repair_photos.sql` antes de atualizar a aplicação. O navegador reduz imagens de até 10 MB cada para até 4 MB no total. O servidor valida o conteúdo e guarda as fotos como anexos privados de execução após o serviço. Se Fotos estiver marcada, é necessário enviar ao menos uma foto neste relato, mesmo que a ordem já tenha outros anexos. O gestor precisa conferir a comprovação para encerrar a ordem. A validação encerra a ordem sem registrar pagamento. A retomada pela imobiliária exige justificativa e devolve reparos em execução para cotação.

### Ordens internas e conferência de garantias

Após as migrações da gestão patrimonial e da central, aplique `20261221040000_internal_order.sql` e gere o cliente Prisma. Sem a tabela de ordens internas, o formulário mantém a abertura convencional.

Em **Nova ordem → Ordem interna**, o gestor de locações ou administrador escolhe o imóvel e um gestor patrimonial ativo. A triagem inicial e a saída de Novo chamado ficam com o responsável. A gestão pode incluir e remover participantes enquanto a ordem estiver aberta. A central apresenta uma pendência por contato na etapa atual. Convites, aprovações e documentos continuam com os destinatários próprios. Só administradores e gestores patrimoniais preparam os envios manuais pelo WhatsApp.

Em Novo chamado ou Em cotação, a equipe vê possíveis garantias de orçamentos aprovados de serviços finalizados do mesmo imóvel e categoria. A vigência é calculada a partir da finalização. O registro da conferência é compartilhado, pode ser reaberto e não altera a cotação.

### Acionamento de garantia

A migração `20261221050000_warranty_claim.sql` vincula o reparo ao orçamento original. Após a conferência, o gestor patrimonial responsável confirma a cobertura integral e escolhe **Acionar garantia**. O sistema encerra a cotação pendente, atribui o serviço ao prestador original e gera a pendência de WhatsApp para combinar a visita. A execução exige agendamento e a conclusão exige fotos de antes e depois. O gestor valida o serviço sem lançamento financeiro e sem renovar a garantia original.

### Histórico físico do imóvel

A migração `20261221060000_property_event.sql` habilita a linha do tempo em Imóveis → Ficha do imóvel. Registros de vistoria, divergência, manutenção e preparação para nova locação são internos à gestão. Uma divergência permanece aberta até o registro da solução. Quando vinculada a uma ordem, a solução exige serviço finalizado. O histórico conserva o registro original e a autoria da solução. Use apenas descrições físicas, sem dados pessoais ou contratuais.

O teste `tests/history.integration.mjs` requer banco local migrado com ao menos um imóvel e reverte os dados de teste.

### Indicadores de desempenho

A rota `/indicadores` requer a Central de Notificações e fica disponível para administradores e gestores patrimoniais. Use o filtro de 7, 30 ou 90 dias (inclui hoje em Brasília) e o responsável atual. Transferências mudam a carteira consultada. Os números não avaliam individualmente o autor de cada ação.

O painel usa confirmações manuais, separa dispensas e mede a primeira resposta após a triagem. A espera por decisão começa na primeira emissão do link de cada rodada. As pendências atuais independem do período. Um acionamento de garantia ou um vínculo manual no detalhe da ordem sinaliza reincidência. A equipe pode remover um vínculo manual incorreto. Ordens da mesma categoria não são automaticamente classificadas como recorrentes.

### Revisão técnica

Aplique a migração `20261221070000_technical_review.sql` e gere o cliente Prisma. Na ordem concluída ou finalizada, solicitantes e proprietários autenticados com acesso à ordem podem contestar o serviço. A gestão também registra relatos recebidos fora do sistema. O gestor patrimonial responsável ou administrador pode decidir ou pedir retorno ao prestador da ordem. A Central acompanha os retornos, inclusive em ordens antigas. A confirmação de mensagem continua manual.

O prestador recebe a orientação de retorno na ordem e registra o resultado. O gestor valida ou solicita nova intervenção. A revisão não altera pagamento, valores ou a data de finalização do serviço. O histórico completo da revisão fica reservado à gestão e a decisão final aparece na ordem do solicitante. A consulta pública sem login permanece inalterada.

### Prazos e acompanhamento do piloto

O administrador define os prazos por urgência em horas inteiras de 1 a 8760. A alteração vale para novas ordens e mudanças de urgência. Os prazos existentes são preservados. O administrador ou gestor patrimonial responsável pode ajustar uma ordem com justificativa. A contagem começa na abertura e mantém os compromissos de visita e de reparo pelo proprietário.

Ao reagendar, confira os novos avisos da visita. Ao revogar um convite em aberto, informe o motivo. Os demais prestadores mantêm seus links e um novo convite gera outro link. Após restaurar uma ordem, revise contatos e links antes de retomar a comunicação. Adiamentos e dispensas registram o motivo e a versão do modelo. A cobrança de documento fiscal pode continuar após o pagamento.

Consulte o [roteiro de validação local](docs/validacao-piloto.md).

## Cargos e vistorias

A migração `supabase/migrations/20261221080000_multiple_roles_inspector.sql` adiciona o cargo Vistoriador e preserva o cargo inicial das contas existentes. Aplique-a depois das migrações anteriores e antes de publicar esta versão. Gere o cliente Prisma após a alteração.

Em **Pessoas → Equipe** ou **Todos os acessos**, o administrador define o cargo inicial e os demais cargos da mesma conta. Alterações nos cargos invalidam sessões anteriores. A pessoa pode trocar a função em uso pelo menu lateral ou em **Minha conta**. Cada ação usa as permissões da função escolhida. Novos registros da linha do tempo identificam a função utilizada.

A barra lateral separa **Vistorias** e **Manutenções**. A área de Vistorias já possui acesso por cargo. Solicitações, agenda, avisos e histórico ficam em /vistorias. A execução e os laudos ficam no SAMI. Aplique também a migração 20261221100000_inspection_sami.sql após as de vistorias. Consulte [o guia de vistorias](docs/vistorias.md).

Para testar no banco fictício local, execute `tests/roles.integration.mjs` com `WHATSAPP_DEMO=1` e a URL PostgreSQL de loopback. O script `tests/seed-inspections-demo.mjs` cria duas contas fictícias nesse ambiente.
