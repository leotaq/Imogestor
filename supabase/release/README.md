# Implantação inicial do Imogestor

Os arquivos desta pasta registram a instalação limpa de dezembro de 2026. Não fazem parte das migrações incrementais e não devem ser reaplicados. A base já contém as alterações até 20261223110000_contracts. Confira o histórico antes de usar ferramentas que aplicam migrações pendentes.

O esquema privado novo_gestor contém os dados operacionais. O catálogo compartilhado public.properties conserva os identificadores dos imóveis. Cadastre pessoas em Pessoas → Equipe → Criar acesso. As contas desta instalação não aceitam vínculos com o cadastro legado.

A preparação usou o SQL gerado pelo Prisma com restrições adicionais, gatilhos e políticas de acesso. A ativação exige uma cópia verificada e a variável de sessão imogestor.owner_login definida para um administrador ativo. A troca de nomes dos esquemas mantém a versão anterior isolada. O novo administrador tem um identificador de sessão independente.

## Recuperação

Interrompa gravações, faça uma cópia da operação atual e ensaie a restauração em uma base isolada. Valide os imóveis e preserve todas as alterações posteriores ao corte. Para recuperar a versão anterior por completo, use o esquema legado com a versão anterior da aplicação, revendo os privilégios e desativando acessos obsoletos antes de liberar tráfego.

O arquivo lógico OpenPGP contém linhas e metadados dos quatro esquemas de aplicação. Confira SHA256SUMS, descriptografe com a chave privada em ambiente restrito e carregue cada conjunto rows_json em tabelas compatíveis com a origem. Verifique as contagens, chaves e vínculos antes de promover. Esse arquivo não inclui o serviço de autenticação ou arquivos de Storage. A chave privada e os arquivos de dados devem permanecer fora deste repositório.
