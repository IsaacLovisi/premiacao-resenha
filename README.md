# Premiação da Resenha 🏆

Indicações + votação secreta para a premiação do grupo. Resultado só na cerimônia.

## Fluxo

**Acesso:** o organizador manda um link pessoal pra cada um. No primeiro acesso a pessoa cadastra os 4 primeiros
números do CPF (guardados só como hash scrypt com sal); depois entra com nome + esses números. 5 erros travam a
conta por 15 min; no painel dá pra ver quem já criou o acesso e resetar.

1. **Indicações**: na primeira vez aparece "Como indicar". Depois é uma categoria por tela: a pessoa vê as
   histórias já indicadas (sem saber quem escreveu) e toca em **Escolher esta**, ou em **Escrever minha história**
   (quem participou → o que aconteceu → fotos/vídeos), ou em **Pular**. Sempre passa pra próxima; pra mudar, é só voltar com **Anterior**.
2. **Revisar histórias** (organizador): cada história distinta vira uma opção de voto. Histórias iguais viram uma só,
   e indicações sem texto entram no card que já tem a história da mesma pessoa (com as fotos e vídeos). Histórias
   diferentes sobre as mesmas pessoas continuam separadas.
3. **Votação**: o nome da categoria abre em tela cheia e sobe pro topo; embaixo aparecem as histórias.
   Tocou em **Votar nesta**, o voto é salvo e passa pra próxima categoria. A ordem é embaralhada por pessoa.
4. **Cerimônia**: ao encerrar, o resultado fica guardado. No dia, `/admin/cerimonia` na TV:
   categoria → cada indicado com mídia e história → suspense → vencedor
   (clique / espaço / → avança, ← volta, V pula pro vencedor, F tela cheia, M liga/desliga o som).
   Cada uma das 26 categorias originais abre com uma animação e um efeito sonoro próprios; categorias novas
   aparecem sem animação. Trilha e efeitos são gerados no navegador (sem arquivos de áudio) e começam no
   primeiro clique ou tecla.
5. Depois da cerimônia, dá pra liberar `/resultados` pra todo mundo.

Depois de cada vencedor entra o slide **"As provas"**: todas as fotos e vídeos da história campeã em
carrossel (fotos passam a cada 5 s, vídeos tocam inteiros; ↑/↓ troca manualmente).

## Limites de fotos e vídeos

O Vercel Blob grátis guarda **1 GB** e permite **10 GB de visualizações por mês**; se passar, trava por 30 dias.
Por isso **todo arquivo é comprimido no próprio aparelho antes de subir**: fotos para no máximo 1920px em JPEG
(~300–700 KB) e vídeos para 720p H.264 a ~2,2 Mbps (~17 MB por minuto, áudio original preservado), via WebCodecs
([Mediabunny](https://mediabunny.dev)). Vídeos têm até 90 s e, depois de comprimidos, até 40 MB. O app para de
aceitar uploads perto de 1 GB, e "Apagar indicações e votos" também apaga as mídias das histórias. Em `/admin` → **Avançado** tem o medidor de espaço e o botão "Limpar mídias não usadas".

O painel `/admin` guia cada etapa: mostra em qual você está, o que falta e um botão pra avançar.
Em **Prazos automáticos** dá pra marcar data e hora pra as indicações fecharem e a votação abrir/fechar: na hora o app
muda de etapa sozinho e a galera vê a contagem regressiva. Avançar/voltar na mão continua valendo (prazos que já
passaram são descartados ao mudar na mão).

As páginas se atualizam sozinhas: a cada 30 s (só com a aba aberta) elas consultam um número de versão
(`/api/versao`, duas leituras no Redis) e só recarregam os dados quando algo mudou.

## Deploy no Vercel

1. Suba esta pasta pra um repositório no GitHub e importe em <https://vercel.com/new>
   (ou rode `npx vercel` aqui na pasta).
2. No projeto do Vercel, em **Storage**:
   - **Create → Upstash (Redis)** e conecte ao projeto (cria `KV_REST_API_URL` e `KV_REST_API_TOKEN`).
   - **Create → Blob** e conecte ao projeto (cria `BLOB_READ_WRITE_TOKEN`). É onde ficam as fotos e vídeos das histórias.
3. **Settings → Environment Variables**: adicione `ADMIN_PASSWORD` com a senha do organizador.
4. Redeploy. Entre em `/admin`, cadastre os nomes e use "Copiar todos os links" pra mandar no privado.

## Rodar local

```bash
npm install
npm run dev   # sem Redis usa memória, sem Blob salva mídia em .uploads/; senha do admin = "admin"
```

Dados fictícios pra testar (só funciona local): `/dev/seed?fase=indicacoes`, `?fase=votacao` ou `?fase=encerrado`.
