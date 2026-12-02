# Passkeys: extensão da versão 15.23.55

A publicação aditiva preserva a versão dos dois aplicativos e não altera o Water Control. A tela de login do Water System ganha **Entrar com chave de acesso**. No painel, **Privacidade e segurança → Chave de acesso** aponta para `/conta/chave-de-acesso`; esse endereço exige uma sessão Water existente.

A rota de passkeys usa o mesmo verificador de sessão, verificação de empresa, MFA, limite de tentativas e auditoria do Worker de produção. O adaptador apenas converte o desafio em um cookie host-only de curta duração; nunca retorna tokens do Supabase ao navegador. A entrada com senha permanece inalterada. O RP ID é `watersystem.online`. A URL de prévia mostra a interface, mas não aceita autenticação WebAuthn.

Os marcadores do Worker compilado são específicos da versão. Não reutilizar os scripts de publicação em uma versão posterior sem compará-los com o pacote em produção. A recuperação da base foi verificada usando o mesmo ETag do código ativo, antes de aplicar a extensão.

```sh
node --test apps/system/tests/passkeys.test.mjs features/passkeys-live/auth-adapter.test.mjs
```
