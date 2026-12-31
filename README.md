# TIAFLIX 2.0 (By Bertaglia)

- `public/`: o site (publicado pela Vercel)
- `supabase/`: SQL do banco, na ordem dos números

## Depois de publicar
1. Supabase > Authentication > URL Configuration: informe o endereço do site em Site URL e Redirect URLs.
2. Desligue "Confirm email" e defina senha mínima de 8 caracteres.
3. Crie a conta do administrador e, se usou o gatilho automático, remova-o:
   `drop trigger if exists dono_automatico on auth.users;`

## Catálogo
Entre como administrador, abra Perfil > painel e importe `catalog.json` e `catalogoseries.json`.
Não coloque esses arquivos no repositório: eles expõem os links dos vídeos.
