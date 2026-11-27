# FarmaAlerta · Pague Menos (PWA)

Só monitora a Pague Menos. Sem Apify, sem custo, sem build.

## Publicar no GitHub Pages
1. Crie um repositório (ex.: `farmaalerta-pm`) e envie TODOS os arquivos desta pasta (exceto `worker/`, que é opcional).
2. Settings → Pages → Deploy from branch → `main` / root → Save.
3. Abra `https://SEU-USUARIO.github.io/farmaalerta-pm/` no celular e use "Instalar aplicativo" (ou menu do navegador → Adicionar à tela inicial).

## Como usar
1. Adicionar medicamento: nome (ex.: Rosuvastatina), dosagem no formato `20mg - 30 comprimidos` e, se tiver, o EAN.
2. O app consulta a Pague Menos ao abrir (respeitando a frequência) e no botão "Forçar atualização agora".
3. O alerta dispara quando o menor preço fica abaixo da média do histórico (margem em Configurações).
   A média só fica útil depois de várias coletas: abra o app com frequência nos primeiros dias.

## Se aparecer "o navegador bloqueou (CORS)"
A Pague Menos pode não liberar acesso direto pelo navegador. Nesse caso use o Worker da pasta `worker/`:
1. dash.cloudflare.com → Workers & Pages → Create → Hello World → Deploy → Edit code.
2. Cole o conteúdo de `worker/index.js` → Deploy.
3. Settings → Variables → `ALLOWED_ORIGIN` = `https://SEU-USUARIO.github.io`.
4. No app: Configurações → "URL do Worker" → cole a URL `https://...workers.dev` → Salvar.

## Observações
- Fonte: API pública de catálogo da loja (VTEX). Se a loja mudar, o app avisa que não encontrou resultado.
- O preço pode variar por CEP/promoção; o app compara sempre o preço publicado.
- Notificação com o app fechado exige servidor de push; hoje o aviso ocorre quando o app é aberto.
