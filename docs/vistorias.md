# Imogestor · Vistorias

Atualizado em 22/12/2026 · Ambiente local

[Solicitações](http://127.0.0.1:3114/vistorias) · [Agenda](http://127.0.0.1:3114/vistorias/agenda) · [Histórico](http://127.0.0.1:3114/vistorias/historico)

O Imogestor organiza os pedidos e a agenda. A equipe realiza e documenta a vistoria no SAMI, onde ficam ambientes, fotos e laudos. A confirmação no Imogestor é manual, sem sincronização com o SAMI.

## Rotina da equipe

1. A gestora abre **Nova solicitação**, escolhe o imóvel e o tipo, indica prioridade, retirada das chaves, contato e observações de acesso. Pode atribuir o vistoriador na abertura ou depois.
2. Escolha ocupação, desocupação, revistoria, fotográfica ou conhecimento do imóvel. Para revistoria, indique uma solicitação anterior finalizada ou uma referência externa.
3. A gestão ou o vistoriador responsável registra data, início e término. Consulte a agenda por vistoriador. O sistema impede horários sobrepostos para a mesma pessoa.
4. Se a visita não puder ocorrer, peça reagendamento e informe o motivo. O horário fica livre e o pedido aguarda nova data. A gestão pode trocar o responsável ou cancelar o pedido.
5. Após realizar a vistoria no SAMI, o responsável seleciona **Informar realização no SAMI**. A ação fica disponível a partir do início agendado. A solicitação passa a **Realizada**.
6. A gestão ou a administração seleciona **Encerrar solicitação**. A solicitação passa a **Finalizada** e entra no histórico do imóvel. Consulte também as canceladas em **Histórico**.

Quem acumula funções deve selecionar a função em uso. O vistoriador vê os pedidos atribuídos a ele. Os avisos pelo WhatsApp continuam manuais.

## Transição

A migração 20261221100000_inspection_sami.sql foi aplicada apenas ao banco local. Pedidos em execução voltam para a agenda, os em revisão passam a realizados e os em correção aguardam reagendamento. Dados antigos de laudos permanecem no banco, sem tela de laudo neste módulo.
