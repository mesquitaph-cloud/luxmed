# Diário da Bebê

App para registrar a rotina do bebê (mamadas, sono, fraldas, vômitos e anotações), sincronizado entre os celulares da família.

- **PWA**: abre no navegador e pode ser instalado na tela inicial ("Adicionar à tela inicial"). Funciona offline.
- **Firebase**: login com Google e dados no Firestore, sincronizados em tempo real.
- **Capacitor**: o mesmo código (`www/`) pode virar app Android/iOS.

Endereço publicado: **https://mesquitaph-cloud.github.io/luxmed/**

## Estrutura

```
diario-bebe/
  www/                  ← o app (publicado no GitHub Pages e usado pelo Capacitor)
    index.html  styles.css  app.js
    firebase-config.js  ← cole aqui a config do Firebase
    manifest.webmanifest  sw.js  icons/
  firestore.rules       ← regras de segurança do banco
  firebase.json
  capacitor.config.json
  package.json
```

Sem `firebase-config.js` preenchido, o app roda em **modo de teste**: tudo fica salvo só no aparelho.

## 1. Configurar o Firebase (uma vez)

1. Em https://console.firebase.google.com, crie um projeto (o Google Analytics é opcional).
2. **Build → Authentication → Get started → Sign-in method → Google → Enable.**
3. **Authentication → Settings → Authorized domains → Add domain:** `mesquitaph-cloud.github.io`
4. **Build → Firestore Database → Create database** (modo produção; região `southamerica-east1`, em São Paulo, por exemplo).
5. **Firestore → Rules:** apague o conteúdo, cole o de `firestore.rules` e clique em **Publish**.
6. **Configurações do projeto (engrenagem) → Seus apps → Web (`</>`)**: registre o app e copie o objeto `firebaseConfig` para `www/firebase-config.js`.

Os valores de `firebase-config.js` não são secretos. Quem protege os dados são as regras do Firestore.

## 2. Publicar no GitHub Pages

1. No GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
2. Faça merge na branch `main`. O workflow `.github/workflows/diario-bebe-pages.yml` publica `diario-bebe/www` sozinho.
   Também dá para rodar manualmente em **Actions → Publicar Diário da Bebê → Run workflow**.

## Como a família compartilha

- Quem entra pela primeira vez cria uma "família" própria.
- Toque no nome da bebê → **Família** → digite o e-mail Google da outra pessoa → **Convidar** → **Enviar link do app**.
- Quando a pessoa convidada entrar com esse e-mail, ela cai direto na família de quem a convidou.
  Se ela já tiver entrado antes, precisa tocar em **Sair** e entrar de novo.
- Qualquer membro pode convidar. Só quem criou a família pode remover pessoas.

## Rodar localmente

```bash
cd diario-bebe
npm start            # http://localhost:8080
```

Para testar o login localmente, `localhost` já vem autorizado no Firebase.

## Android / iOS com Capacitor (opcional)

```bash
cd diario-bebe
npm install
npm run android      # gera a pasta android/; abra com: npx cap open android
npm run ios          # gera a pasta ios/ (precisa de Mac com Xcode)
```

Atenção: dentro do app nativo, o login do Google por pop-up não funciona.
Antes de publicar nas lojas, é preciso trocar o login para o plugin
[`@capacitor-firebase/authentication`](https://github.com/capawesome-team/capacitor-firebase).
A versão web/PWA não tem essa limitação.
