# Sistema de RH

Sistema interno de Recursos Humanos para controlar as pessoas de todas as filiais: cadastro completo do funcionário, transferências entre filiais, promoções e reajustes, afastamentos, desligamentos, documentos, advertências, atestados, EPI e desenvolvimento, tudo registrado numa linha do tempo.

- **Porta:** 3016 (configurável por `PORT` no `.env`)
- **Stack:** Python 3 + Flask, servido pelo Waitress; banco SQLite local (`dados/rh.db`); interface em HTML/CSS/JS puro, sem dependências externas
- **Acesso:** `http://SERVIDOR:3016`

## Como iniciar

```bat
iniciar.bat
```

ou manualmente:

```bash
pip install -r requirements.txt
python app.py             # só este computador (http://localhost:3016)
python app.py --producao  # Waitress, aceita acesso da rede
```

Se a porta já estiver em uso, o sistema não sobe e sai com código 3.

Na primeira execução o banco é criado com as 5 filiais (Parque Dez, Ponta Negra, Morada do Sol, Monte das Oliveiras e CD) e **dados fictícios** para testar: departamentos, cargos e 36 funcionários. Para começar só com as filiais, crie o `.env` com `DADOS_EXEMPLO=0` **antes** da primeira execução (ou apague a pasta `dados/` e rode de novo).

**Primeiro acesso:** enquanto não existe nenhum usuário, o sistema abre a tela *Configurar o sistema*, onde você cria o primeiro **administrador**. Depois disso, só entra quem tiver login.

## Onde ficam os dados

| Pasta | Conteúdo |
| --- | --- |
| `dados/rh.db` | Banco de dados |
| `dados/anexos/` | Documentos anexados (PDF, imagens…) |
| `dados/fotos/` | Fotos de perfil dos funcionários |
| `dados/backups/` | Cópia diária do banco, feita ao iniciar (mantém 30 dias) |
| `dados/segredo.key` | Chave que assina as sessões de login (gerada sozinha). Se apagar, todos precisam entrar de novo |

Para levar o sistema para outro computador com o que já foi cadastrado, copie a pasta `dados/` junto.

## Login e permissões

Cada pessoa entra com **login e senha** (as senhas ficam guardadas só como hash). Usuários são criados **dentro do sistema** por um administrador, no menu *Administração → Usuários*.

| Permissão | O que libera |
| --- | --- |
| **Administrador** | Tudo, inclusive criar usuários, redefinir senhas e dar permissões |
| **Cadastros**: só visualizar / visualizar e editar | Funcionários, atestados, documentos, departamentos, cargos, transferências, promoções, afastamentos e desligamentos. Quem só visualiza abre tudo, mas os formulários aparecem travados e sem botões de salvar |
| **Salários**: vê / não vê | Salários, faixas salariais dos cargos, folha nominal do painel e valores de reajuste na linha do tempo. Sem ela, os valores nem saem do servidor |
| **Filiais**: cria e altera / não | Criar, editar, desativar e excluir filiais |

As permissões são conferidas **no servidor**: esconder o botão é só conforto, a gravação também é barrada.

- O administrador cria o usuário com uma **senha provisória** (o sistema sugere uma). Por padrão, a pessoa é obrigada a trocá-la no primeiro acesso. A tela mostra os dados de acesso prontos para copiar.
- *Redefinir senha* gera uma nova senha provisória e desconecta a pessoa onde ela estiver.
- Ao tirar uma permissão ou desativar alguém, a pessoa é desconectada na hora. Para bloquear o acesso, prefira **desativar**: excluir também funciona, mas o nome dela continua no histórico.
- O sistema não deixa ficar sem administrador ativo, nem um administrador remover o próprio acesso.
- "Manter conectado" mantém a sessão por 30 dias. Sem marcar, ela acaba ao fechar o navegador. Se a sessão expirar no meio do trabalho, o login reaparece por cima e, ao entrar de novo, o que estava na tela continua lá.
- Depois de 5 senhas erradas seguidas, aquele login fica bloqueado por 10 minutos naquele computador.
- Cada usuário troca a própria senha no menu do seu nome, no canto inferior esquerdo. A linha do tempo mostra quem registrou cada movimentação.
- **Esqueceu a senha do único administrador?** Apague a tabela de usuários (`DELETE FROM usuarios` no `dados/rh.db`) e o sistema volta para a tela de primeiro acesso. Os cadastros não são afetados.

## O que o sistema faz

**Filtro de filial global** (topo da tela, atalho `F`): painel, lista de funcionários, departamentos e cargos passam a mostrar só a filial escolhida. A escolha fica lembrada.

**Funcionários**: lista com busca (nome, matrícula, CPF, cargo), filtros por departamento, cargo e situação (ativos, afastados, desligados), ordenação por coluna e exportação CSV.

**Ficha do funcionário**, com 13 abas:

- **Pessoais, Trabalhistas, Endereço, Contatos, Bancários**: um único formulário com um único "Salvar" (`Ctrl+S`); a barra de salvar só aparece quando há alteração. A matrícula é gerada automaticamente. O CPF é validado e não pode repetir. O CEP preenche rua, bairro, cidade e estado (consulta ao ViaCEP, precisa de internet). Escolher o cargo sugere departamento, salário e jornada. Escolher o departamento sugere o gestor (o responsável dele na filial).
- **Filial, cargo, salário e situação** mudam só pelas ações *Transferir*, *Promoção / reajuste* e *Afastar / Retorno*, para que tudo fique na linha do tempo, com data e motivo.
- **Documentos**: arraste arquivos, a categoria é adivinhada pelo nome, e dá para visualizar PDF e imagem sem baixar. Aceita validade (avisa no painel quando vence).
- **Dependentes, Advertências, Atestados, EPI, Desenvolvimento**: registros com anexo opcional. Avisos automáticos: reincidência de advertências, atestados acima de 15 dias (INSS), trocas de EPI vencidas.
- **Desligamento**: tipo, aviso prévio (calcula o proporcional da Lei 12.506), motivo, se recomenda a recontratação, entrevista de saída. Dá para corrigir depois, cancelar ou registrar uma readmissão.
- **Linha do tempo**: admissão, transferências, promoções, afastamentos, advertências, atestados e o restante, filtráveis por tipo.

**Foto de perfil**: clique (ou arraste uma imagem) na foto do cabeçalho da ficha. Dá para ajustar o enquadramento num recorte circular com zoom, e, onde o navegador permitir, tirar a foto pela câmera. A câmera só funciona em `localhost` ou HTTPS: acessando pela rede (`http://SERVIDOR:3016`), use a opção de arquivo. A foto aparece na lista, nas buscas e nas listas suspensas.

**Atestados** (menu lateral, atalho `G A`), ligado à ficha do funcionário: o atestado lançado aqui aparece na ficha e vice-versa, porque é o mesmo formulário e o mesmo registro.
- **Lançamentos**: todos os atestados com filtros de período, departamento, tipo e busca (funcionário, CID, médico), mostrando quem está sem o documento anexado. Ao lançar, o sistema mostra o histórico recente da pessoa, avisa se o período coincide com outro atestado e, acima de 15 dias, oferece registrar o afastamento pelo INSS já preenchido.
- **Dashboard**: KPIs com comparação ao período anterior (atestados, dias perdidos, índice de absenteísmo, pessoas com atestado, média de dias, pendências de documento). Gráficos de evolução mensal, duração, dia da semana, dias perdidos por pessoa (departamento e filial), causas pelo capítulo do CID, CIDs mais frequentes e um ranking pelo **Fator de Bradford** (S² × D), que destaca ausências curtas e frequentes. Um quadro "O que chama atenção" resume os pontos para decisão. Todos os gráficos têm dica ao passar o mouse e versão em tabela; clicar num departamento ou tipo filtra o dashboard.

**Departamentos e cargos** valem para todas as filiais. Ao digitar o nome, o sistema avisa se já existe um igual ou parecido (ignora acentos, plural e erros de digitação). O departamento pode ter **um responsável para todas as filiais** ou **um por filial**.

**Painel**: ativos, afastados, desligados no ano, admissões do mês, folha nominal, pessoas por departamento e por filial, aniversariantes, afastados e últimas movimentações, além de alertas de fim de experiência, retornos, EPIs e documentos vencendo.

## Atalhos

| Atalho | Ação |
| --- | --- |
| `Ctrl K` | Buscar qualquer coisa: funcionário (nome, matrícula, CPF), cargo, departamento, ação |
| `N` | Novo (funcionário, cargo, departamento ou registro da aba aberta) |
| `/` | Focar a busca da página |
| `F` | Trocar a filial |
| `G` + `P/F/A/D/C/L` | Ir para Painel, Funcionários, Atestados, Departamentos, Cargos, Filiais |
| `Ctrl S` | Salvar |
| `Alt 1…0`, `[` `]` | Trocar de aba na ficha |
| `T`, `P`, `A` | Na ficha: transferir, promover, afastar/retornar |
| `↑` `↓` `Enter`, `1–4` | Na lista: navegar, abrir, filtrar a situação |
| `?` | Mostrar todos os atalhos |

Nas listas suspensas basta começar a digitar para buscar, mesmo com a lista fechada.

## Ainda não tem

- Férias, ponto e folha de pagamento
