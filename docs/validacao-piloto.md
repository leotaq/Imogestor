# Imogestor · Validação do piloto local

No Mac de desenvolvimento, abra [o ambiente de teste](http://127.0.0.1:3114/entrar). Se estiver desligado, execute `outputs/Validar-Revisao.command` na pasta que contém o repositório e mantenha o Terminal aberto. Esse atalho executa a versão compilada da demonstração. Para testar alterações futuras, atualize a compilação isolada.

## Conferência no navegador

Use os dados fictícios e confira o aviso de simulação antes de testar a comunicação. As ordens abaixo já passaram pelos fluxos e exibem o estado após os testes.

| Ordem ou painel | O que conferir |
| --- | --- |
| [Convites](http://127.0.0.1:3114/ordens/convite-piloto/comunicacao) | Bruno revogou o convite de Paulo e emitiu outro. Carlos manteve acesso. O link antigo de Paulo ficou inválido. |
| [Visita](http://127.0.0.1:3114/ordens/chaves-visita) | O reagendamento atualizou os avisos do prestador, da responsável pelas chaves e da proprietária. |
| [Restauração](http://127.0.0.1:3114/ordens/restaurar-piloto/comunicacao) | A comunicação ficou suspensa até a conferência. O histórico distingue adiamento e dispensa. |
| [Documento fiscal](http://127.0.0.1:3114/ordens/documento-piloto) | Receber, reabrir e receber o documento novamente alterou a pendência e preservou o pagamento de R$ 120. |
| [Revisão técnica](http://127.0.0.1:3114/ordens/revisao-teste) | Confira o retorno do prestador e a decisão da gestão no histórico da ordem. |
| [Indicadores](http://127.0.0.1:3114/indicadores) | A dispensa alterou a contagem de dispensas e preservou a de envios. |

## Cobertura automatizada

Execute `npm run typecheck`, `npm run lint` e `node --import tsx --test tests/*.test.ts` no repositório. Para integração, use exclusivamente PostgreSQL local descartável com migrações e dados fictícios do piloto, chave de armazenamento vazia, segredo de sessão de teste e `WHATSAPP_DEMO=1`. Confirme que `NOVABASE_DATABASE_URL` aponta para o banco local antes de executar cada arquivo com `node --import tsx tests/NOME.integration.mjs`.

- **Fila e triagem** — pilot, internal e order-flow cobrem o piloto de dez ordens, permissões, abertura pública e interna, contatos, prazos, convites, comunicação e pagamentos.
- **Carteira compartilhada** — assignments verifica disputa pela atribuição, transferência justificada, autoria e histórico.
- **Ciclo do imóvel** — history verifica vínculos, divergências e soluções. repair cobre proposta, renegociação, fotos e validação do gestor. claim cobre a garantia sem nova cobrança.
- **Revisão técnica** — review verifica contestação, retorno, privacidade e preservação financeira.

A simulação usa armazenamento local ou em memória. Ela não valida o armazenamento remoto, entrega ou leitura pelo WhatsApp. O som e as notificações do macOS dependem do navegador e das permissões do dispositivo.
