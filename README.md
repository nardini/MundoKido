# Vet Clin

Sistema de gestão para clínicas veterinárias: agenda de consultas, tutores e pets, prontuário com medicamentos ministrados, estoque, equipe com permissões e painel do administrador. Pensado para várias clínicas usarem o mesmo sistema, cada uma vendo só os próprios dados.

![Página inicial](docs/screenshots/inicio.png)

## Status

| Módulo | Situação |
| --- | --- |
| Login e perfis (admin do sistema, admin da clínica, veterinário, recepção) | ✅ Pronto |
| Cadastro e suspensão de clínicas pelo admin do sistema | ✅ Pronto |
| Gestão da equipe da clínica (adicionar, trocar perfil, desativar, trocar senha) | ✅ Pronto |
| Tutores, pets, agenda e prontuário | 🔜 Próximo passo |
| Estoque e painel com indicadores | 🔜 |
| Site público, dados de demonstração e deploy | 🔜 |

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

## Perfis

- **Admin do sistema**: dono da plataforma. Cadastra clínicas novas (com o primeiro admin de cada uma) e pode suspender o acesso de uma clínica. Não há autocadastro.
- **Admin da clínica**: gerencia a equipe da própria clínica.
- **Veterinário** e **Recepção**: usam o dia a dia da clínica, cada um com seu acesso.

## Estrutura

```
prisma/            esquema do banco, migrações e seed
src/app/           páginas (site, /entrar, /painel)
src/lib/           banco, autenticação, sessão e perfis
legado/            versão original de 2018 (HTML + PHP), só para referência
```

## Segurança

- Senhas com hash (nunca em texto puro) e consultas parametrizadas pelo Prisma.
- Toda ação do painel confere a sessão e o perfil no servidor, e só acessa dados da clínica do usuário logado.
- Usuários desativados perdem as sessões abertas e não conseguem entrar.
