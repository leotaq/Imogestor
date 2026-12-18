# Imogestor · Da solicitação ao pagamento

## Recuperar uma ordem excluída

Com o perfil **Administrador**, abra [Ordens de serviço → Lixeira](https://imogestor-lilac.vercel.app/ordens/lixeira). Busque o protocolo ou parte da descrição. Confira o imóvel, a data de exclusão e a etapa. Clique em **Restaurar**. O sistema abre a ordem recuperada com o mesmo protocolo, histórico, arquivos e pagamentos.

Se a etapa era **Aguardando aprovação**, gere e compartilhe um novo link. O anterior permanece inválido. Uma ordem cancelada continua cancelada e uma ordem paga continua finalizada.

## Acompanhar chamados sem conta

Abra [Acompanhar chamados](https://imogestor-lilac.vercel.app/acompanhar) e informe o telefone com DDD e o CPF usados na abertura. Clique em **Consultar chamados**. A lista mostra o protocolo, a categoria, a abertura, a etapa e as datas agendadas de cada chamado em aberto. Use **Nova consulta** ao terminar.

Se o telefone é compartilhado, cada pessoa deve informar o próprio CPF. Chamados encerrados, cancelados ou na lixeira ficam fora da lista. Para ordens antigas ou abertas pela equipe, informe o protocolo à imobiliária.

## Exemplo de atendimento · Vazamento na cozinha

1. **Inquilino** — Acesse [Abrir chamado](https://imogestor-lilac.vercel.app/abrir-chamado) sem login. Informe código do imóvel, CPF, nome e telefone. Selecione **Inquilino**, a categoria **Hidráulica** e a urgência. Descreva onde está o vazamento em pelo menos 15 caracteres, anexe uma foto se possível e clique em **Enviar chamado**. Guarde o protocolo.
2. **Gestora** — Entre em [Ordens de serviço](https://imogestor-lilac.vercel.app/ordens) e abra **Todas as solicitações**. Localize o protocolo. Confira o imóvel e o vínculo declarado. Use **Salvar contato em Pessoas** para reutilizar os dados. A abertura pública não cria conta nem vincula o chamado a um login.
3. **Gestora** — Em **Triagem**, escolha a responsabilidade, deixe o prestador **A definir** para comparar propostas e clique em **Salvar triagem**. Em **Andamento**, escolha **Em cotação** e clique em **Atualizar status**.
4. **Gestora e prestadores** — Em **Orçamentos**, selecione cada prestador e clique em **Gerar convite**. Use **Abrir WhatsApp** ou **Copiar link** e envie o convite individualmente. Cada prestador entra com sua própria conta, informa mão de obra, materiais, prazo, garantia e descrição e clica em **Enviar orçamento**. Ele só vê a própria proposta.
5. **Gestora e proprietário** — Marque as propostas que o proprietário deve avaliar, informe o nome dele e clique em **Gerar link de aprovação**. Envie o link ao proprietário. Ele seleciona a proposta, informa o nome, as datas de início e término, quem paga e se exige nota ou recibo. Depois clica em **Aprovar orçamento**. O link vale por até sete dias.
6. **Gestora e prestador** — Na data combinada, a gestora muda o andamento para **Em execução**. O prestador usa **Adicionar anexos** para registrar ao menos uma foto antes e outra depois, cada uma na etapa correspondente. Em **Andamento**, seleciona **Terminado · aguardando pagamento** e atualiza o status.
7. **Prestador e financeiro** — Se houver nota ou recibo, o prestador anexa o documento à ordem e clica em **Enviar para conferência**. Em [Financeiro → A conferir](https://imogestor-lilac.vercel.app/financeiro?grupo=conferir), a gestão confere o arquivo, preenche o número ou referência e clica em **Registrar recebimento**.
8. **Pagamento** — Após receber, o prestador atribuído clica em **Confirmar pagamento** na ordem. O status passa para **Finalizado · pago**. Registrar o recebimento do documento é uma etapa separada. Em ordens vinculadas a uma conta de inquilino, esse inquilino também pode confirmar o pagamento.
