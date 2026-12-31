-- 1) Crie a SUA conta em Authentication > Users > Add user.
-- 2) Troque o e-mail abaixo e rode uma única vez.
insert into public.staff_roles (user_id, role, can_content, can_top10)
select id, 'owner', true, true from auth.users where email = 'SEU-EMAIL@exemplo.com';
