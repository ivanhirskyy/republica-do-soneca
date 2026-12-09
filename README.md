# República Popular do Soneca

Templo oficial do Camarada Soneca (Bruninho / Sonho / Songo) e cofre das **Senhas de Subsídio dos Rapazes**.

## Correr

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # gera dist/ para pôr em qualquer alojamento estático (Vercel, Netlify, GitHub Pages)
```

## Como funcionam as senhas

- **Emitir** (os rapazes): no site, "Emitir nova senha" → escolhes o que pagam, a percentagem, a condição e quem paga.
  O site gera um **link**. Mandas o link ao Soneca no Discord.
- **Receber** (o Soneca): ao abrir o link, a senha entra automaticamente no cofre dele.
- **Resgatar**: ele carrega em "Resgatar", leva o carimbo e recebe um talão com código (`SNH-XXXX`)
  e uma mensagem pronta a colar no Discord. Sem talão, ninguém paga.

As senhas base estão em `src/senhas.json`. O estado (resgates, peso do Simão, vénias) fica no browser
de cada um (localStorage).

## Emitir senhas pelo GitHub (para os rapazes)

As senhas emitidas no site só vão por link para o Soneca. Para uma senha ficar **no site para toda a gente**:

1. Abre o separador **Issues** do repositório → **New issue** → **🎟️ Nova senha de subsídio**
   (ou, no site, "Emitir nova senha" → "emite-a no GitHub").
2. Preenche o formulário e carrega em **Submit new issue**.
3. Em cerca de um minuto o bot "Ministério das Senhas" junta a senha a `src/senhas.json`, volta a publicar o site,
   comenta no issue com o link e fecha-o.

- **Enganaste-te?** Reabre o issue e edita-o: a senha é atualizada.
- **Tirar uma senha:** abre `src/senhas.json` no GitHub, carrega no lápis, apaga o bloco dela e faz *Commit changes*.
  Qualquer alteração ao ficheiro feita assim também publica o site.
- **Quem pode:** só quem tem acesso ao repositório (o dono adiciona-te em *Settings → Collaborators*).
  Issues de outras pessoas são fechados sem fazer nada.

## Publicação (GitHub Pages)

Cada push para `main` publica o site em `https://<dono>.github.io/<repo>/` (workflow `.github/workflows/deploy.yml`).

### Aviso automático no Discord (opcional)

Copia `.env.example` para `.env` e mete o URL de um webhook de um canal. Cada resgate passa a ser anunciado
automaticamente pelo "Ministério das Senhas". O webhook fica visível no código do site, por isso usa um canal
de gozo e não um importante.

## Onde mexer

- Senhas que aparecem a toda a gente: `src/senhas.json` (ver "Emitir senhas pelo GitHub")
- Textos, legendas das fotos, frases do Líder e feitos: `src/data.ts`
- Estátua 3D (cabeça abanadora com a cara dele): `src/three/Estatua.tsx` (a cara é `public/img/face.png`)
- Don Simão 3D (come kebabs, engorda, mija no chão): `src/three/Simao.tsx`
- Fotos: `public/img/`
