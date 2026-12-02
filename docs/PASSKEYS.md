# Chaves de acesso (Water System)

- Tela pública: **Entrar com chave de acesso** em `/entrar`.
- Cadastro: **Privacidade → Segurança e cópia dos dados → Chave de acesso → Cadastrar**, depois de entrar com a conta existente.
- E-mail e senha continuam disponíveis. As contas com TOTP ainda precisam digitar o código. O Water Control e suas permissões não são alterados.
- A opção fica oculta e o endpoint fica desabilitado até definir `FAMA_PASSKEYS_ENABLED=true` como variável de runtime no Worker que hospeda o Water System **de testes**.
- No Supabase do mesmo ambiente, habilite **Authentication → Passkeys**. Use como **Relying Party ID** o domínio de testes (sem esquema ou porta), e como **Origin** a origem exata, normalmente `https://<domínio-de-testes>`. Não cadastre o domínio de produção no projeto de testes.
- O navegador precisa implementar WebAuthn e os métodos nativos de conversão de credenciais JSON. Em versões sem suporte, ainda é possível entrar com a senha.
- O servidor usa as rotas de passkeys do Supabase Auth para não mover os tokens do Water para o JavaScript do navegador. Referência: [Supabase Auth, Passkeys](https://supabase.com/docs/guides/auth/passkeys).

## Validação antes de publicar

1. Rode `node --test apps/system/tests/passkeys.test.mjs`.
2. Em um ambiente de testes com HTTPS e Supabase configurado, entre com uma conta de testes confirmada, cadastre a chave, saia e entre com a chave. Repita com TOTP ativo e confirme que ele ainda é obrigatório.
3. Cancele o aviso de biometria e confira que a senha continua funcionando. Valide também o comportamento com Supabase Passkeys desligado.
4. O deploy de produção é separado. Não faça build da árvore histórica sobre a versão ativa dos Workers; integre ao processo de atualização que preserva os módulos atualmente publicados.
