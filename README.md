# Vet Clin

Sistema de gestão para clínicas veterinárias: agenda de consultas, tutores e pets, prontuário com medicamentos ministrados, estoque, equipe com permissões e painel do administrador. Pensado para várias clínicas usarem o mesmo sistema, cada uma vendo só os próprios dados.

![Página inicial](docs/screenshots/inicio.png)

![Agenda do mês](docs/screenshots/agenda-mes.png)

![Página pública da clínica](docs/screenshots/pagina-clinica.png)

## Status

| Módulo | Situação |
| --- | --- |
| Login e perfis (admin do sistema, admin da clínica, veterinário, recepção) | ✅ Pronto |
| Cadastro e suspensão de clínicas pelo admin do sistema | ✅ Pronto |
| Equipe com ficha completa (CPF, CRMV, contato de emergência, endereço com busca por CEP) e edição pelo admin | ✅ Pronto |
| Tutores e pets (cadastro, busca, ficha do pet, aviso de cadastro duplicado) | ✅ Pronto |
| Agenda com visões mês, semana e dia, cores por status e conflito de horário | ✅ Pronto |
| Horário de funcionamento e dias especiais (feriados, plantões) | ✅ Pronto |
| Prontuário com medicamentos aplicados e catálogo de produtos com similares | ✅ Pronto |
| Estoque com lotes, validade, baixa automática e alertas | ✅ Pronto |
| Painel do administrador com indicadores dos últimos 30 dias | ✅ Pronto |
| Carteira de vacinação do pet, com lista de reforços atrasados e próximos e carteira impressa | ✅ Pronto |
| Receituário impresso, com histórico de quem imprimiu e quando | ✅ Pronto |
| Financeiro: cobranças automáticas, recebimentos parciais, fiado com parcelas e recibos numerados | ✅ Pronto |
| Tabela de serviços, dados fiscais da clínica e folha de pagamento (só admin) | ✅ Pronto |
| Site público, página de cada clínica, demonstração com acesso rápido e deploy | ✅ Pronto |

## Tecnologias

- [Next.js](https://nextjs.org) 16 (App Router, Server Actions) com TypeScript
- [Tailwind CSS](https://tailwindcss.com) 4 e ícones [Lucide](https://lucide.dev)
- [PostgreSQL](https://www.postgresql.org) com [Prisma](https://www.prisma.io) 7
- [Better Auth](https://www.better-auth.com) para login com e-mail e senha

## Rodando localmente

Pré-requisitos: Node.js 20+ e um banco PostgreSQL. O banco oficial do projeto é o [Supabase](https://supabase.com): crie um projeto lá e copie a connection string do *Session pooler* para `DATABASE_URL`. Um Postgres local também funciona.

```bash
npm install
cp .env.example .env        # ajuste DATABASE_URL e BETTER_AUTH_SECRET
npm run db:migrate          # cria as tabelas
npm run db:seed             # cria a clínica de demonstração
npm run dev
```

Abra http://localhost:3000. Usuários da demonstração (senha `vetclin123`):

| E-mail | Perfil |
| --- | --- |
| sistema@vetclin.dev | Admin do sistema |
| admin@vetclin.dev | Admin da clínica |
| vet@vetclin.dev | Veterinário |
| recepcao@vetclin.dev | Recepção |

## Publicando na Vercel

1. No Supabase, copie a connection string do *Session pooler* (Project Settings > Database).
2. Na Vercel, importe este repositório (Add New > Project) e, antes de clicar em Deploy, crie as variáveis:
   - `DATABASE_URL`: a connection string do Supabase, com a senha do banco no lugar de `[YOUR-PASSWORD]`
   - `BETTER_AUTH_SECRET`: um texto aleatório longo
   - `SEED_DEMO`: `true` para criar a clínica de demonstração
   - `SEED_PASSWORD`: a senha dos usuários de demonstração (opcional; padrão `vetclin123`)
   - `CRON_SECRET` (opcional): protege a rota diária que atualiza a demonstração
   - `DEMO_LOGIN` (opcional): `false` esconde os botões de acesso rápido
3. Clique em Deploy. O build aplica as migrações no banco e cria os dados de demonstração.

## Demonstração

- A página inicial e a tela de login têm botões **Entrar como admin, veterinário ou recepção**, que entram direto na clínica de demonstração sem digitar senha.
- As contas da demonstração ficam protegidas: ninguém consegue trocar a senha, o e-mail, o perfil ou desativar essas contas pelo painel.
- Uma rotina diária da Vercel (`/api/cron/demo`, configurada em `vercel.json`) conclui as consultas que já passaram e cria consultas novas para os próximos 14 dias, então a agenda nunca fica vazia.
- Para usar o sistema com uma clínica real, defina `DEMO_LOGIN=false` ou suspenda a clínica de demonstração.

## Página pública da clínica

Cada clínica tem uma página em `/clinica/<identificador>` (por exemplo `/clinica/clinica-demo`) com horário de funcionamento, se está aberta hoje, datas especiais e contato. O admin da clínica edita telefone, e-mail e endereço em **Agenda > Horários**.

## Perfis

- **Admin do sistema**: dono da plataforma. Cadastra clínicas novas (com o primeiro admin de cada uma) e pode suspender o acesso de uma clínica. Não há autocadastro.
- **Admin da clínica**: gerencia a equipe da própria clínica.
- **Veterinário**: agenda, tutores e pets, prontuário e catálogo de medicamentos.
- **Recepção**: agenda, cadastro de tutores e pets, cobranças e recebimentos (não vê o prontuário).

## Financeiro

- Ao concluir um atendimento, o sistema cria uma cobrança em aberto com o serviço padrão (a consulta) e os produtos aplicados pelo preço de venda.
- A recepção registra recebimentos de qualquer valor até o saldo. Cartão parcelado quita a dívida do cliente (quem parcela é a operadora); no **fiado** a clínica combina parcelas mensais e cada pagamento abate a parcela mais antiga.
- Cada recebimento gera um recibo numerado, com valor por extenso. Impressões de recibos e receituários ficam no histórico com usuário, data e hora.
- Só o admin estorna recebimentos, cancela cobranças, registra a NFS-e emitida por fora e vê dados fiscais e folha de pagamento. A folha não calcula impostos: INSS e IRRF entram como desconto, com os valores do contador.

## Carteira de vacinação

- Vacina aplicada em um atendimento (produto da categoria Vacina) entra sozinha na carteira do pet, com o lote que saiu do estoque e o reforço calculado pelo intervalo cadastrado no produto ("Reforço a cada X dias").
- Doses antigas ou de outra clínica são registradas à mão na ficha do pet (sem baixa de estoque nem cobrança). A recepção pode transcrever doses de outra clínica; doses aplicadas aqui são do veterinário ou do admin.
- Quando a mesma vacina é aplicada de novo, o reforço da dose anterior aparece como feito e sai dos alertas.
- **Agenda > Reforços de vacina** lista os atrasados e os dos próximos 7, 30 ou 60 dias, com o telefone do tutor e um atalho para agendar. A visão geral mostra quantos estão atrasados ou vencem na semana.

## Estrutura

```
prisma/            esquema do banco, migrações e seed
src/app/           páginas (site, /entrar, /painel, /clinica/[slug])
src/lib/           banco, autenticação, sessão e perfis
legado/            versão original de 2018 (HTML + PHP), só para referência
```

## Segurança

- Senhas com hash (nunca em texto puro) e consultas parametrizadas pelo Prisma.
- Toda ação do painel confere a sessão e o perfil no servidor, e só acessa dados da clínica do usuário logado.
- Usuários desativados perdem as sessões abertas e não conseguem entrar.
