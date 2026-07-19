create or replace function public.ensure_nvunity_email()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
begin
    if new.email is null or new.email !~* '^[^@\s]+@nvunity\.[^@\s]+$' then
        raise exception 'Only @nvunity email addresses are allowed.';
    end if;

    return new;
end;
$$;

drop trigger if exists ensure_nvunity_email_trigger on auth.users;

create trigger ensure_nvunity_email_trigger
before insert or update of email on auth.users
for each row execute function public.ensure_nvunity_email();
